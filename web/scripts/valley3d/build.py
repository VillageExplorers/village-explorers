"""
The valley as a real 3D world, modelled in code with Blender.

    python3 -m venv .venv && .venv/bin/pip install bpy numpy
    .venv/bin/python scripts/valley3d/build.py            # public/journey/valley.glb
    npx @gltf-transform/cli quantize public/journey/valley.glb public/journey/valley.glb

Units are metres. Blender's Y is "ahead" on the walk and Z is up (the export
turns that into three.js's -Z and Y). Everything is coloured per vertex, so
there are no textures to load. Things that repeat are exported once, with
their places listed in the scene's extras for components/journey/valley3d.
"""
import json, math, os, random, sys
import bpy  # before bmesh, which it brings along
import bmesh
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../public/journey")
random.seed(7)

# ---------- colour ----------
def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array([v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c])

def mix(a, b, t):
    return a + (b - a) * min(1, max(0, t))

FOREST, SAGE, HONEY, CLAY, PARCH = "#304d3b", "#91ad80", "#eac66b", "#d58b70", "#f7f3e8"
WOOD, WOOD_D, BARK = "#94704a", "#6c4c2e", "#6b4e35"

# ---------- mesh helpers ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("paint")
mat.use_nodes = True
_bsdf = mat.node_tree.nodes["Principled BSDF"]
_bsdf.inputs["Roughness"].default_value = 0.9
_attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
_attr.layer_name = "Col"
mat.node_tree.links.new(_attr.outputs["Color"], _bsdf.inputs["Base Color"])

class Shape:
    """Collects painted parts into one mesh. `lo`/`hi` shade each part from its foot to its top."""
    def __init__(self):
        self.v, self.f, self.c, self.s = [], [], [], []

    def add(self, bm, m, lo, hi=None, smooth=True, wob=0.0):
        a, b = lin(lo), lin(hi or lo)
        bm.transform(m)
        zs = [v.co.z for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        base = len(self.v)
        bm.verts.ensure_lookup_table()
        for v in bm.verts:
            p = v.co.copy()
            if wob:
                k = math.sin(p.x * 5.1 + p.y * 3.7) + math.sin(p.z * 6.3 + p.x * 2.9)
                p += v.normal * k * wob
            self.v.append(p[:])
            self.c.append(mix(a, b, (v.co.z - z0) / max(1e-6, z1 - z0)))
        for f in bm.faces:
            self.f.append([base + v.index for v in f.verts])
            self.s.append(smooth)
        bm.free()
        return self

    def ball(self, at, r, lo, hi=None, sub=2, squash=(1, 1, 1), wob=0.0, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        bm.normal_update()
        m = Matrix.Translation(at) @ euler(rot) @ Matrix.Diagonal((r * squash[0], r * squash[1], r * squash[2], 1))
        return self.add(bm, m, lo, hi, True, wob)

    def tube(self, a, b, r0, r1, lo, hi=None, seg=10, smooth=True):
        a, b = Vector(a), Vector(b)
        d = b - a
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=d.length)
        m = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        return self.add(bm, m, lo, hi, smooth)

    def limb(self, a, b, r0, r1, lo, hi=None):
        self.tube(a, b, r0, r1, lo, hi)
        return self.ball(a, r0, lo, lo, 2).ball(b, r1, hi or lo, hi or lo, 2)

    def box(self, at, size, lo, hi=None, bevel=0.03, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bm.transform(Matrix.Diagonal((*size, 1)))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", profile=0.6)
        return self.add(bm, Matrix.Translation(at) @ euler(rot), lo, hi, False)

    def prism(self, pts, depth, m, lo, hi=None, bevel=0.0):
        """A flat outline in x/z, given thickness along y."""
        bm = bmesh.new()
        vs = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]
        face = bm.faces.new(vs)
        ext = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
        return self.add(bm, m, lo, hi, False)

    def join(self, other, m=Matrix()):
        base = len(self.v)
        self.v += [(m @ Vector(v))[:] for v in other.v]
        self.f += [[i + base for i in f] for f in other.f]
        self.c += other.c
        self.s += other.s
        return self

    def obj(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        col.data.foreach_set("color", np.c_[np.array(self.c), np.ones(len(self.c))].ravel())
        me.color_attributes.active_color = col
        me.polygons.foreach_set("use_smooth", self.s)
        me.materials.append(mat)
        me.update()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o

def euler(r):
    return Matrix.Rotation(r[2], 4, "Z") @ Matrix.Rotation(r[1], 4, "Y") @ Matrix.Rotation(r[0], 4, "X")

def at(x, y, z, rz=0.0, s=1.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(s, 4)

# ---------- the land ----------
HILLS = [  # centre x, y, spread x, y, height
    (-36, 50, 27, 19, 9.5), (31, 47, 25, 18, 10.5), (-2, 92, 46, 24, 15), (-78, 96, 40, 30, 24), (76, 100, 44, 32, 26),
    (-46, 12, 19, 17, 5), (47, 10, 19, 17, 5.4), (-25, -32, 12, 22, 3.6), (27, -28, 13, 20, 3.4), (2, 140, 90, 26, 22),
]
def land(x, y):
    z = 2.5 * math.exp(-((y + 17) / 8.5) ** 2) * (0.86 + 0.14 * math.cos(x / 9))
    z -= 1.7 * math.exp(-((y - 19) / 11) ** 2)
    for cx, cy, rx, ry, h in HILLS:
        z += h * math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    return z + 0.16 * math.sin(x * 0.23 + y * 0.11) + 0.1 * math.sin(y * 0.31 - x * 0.17)

def spline(pts, step=0.8):
    out = []
    P = [np.array(p, float) for p in pts]
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        n = max(2, int(np.linalg.norm(p2 - p1) / step))
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.array(out + [P[-1]])

ROAD = spline([(0, -72), (0.6, -58), (2, -47), (-1.8, -35), (1.6, -24), (-0.9, -14), (0.3, -6), (-0.2, 1), (-3.4, 11), (4.5, 22), (-2.5, 33), (5, 46), (0, 59), (8, 72), (3, 90)])
LEFT = spline([(-0.2, 0.4), (-5, 3.4), (-12, 6.4), (-20, 14), (-25, 26), (-30, 38), (-34, 47)])
RIGHT = spline([(-0.2, -0.6), (6, 2.2), (13, 4.6), (21, 12), (24, 25), (27, 37), (30, 45)])
ALL = np.vstack([ROAD, LEFT, RIGHT])
def off_road(x, y):
    return float(np.min(np.hypot(ALL[:, 0] - x, ALL[:, 1] - y)))

def terrain():
    # Closer together near the walk, wider apart towards the hills.
    u = np.linspace(-1, 1, 131)
    xs = 26 * u + 124 * np.sign(u) * np.abs(u) ** 3
    w = np.linspace(0, 1, 171)
    ys = -82 + 112 * w + 135 * w ** 3
    g1, g2, g3 = lin("#95bd70"), lin("#b9d694"), lin("#78a65c")
    gold, blue = lin("#dcdf9c"), lin("#a9c7bd")
    s = Shape()
    for y in ys:
        for x in xs:
            z = land(x, y)
            e = 0.8
            slope = (land(x + e, y) - land(x - e, y)) / (2 * e), (land(x, y + e) - land(x, y - e)) / (2 * e)
            n = 0.5 + 0.25 * math.sin(x * 0.19 + 1.3 * math.sin(y * 0.13)) + 0.25 * math.sin(y * 0.27 + x * 0.08)
            c = mix(mix(g1, g2, n), g3, max(0, slope[0] * 1.1) + max(0, -z * 0.12))
            # Mown stripes on the hillsides past the crossroads.
            if y > 24:
                field = math.sin((x * 0.6 + z * 1.9 + y * 0.25) * 0.95)
                c = mix(c, g2, 0.4 * max(0, field) * min(1, (y - 24) / 14))
                c = mix(c, gold, 0.42 * max(0, math.sin(x * 0.05 + 2) * math.sin(y * 0.06)))
            c = mix(c, blue, max(0, (y - 78) / 90))
            # Trodden, paler grass beside the road.
            c = mix(c, g2, 0.55 * max(0, 1 - off_road(x, y) / 3.4)) if abs(x) < 45 and y < 95 else c
            s.v.append((x, y, z))
            s.c.append(c)
    nx = len(xs)
    for j in range(len(ys) - 1):
        for i in range(nx - 1):
            a = j * nx + i
            s.f.append([a, a + 1, a + nx + 1, a + nx])
            s.s.append(True)
    s.obj("land")

def road(name, pts, width, lift, colour, taper=None):
    s = Shape()
    c = lin(colour)
    across = [-1, -0.5, 0, 0.5, 1]
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        d = (b - a) / max(1e-6, np.linalg.norm(b - a))
        w = width * (taper(i / (len(pts) - 1)) if taper else 1)
        w *= 1 + 0.05 * math.sin(i * 0.9)
        for k in across:
            px, py = x - d[1] * k * w / 2, y + d[0] * k * w / 2
            s.v.append((px, py, land(px, py) + lift))
            s.c.append(c * (1 - 0.05 * abs(k)))
    m = len(across)
    for i in range(len(pts) - 1):
        for k in range(m - 1):
            a = i * m + k
            s.f.append([a, a + m, a + m + 1, a + 1])
            s.s.append(True)
    return s

def near_sign(extra):
    """The road narrows a little where the page's own road takes over from it."""
    def width(t):
        y = ROAD[round(t * (len(ROAD) - 1))][1]
        return 1 - 0.24 * math.exp(-((y + 9) / 5) ** 2) * (1 - extra * 0.4)
    return width

# ---------- things that grow ----------
def oak():
    s = Shape()
    s.tube((0, 0, -0.3), (0.05, 0, 1.7), 0.26, 0.16, BARK, "#7d5d40")
    s.tube((0, 0, 1.3), (0.75, 0.1, 2.5), 0.12, 0.07, BARK).tube((0, 0, 1.2), (-0.7, -0.1, 2.4), 0.12, 0.07, BARK)
    for x, y, z, r in [(0, 0, 3.3, 1.15), (1.05, 0.1, 2.75, 0.86), (-1.05, -0.1, 2.7, 0.88), (0.35, 0.75, 2.75, 0.8), (-0.3, -0.75, 2.8, 0.82), (0.55, -0.2, 3.95, 0.72), (-0.5, 0.2, 3.85, 0.7)]:
        s.ball((x, y, z), r, "#5b8a4b", "#a9d07d", 3 if r > 1 else 2, (1, 1, 0.86), 0.035)
    return s

def roundtree():
    s = Shape()
    s.tube((0, 0, -0.3), (0, 0, 1.5), 0.15, 0.1, BARK, "#7d5d40", 8)
    for x, y, z, r in [(0, 0, 2.35, 0.95), (0.5, 0.1, 1.85, 0.62), (-0.52, 0, 1.9, 0.62), (0.05, -0.5, 1.95, 0.6)]:
        s.ball((x, y, z), r, "#6b9a55", "#bcdc8e", 2, (1, 1, 0.92), 0.03)
    return s

def pine():
    s = Shape()
    s.tube((0, 0, -0.3), (0, 0, 0.8), 0.15, 0.12, BARK, None, 8)
    for z, r, h in [(0.55, 1.12, 1.5), (1.35, 0.9, 1.35), (2.1, 0.66, 1.2), (2.75, 0.42, 1.0)]:
        s.tube((0, 0, z), (0, 0, z + h), r, 0.02, "#3f7048", "#82b26c", 16)
    return s

def tuft():
    s = Shape()
    for a, l, t in [(0, 0.34, 0.1), (1.3, 0.28, 0.35), (2.5, 0.3, 0.3), (3.8, 0.26, 0.4), (5.1, 0.31, 0.25)]:
        d = Vector((math.cos(a) * t, math.sin(a) * t, 1)).normalized() * l
        s.tube((math.cos(a) * 0.03, math.sin(a) * 0.03, -0.03), d, 0.026, 0.002, "#5c8a49", "#a9cc7c", 4)
    return s

def flower(petal, eye):
    s = Shape()
    s.tube((0, 0, -0.02), (0.01, 0, 0.27), 0.012, 0.009, "#5c8a49", None, 5)
    s.ball((0.05, 0, 0.1), 0.05, "#6c9b55", None, 1, (1.2, 0.4, 0.5))
    for i in range(5):
        a = i * math.tau / 5
        s.ball((math.cos(a) * 0.055, math.sin(a) * 0.055, 0.29), 0.042, petal, None, 1, (1, 1, 0.6))
    return s.ball((0, 0, 0.305), 0.034, eye, None, 1)

# ---------- things people made ----------
def cottage(roof="#c97a5f", wall="#fff3dc"):
    s = Shape()
    s.box((0, 0, 0.9), (2.6, 2.1, 2.0), "#eadbbb", wall, 0.05)
    s.prism([(-1.3, 0), (1.3, 0), (0, 1.35)], 2.08, Matrix.Translation((0, 0, 1.85)), wall)
    for side in (-1, 1):
        s.box((side * 0.79, 0, 2.52), (2.15, 2.6, 0.16), roof, "#e2a184", 0.05, (0, side * math.atan2(1.35, 1.3), 0))
    s.box((0.72, 0.35, 3.1), (0.36, 0.36, 1.0), "#a5644c", "#b87a61", 0.03)
    s.box((0, -1.07, 0.62), (0.6, 0.1, 1.24), "#6c4c2e", "#8a6644", 0.03)
    s.ball((0.2, -1.14, 0.62), 0.045, HONEY, None, 1)
    for x in (-0.8, 0.8):
        s.box((x, -1.06, 1.12), (0.52, 0.08, 0.56), "#f4c95a", "#ffe7a0", 0.02)
        s.box((x, -1.09, 1.12), (0.06, 0.08, 0.6), PARCH, None, 0).box((x, -1.09, 1.12), (0.56, 0.08, 0.06), PARCH, None, 0)
        s.box((x, -1.14, 0.78), (0.6, 0.18, 0.13), WOOD, None, 0.02)
        for i, c in enumerate((CLAY, HONEY, CLAY)):
            s.ball((x - 0.18 + i * 0.18, -1.16, 0.89), 0.07, c, None, 1)
    s.box((0, -1.35, 0.03), (0.9, 0.5, 0.12), "#cbbf9f", None, 0.03)
    return s

def windmill():
    s = Shape()
    s.tube((0, 0, -0.4), (0, 0, 5.2), 1.55, 1.0, "#e5d6b6", "#fff6e2", 20)
    s.tube((0, 0, 1.7), (0, 0, 1.86), 1.42, 1.4, CLAY, None, 20)
    s.ball((0, 0, 5.15), 1.12, "#b9654a", "#dd9478", 3, (1, 1, 0.95))
    s.box((0, -1.42, 0.7), (0.72, 0.2, 1.4), "#6c4c2e", "#8a6644", 0.04)
    s.box((0, -1.22, 3.1), (0.5, 0.2, 0.6), "#f4c95a", "#ffe7a0", 0.03)
    s.tube((0, -0.8, 5.05), (0, -1.6, 5.05), 0.16, 0.16, WOOD_D)
    return s

def sails():
    s = Shape()
    s.ball((0, 0, 0), 0.26, WOOD_D, WOOD, 2, (1, 0.7, 1))
    for i in range(4):
        m = Matrix.Rotation(i * math.tau / 4 + 0.3, 4, "Y")
        arm = Shape().box((0, 0, 1.75), (0.11, 0.09, 3.3), WOOD, None, 0.02)
        arm.box((0.34, 0.02, 2.05), (0.58, 0.035, 2.5), "#f3e6c8", "#fffaf0", 0.01)
        for k in range(5):
            arm.box((0.34, -0.02, 0.95 + k * 0.55), (0.62, 0.05, 0.05), WOOD, None, 0)
        s.join(arm, m)
    return s

def fence():
    s = Shape()
    for x in (-1, 0, 1):
        s.box((x, 0, 0.36), (0.13, 0.12, 0.95), WOOD_D, WOOD, 0.03)
    for z in (0.32, 0.62):
        s.box((0, -0.07, z), (2.5, 0.06, 0.12), "#84613e", "#a07a52", 0.02, (0, 0.02 if z < 0.5 else -0.015, 0))
    return s

def tent():
    s = Shape()
    w, h, d = 1.3, 1.75, 2.4
    for side in (-1, 1):
        a = math.atan2(h, w)
        L = math.hypot(h, w)
        for k in range(4):
            c = ("#fff6e2", CLAY)[k % 2]
            s.box((side * w / 2, -d / 2 + d * (k + 0.5) / 4, h / 2), (L, d / 4, 0.05), c, None, 0.0, (0, side * a, 0))
    s.prism([(-w, 0), (w, 0), (0, h)], 0.02, Matrix.Translation((0, d / 2 - 0.05, 0)), "#fff6e2")
    s.prism([(-0.52, 0), (0.52, 0), (0, 1.2)], 0.02, Matrix.Translation((0, 0.9, 0)), "#7a4a38")
    s.tube((0, -d / 2, 0), (0, -d / 2, h + 0.55), 0.035, 0.03, WOOD_D)
    s.prism([(0, 0), (0.55, 0.14), (0, 0.3)], 0.02, Matrix.Translation((0.02, -d / 2, h + 0.22)), HONEY)
    return s

def picnic():
    s = Shape()
    s.box((0, 0, 0.78), (2.2, 0.95, 0.1), WOOD, "#b08a60", 0.02)
    s.box((0, 0, 0.845), (1.2, 1.02, 0.03), "#fff6e2", None, 0)
    for y in (-0.51, 0.51):
        s.box((0, y, 0.68), (1.2, 0.02, 0.32), "#f3dfd0", "#fff6e2", 0)
    for y in (-0.85, 0.85):
        s.box((0, y, 0.42), (2.2, 0.3, 0.08), WOOD, None, 0.02)
    for x in (-0.8, 0.8):
        for y in (-1, 1):
            s.tube((x, y * 0.72, 0), (x, y * 0.2, 0.76), 0.05, 0.05, WOOD_D)
        s.box((x, 0, 0.4), (0.09, 1.7, 0.09), WOOD_D, None, 0)
    s.ball((0.15, 0, 0.98), 0.13, "#a85a40", CLAY, 2).ball((-0.12, 0.12, 0.95), 0.1, "#c79a35", HONEY, 2)
    for x in (-1.75, 1.75):
        s.tube((x, 0, -0.1), (x, 0, 2.5), 0.05, 0.04, WOOD_D, WOOD)
    pts = [(-1.75 + 3.5 * i / 12, 2.45 - 0.55 * (1 - (2 * i / 12 - 1) ** 2)) for i in range(13)]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        s.tube((x0, 0, z0), (x1, 0, z1), 0.012, 0.012, WOOD_D, None, 5)
    for x, z in pts[1:-1:2]:
        s.ball((x, 0, z - 0.09), 0.085, "#f9d673", "#fff0b8", 2)
    return s

def swingtree():
    s = roundtree()
    big = Shape().join(s, Matrix.Scale(1.35, 4))
    big.tube((0.1, -0.1, 1.95), (1.35, -0.5, 2.05), 0.09, 0.06, BARK)
    for x in (0.95, 1.3):
        big.tube((x, -0.45, 2.0), (x, -0.45, 0.55), 0.015, 0.015, WOOD_D, None, 5)
    return big.box((1.125, -0.45, 0.53), (0.5, 0.24, 0.06), CLAY, None, 0.02)

def garden():
    s = Shape()
    for x in (-0.95, 0.95):
        s.box((x, 0, 0.2), (1.6, 1.0, 0.42), WOOD_D, WOOD, 0.04)
        s.box((x, 0, 0.4), (1.44, 0.84, 0.08), "#5a412c", None, 0)
        for i, dx in enumerate((-0.48, 0, 0.48)):
            k = 0.8 + ((i + (x > 0)) % 3) * 0.28
            s.tube((x + dx, 0, 0.4), (x + dx, 0, 0.4 + 0.45 * k), 0.03, 0.025, "#4f7f45", None, 6)
            for side in (-1, 1):
                s.ball((x + dx + side * 0.15 * k, 0, 0.45 + 0.42 * k), 0.17 * k, "#5f8f4c", "#a9cc7c", 2, (1, 0.45, 0.55), 0, (0, -side * 0.5, 0))
    return s

def board():
    s = Shape()
    for x in (-0.95, 0.95):
        s.box((x, 0, 1.0), (0.14, 0.14, 2.2), WOOD_D, WOOD, 0.03)
    s.box((0, 0, 1.38), (1.95, 0.1, 1.15), "#a3825c", "#b8966d", 0.02)
    cards = ["#fffdf6", "#f3d98f", "#fffdf6", "#e9b7a2", "#fffdf6", "#c5d6b4"]
    for i, c in enumerate(cards):
        s.box((-0.6 + (i % 3) * 0.6, -0.07, 1.64 - (i // 3) * 0.52), (0.42, 0.03, 0.38), c, None, 0, (0, (-1) ** i * 0.05, 0))
    for side in (-1, 1):
        s.box((side * 0.62, 0, 2.24), (1.38, 0.62, 0.09), "#c97a5f", "#e2a184", 0.02, (0, side * 0.38, 0))
    return s

def gate():
    s = Shape()
    arch = [(-0.8 + 1.6 * i / 14, 1.75 + 0.62 * math.sin(math.pi * i / 14)) for i in range(15)]
    for x in (-0.8, 0.8):
        s.tube((x, 0, -0.1), (x, 0, 1.75), 0.07, 0.06, WOOD_D, WOOD)
    for a, b in zip(arch, arch[1:]):
        s.tube((a[0], 0, a[1]), (b[0], 0, b[1]), 0.06, 0.06, WOOD)
    for i, (x, z) in enumerate(arch[::1]):
        s.ball((x, (-1) ** i * 0.06, z + 0.04), 0.17, "#4f7f45", "#a3c878", 1, (1, 1, 1), 0.02)
        if i % 3 == 1:
            s.ball((x, -0.17, z + 0.06), 0.085, CLAY, "#f0b9a2", 1)
    s.box((-0.52, -0.32, 0.72), (0.9, 0.06, 1.1), "#e5d6b6", "#fffaf0", 0.02, (0, 0, -0.75))
    for side in (-1, 1):
        for k in (1.25, 1.75, 2.25):
            s.box((side * k, 0, 0.42), (0.12, 0.1, 1.0), "#e5d6b6", "#fffaf0", 0.03)
        for z in (0.3, 0.68):
            s.box((side * 1.58, 0.06, z), (1.55, 0.05, 0.1), "#efe3c8", None, 0.01)
    return s

# ---------- the signpost ----------
def post():
    s = Shape()
    s.ball((0, 0, -0.22), 1.0, "#5f8f4c", "#9cc278", 3, (1.35, 1.1, 0.42))
    s.tube((0, 0, 0), (0.03, 0, 3.05), 0.13, 0.11, WOOD_D, WOOD, 12)
    s.ball((0.03, 0, 3.07), 0.15, "#7a5a3a", "#a07a52", 2, (1, 1, 0.8))
    for a in range(9):
        t = a * math.tau / 9
        s.join(tuft(), at(math.cos(t) * 0.72, math.sin(t) * 0.55, 0.06, t, 0.9 + (a % 3) * 0.25))
    s.join(flower("#fff8e6", HONEY), at(-0.45, -0.5, 0.08, 0, 1.5)).join(flower(CLAY, HONEY), at(0.42, -0.52, 0.08, 1, 1.4))
    return s

def plank(length, height, left):
    """One arrow board, hung from its nail at the origin."""
    h, tip = height / 2, 0.24
    pts = [(-0.16, -h), (length - tip, -h), (length, 0), (length - tip, h), (-0.16, h)]
    if left:
        pts = [(-x, z) for x, z in pts][::-1]
    s = Shape().prism(pts, 0.1, Matrix(), "#6f4f30", "#a07a52", 0.018)
    return s.ball((0, -0.06, 0), 0.032, "#3b2a1a", None, 1)

BOARDS = [("sign_week", 1.72, 0.46, True, 2.66, 0.05), ("sign_table", 1.92, 0.44, False, 2.1, 0.035), ("sign_inside", 1.62, 0.42, True, 1.52, 0.02)]

# ---------- the two walkers: feet on z = 0, walking along +y ----------
SKIN, HAIR = "#9a6747", "#3b2a20"
def grownup():
    s = Shape()
    s.ball((0, 0, 0.98), 0.2, "#36503f", "#3f5a49", 2, (1.05, 0.8, 0.75))
    s.tube((0, 0, 0.88), (0, 0, 1.42), 0.235, 0.17, "#d5a43e", "#f0cf7c", 16)
    s.ball((0, 0, 1.42), 0.185, "#eac66b", "#f2d58a", 2, (1.08, 0.82, 0.55))
    s.tube((0, 0, 1.45), (0, 0, 1.56), 0.06, 0.055, SKIN)
    s.ball((0, 0.01, 1.67), 0.135, "#8a5a3d", SKIN, 3, (0.94, 1, 1.08))
    for x, y, z, r in [(0, -0.05, 1.72, 0.155), (0.1, -0.04, 1.65, 0.08), (-0.1, -0.04, 1.65, 0.08), (0.06, -0.1, 1.6, 0.075), (-0.06, -0.1, 1.6, 0.075), (0, -0.03, 1.91, 0.09), (0.055, -0.03, 1.88, 0.055), (-0.055, -0.03, 1.88, 0.055)]:
        s.ball((x, y, z), r, "#2e2018", "#5a4030", 2, (1, 1, 1), 0.012)
    for i in range(12):
        a = i * math.tau / 12
        s.ball((math.cos(a) * 0.142, math.sin(a) * 0.142 - 0.035, 1.765 + 0.03 * math.sin(a)), 0.036, CLAY, None, 1)
    s.tube((-0.16, -0.12, 1.44), (0.2, -0.2, 0.98), 0.016, 0.016, "#7d5a37", None, 6)
    s.box((0.2, -0.15, 0.9), (0.27, 0.13, 0.22), "#7a5735", "#a07a52", 0.03)
    s.box((0.2, -0.22, 0.95), (0.27, 0.03, 0.12), "#6c4c2e", None, 0.01)
    return s

def arm(length, r, sleeve, hand, swing=(0, 0)):
    end = Vector((swing[0], swing[1], -1)).normalized() * length
    return Shape().limb((0, 0, 0), end * 0.92, r, r * 0.78, sleeve, sleeve).ball(end * 1.04, r * 0.82, hand, None, 2)

def leg(length, r, trouser, shoe):
    s = Shape().limb((0, 0, 0), (0, 0, -length + 0.1), r, r * 0.76, trouser, trouser)
    return s.ball((0, 0.04, -length + 0.06), r * 1.0, "#4a331f" if shoe == WOOD_D else "#a04a2e", shoe, 2, (0.86, 1.45, 0.7))

def child():
    s = Shape()
    s.ball((0, 0, 0.5), 0.13, "#6e865c", "#7b9368", 2, (1.05, 0.85, 0.8))
    s.tube((0, 0, 0.45), (0, 0, 0.8), 0.155, 0.12, "#bd7055", "#e3a38c", 14)
    s.ball((0, 0, 0.8), 0.13, CLAY, "#e3a38c", 2, (1.08, 0.85, 0.6))
    s.box((0, -0.15, 0.65), (0.25, 0.14, 0.34), "#456f4b", "#6f9c69", 0.05)
    s.box((0, -0.225, 0.57), (0.17, 0.05, 0.13), "#3c6343", "#4a7350", 0.02)
    s.ball((0, -0.228, 0.72), 0.06, PARCH, None, 2, (0.55, 0.3, 1.1), 0, (0, 0.5, 0))
    s.ball((0, 0, 1.0), 0.118, "#a56f4c", "#b97f5a", 3, (0.95, 1, 1.05))
    s.ball((0, -0.02, 1.02), 0.127, "#4a2f1f", "#6b4630", 2, (1, 1, 0.95))
    s.tube((0, 0, 1.055), (0, 0, 1.075), 0.225, 0.215, "#e0cb95", "#f6e8bf", 24)
    s.ball((0, 0, 1.08), 0.128, "#eadbae", "#fff6da", 2, (1, 1, 0.82))
    s.tube((0, 0, 1.075), (0, 0, 1.115), 0.131, 0.13, CLAY, None, 20)
    return s

# ---------- where everything stands ----------
def scatter():
    P = {k: [] for k in ("oak", "roundtree", "pine", "tuft", "flower_clay", "flower_honey", "flower_cream", "fence", "cottage", "cottage_brown")}
    def put(k, x, y, s=1.0, r=None, sink=0.0):
        P[k].append([round(v, 3) for v in (x, y, land(x, y) - sink, random.uniform(0, math.tau) if r is None else r, s)])
    # Beside the walk: placed by hand, open on the right near the signpost.
    for k, x, y, s in [("pine", -7.4, -47, 1.25), ("oak", 7.6, -45, 1.1), ("roundtree", -6, -38, 1.15), ("pine", 8.4, -37, 1.3), ("pine", 10.6, -35, 1), ("oak", -7.6, -29, 1.15), ("roundtree", 6.6, -28, 1.1),
                       ("pine", -10, -23, 1.3), ("pine", -8.2, -20.5, 1), ("roundtree", 10.5, -19, 1.1), ("oak", -10.5, -6, 1.2), ("roundtree", -13.5, -4, 1), ("oak", 14.5, -3, 1.15), ("pine", 17.5, -1, 1.2), ("pine", 19.5, 1, 0.95)]:
        put(k, x, y, s)
    kinds = ("oak", "roundtree", "pine", "pine")
    tries = 0
    spots = []
    while len(spots) < 120 and tries < 6000:
        tries += 1
        x, y = random.uniform(-75, 75), random.uniform(6, 104)
        if off_road(x, y) < 3.6 or any(math.hypot(x - a, y - b) < 2.6 for a, b in spots):
            continue
        # Small woods, with open hillside between them.
        if math.sin(x * 0.13 + 1.7) * math.sin(y * 0.15 + 0.6) < 0.42 and random.random() > 0.05:
            continue
        if any(math.hypot(x - a, y - b) < 9 for a, b in ((-34, 47), (30, 47), (-15, 10), (15, 8))):
            continue
        spots.append((x, y))
        put(kinds[0 if math.sin(x * 0.2) > 0.5 else random.choice((1, 2, 3))], x, y, random.uniform(0.85, 1.35))
    for _ in range(560):
        y = random.uniform(-56, 16)
        x = random.choice((-1, 1)) * (1.75 + abs(random.gauss(0, 4.5)))
        if off_road(x, y) > 1.65:
            put("tuft", x, y, random.uniform(0.6, 1.35))
    for _ in range(46):
        y = random.uniform(-54, 14)
        x = random.choice((-1, 1)) * (2.1 + abs(random.gauss(0, 3)))
        if off_road(x, y) < 1.9:
            continue
        for _ in range(random.randint(3, 6)):
            put(random.choice(("flower_clay", "flower_honey", "flower_cream")), x + random.gauss(0, 0.4), y + random.gauss(0, 0.4), random.uniform(1, 1.7))
    for i in range(5):
        y = -41 + i * 2.5
        put("fence", 3.9 + 0.25 * math.sin(i), y, 1, math.pi / 2 + 0.06 * math.sin(i * 2))
    for i in range(4):
        put("fence", -6.4 - i * 2.4, 1.2 + i * 0.9, 1, 0.36)
    for k, x, y, r, s in [("cottage", -31.5, 43, 0.35, 1.25), ("cottage_brown", -37.5, 46, 0.1, 1.15), ("cottage", -28, 50, -0.2, 1.1), ("cottage_brown", -42, 52, 0.3, 1.2), ("cottage", -36, 55, 0, 1.1), ("cottage", 10, 74, -0.2, 1.3), ("cottage_brown", 14.5, 77, 0.1, 1.2)]:
        put(k, x, y, s, r, 0.1)
    one = {"tent": (-14.5, 8.6, 0.55, 1.15), "picnic": (13.6, 7.8, -0.25, 1.1), "windmill": (30, 48, -0.35, 1.7), "swingtree": (-19, 19, 0.2, 1.3), "sign": (2.6, 0.9, 0, 1), "gate": (-22.4, 20.5, 0.5, 1.1)}
    return P, {k: [x, y, round(land(x, y), 3), r, s] for k, (x, y, r, s) in one.items()}

def path_points(pts):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    keep = np.arange(0, d[-1], 1.0)
    return [[round(float(np.interp(k, d, pts[:, 0])), 3), round(float(np.interp(k, d, pts[:, 1])), 3), round(land(float(np.interp(k, d, pts[:, 0])), float(np.interp(k, d, pts[:, 1]))), 3)] for k in keep]

LIB = {
    "oak": oak, "roundtree": roundtree, "pine": pine, "tuft": tuft, "fence": fence, "windmill": windmill, "sails": sails, "tent": tent, "picnic": picnic, "swingtree": swingtree, "gate": gate,
    "garden": garden, "board": board, "cottage": cottage, "cottage_brown": lambda: cottage("#86603d"), "sign": post,
    "flower_clay": lambda: flower(CLAY, HONEY), "flower_honey": lambda: flower(HONEY, "#fff8e6"), "flower_cream": lambda: flower("#fff8e6", HONEY),
    "grownup": grownup, "grownup_leg": lambda: leg(0.92, 0.088, "#3b5545", WOOD_D), "grownup_arm": lambda: arm(0.56, 0.062, "#dcb04a", SKIN, (-0.12, 0)), "grownup_hold": lambda: arm(0.56, 0.062, "#e3b850", SKIN),
    "child": child, "child_leg": lambda: leg(0.47, 0.062, "#758d62", "#c25f3f"), "child_arm": lambda: arm(0.3, 0.043, "#c97b5f", "#b07a56", (0.2, 0)), "child_hold": lambda: arm(0.27, 0.043, "#c97b5f", "#b07a56"),
}

def export():
    places, ones = scatter()
    keep = [k for k in LIB if k not in ("garden", "board")]
    terrain()
    verge = road("verge", ROAD, 2.45, 0.035, "#cfb47a", near_sign(0.4))
    for side in (LEFT, RIGHT):
        verge.join(road("", side, 2.25, 0.03, "#cfb47a", lambda t: 1 - 0.45 * t))
    verge.obj("verge")
    sand = road("road", ROAD, 2.05, 0.06, "#f7ebc8", near_sign(0))
    for side in (LEFT, RIGHT):
        sand.join(road("", side, 1.85, 0.05, "#f7ebc8", lambda t: 1 - 0.45 * t))
    sand.obj("road")
    for k in keep:
        LIB[k]().obj(k)
    for name, length, height, left, _, _ in BOARDS:
        plank(length, height, left).obj(name)
    bpy.context.scene["valley"] = json.dumps({
        "places": places, "ones": ones, "walk": path_points(ROAD),
        "boards": [{"name": n, "length": l, "height": h, "left": left, "z": z, "tilt": t} for n, l, h, left, z, t in BOARDS],
    }, separators=(",", ":"))
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "valley.glb"), export_format="GLB", export_extras=True, export_materials="NONE",
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=False, export_animations=False, export_yup=True)

if __name__ == "__main__":
    export()
