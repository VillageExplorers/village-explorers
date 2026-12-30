"""Colours and mesh helpers shared by the valley's models. Everything is painted per vertex."""
import json, math, os, random, sys
import bpy  # before bmesh, which it brings along
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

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

# ---------- what things are made of ----------
# Kept in the alpha of each vertex colour; the page's shader adds the grain, the knit, the tiles (paint.ts).
KINDS = ["plain", "woodx", "woody", "woodz", "bark", "cloth", "roof", "stone", "plaster", "skin", "hair", "foliage", "wicker", "linen"]
_WOODS = {"#94704a", "#6c4c2e", "#7a5a3a", "#84613e", "#7a5735", "#8a6644", "#b98f61", "#c49b6c", "#af8557", "#caa677", "#b48e63", "#a3825c", "#6f4f30", "#7d5a37", "#5a412c", "#a07a52"}
_OF = {"#6b4e35": "bark", "#5d4430": "bark", "#56402c": "bark", "#54402d": "bark", "#b9654a": "roof", "#c57355": "roof", "#c97a5f": "roof", "#86603d": "roof",
       "#eadbbb": "plaster", "#fff3dc": "plaster", "#efe0c0": "plaster", "#dfe6cc": "plaster", "#e5d6b6": "plaster", "#cbbf9f": "stone", "#8c9488": "stone", "#7d8379": "stone",
       "#a9a897": "stone", "#bdbba8": "stone", "#9b9c8c": "stone", "#cfcbb6": "stone", "#a5644c": "stone"}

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
        self.v, self.f, self.c, self.s, self.m = [], [], [], [], []
        self.kind = None  # what the next parts are made of; worked out from their colour if not said
        self.knit = {}  # rows and stitches, for knitted things: vertex -> (angle, stitches all round, row)
        self.uv = {}  # places on the leaf sheet, for foliage: vertex -> (u, v)
        self.n = {}  # normals of our own, for foliage: vertex -> direction
        self.part = {}  # what moves on its own: vertex -> its joint (people.py, JOINTS)
        self.late = None  # what is not there all the time, and so keeps no light out

    def of(self, kind):
        self.kind = kind
        return self

    def made(self, lo, axis):
        k = self.kind or ("wood" if lo in _WOODS else _OF.get(lo, "plain"))
        if k == "wood":
            a = [abs(v) for v in axis]
            k = "wood" + "xyz"[a.index(max(a))]
        return KINDS.index(k)

    def add(self, bm, m, lo, hi=None, smooth=True, wob=0.0, axis=(0, 0, 1)):
        a, b = lin(lo), lin(hi or lo)
        bm.transform(m)
        zs = [v.co.z for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        base = len(self.v)
        kind = self.made(lo, axis)
        bm.verts.ensure_lookup_table()
        for v in bm.verts:
            p = v.co.copy()
            if wob:
                k = math.sin(p.x * 5.1 + p.y * 3.7) + math.sin(p.z * 6.3 + p.x * 2.9)
                p += v.normal * k * wob
            self.v.append(p[:])
            self.c.append(mix(a, b, (v.co.z - z0) / max(1e-6, z1 - z0)))
            self.m.append(kind)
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
        return self.add(bm, m, lo, hi, smooth, 0.0, d)

    def limb(self, a, b, r0, r1, lo, hi=None):
        self.tube(a, b, r0, r1, lo, hi)
        return self.ball(a, r0, lo, lo, 2).ball(b, r1, hi or lo, hi or lo, 2)

    def loft(self, rows, colour, around=True):
        """One smooth surface through rows of points; `colour(i, j)` paints point j of row i."""
        n, base = len(rows[0]), len(self.v)
        for i, row in enumerate(rows):
            for j, p in enumerate(row):
                self.v.append(tuple(p))
                self.c.append(colour(i, j))
                self.m.append(self.made("", (0, 0, 1)))
        for i in range(len(rows) - 1):
            for j in range(n if around else n - 1):
                k = (j + 1) % n
                self.f.append([base + i * n + j, base + i * n + k, base + (i + 1) * n + k, base + (i + 1) * n + j])
                self.s.append(True)
        return self

    def box(self, at, size, lo, hi=None, bevel=0.03, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bm.transform(Matrix.Diagonal((*size, 1)))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", profile=0.6)
        long = Vector([float(v == max(size)) for v in size])
        return self.add(bm, Matrix.Translation(at) @ euler(rot), lo, hi, False, 0.0, euler(rot).to_3x3() @ long)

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

    def card(self, at_, turn, w, l, cell, lo, hi, normal):
        """A flat piece cut from the leaf sheet: `w` wide, `l` long from its foot, a little folded."""
        base = len(self.v)
        for x, y, zz in ((-1, 0, 0), (0, 0, 0.12), (1, 0, 0), (-1, 1, -0.1), (0, 1, 0.04), (1, 1, -0.1)):
            v = at_ + turn @ Vector((x * w / 2, y * l, zz * w))
            i = len(self.v)
            self.n[i] = normal(v, x)
            self.uv[i] = ((cell + 0.5 + x * 0.48) / 4, 0.01 + y * 0.98)
            self.v.append(v[:])
            self.c.append(mix(lo, hi, 0.25 + 0.75 * y))
            self.m.append(KINDS.index("foliage"))
        self.f += [[base, base + 1, base + 4, base + 3], [base + 1, base + 2, base + 5, base + 4]]
        self.s += [True, True]

    def leaves(self, centre, r, count, size, dark, light, squash=(1, 1, 1), droop=0.0):
        """Sprigs over a ball of foliage, lit as one soft shape instead of as separate cards."""
        a, b, C = lin(dark), lin(light), Vector(centre)
        for i in range(count):
            z = 1 - 2 * (i + 0.5) / count
            t = i * 2.399963 + random.uniform(-0.2, 0.2)
            k = math.sqrt(max(0, 1 - z * z))
            d = Vector((math.cos(t) * k, math.sin(t) * k, z))
            q = d.to_track_quat("Z", "Y").to_matrix() @ euler((random.uniform(0.1, 0.75), random.uniform(-0.45, 0.45), 0)).to_3x3()
            q = Matrix.Rotation(random.uniform(0, math.tau), 3, d) @ q
            l = size * random.uniform(0.8, 1.25)
            at_ = C + Vector((d.x * squash[0], d.y * squash[1], d.z * squash[2])) * r * random.uniform(0.86, 1.0) - (q @ Vector((0, 1, 0))) * l * 0.5
            tone = 0.42 + 0.4 * d.z + random.uniform(-0.2, 0.2)
            face = q @ Vector((0, 0, 1))
            def normal(v, x, d=d, face=face):
                o = v - C
                return (o.normalized() * 0.86 + Vector((0, 0, 0.22)) + face * 0.28)[:]
            self.card(at_, q, l * 0.92, l, 0, mix(a, b, tone - 0.22), mix(a, b, tone + 0.14), normal)
        return self

    def join(self, other, m=Matrix()):
        base = len(self.v)
        turn = m.to_3x3().normalized()
        self.n.update({i + base: (turn @ Vector(n))[:] for i, n in other.n.items()})
        self.v += [(m @ Vector(v))[:] for v in other.v]
        self.f += [[i + base for i in f] for f in other.f]
        self.c += other.c
        self.m += other.m
        self.knit.update({i + base: k for i, k in other.knit.items()})
        self.uv.update({i + base: uv for i, uv in other.uv.items()})
        self.part.update({i + base: j for i, j in other.part.items()})
        self.s += other.s
        if other.late:
            self.late = (self.late or Shape()).join(other.late, m)
        return self

    def moving(self, joint):
        """Everything so far that has no joint yet moves with this one."""
        for i in range(len(self.v)):
            self.part.setdefault(i, joint)
        return self

    def apart(self):
        """The still part and each moving part, as shapes of their own."""
        out = {}
        for f, smooth in zip(self.f, self.s):
            out.setdefault(self.part.get(f[0]), ([], []))
            out[self.part.get(f[0])][0].append(f)
            out[self.part.get(f[0])][1].append(smooth)
        for joint, (faces, smooth) in out.items():
            ids = {i: k for k, i in enumerate(sorted({i for f in faces for i in f}))}
            s = Shape()
            for i in ids:
                s.v.append(self.v[i])
                s.c.append(self.c[i])
                s.m.append(self.m[i])
            for mine, theirs in ((s.knit, self.knit), (s.uv, self.uv), (s.n, self.n)):
                mine.update({k: theirs[i] for i, k in ids.items() if i in theirs})
            s.f, s.s = [[ids[i] for i in f] for f in faces], smooth
            yield joint, s

    def mesh(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.polygons.foreach_set("use_smooth", self.s)
        me.update()
        return me

    def fused(self, voxel=0.012, smooth=3, faces=None, sculpt=None):
        """The parts grown together into one skin, smoothed, then worked over: `sculpt(p, n)` pushes it in or out."""
        o = bpy.data.objects.new("clay", self.mesh("clay"))
        bpy.context.scene.collection.objects.link(o)
        r = o.modifiers.new("skin", "REMESH")
        r.mode, r.voxel_size, r.adaptivity = "VOXEL", voxel, 0
        k = o.modifiers.new("soft", "SMOOTH")
        k.factor, k.iterations = 0.5, smooth
        def taken():
            bpy.context.view_layer.update()
            return bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        me = taken()
        if sculpt:
            for v, p in zip(me.vertices, [v.co + v.normal * sculpt(v.co, v.normal) for v in me.vertices]):
                v.co = p
        if faces and len(me.polygons) * 2 > faces:
            o.modifiers.clear()
            o.data = me
            d = o.modifiers.new("less", "DECIMATE")
            d.ratio = faces / (len(me.polygons) * 2)
            me = taken()
        tree = BVHTree.FromPolygons(self.v, self.f)
        out = Shape()
        for v in me.vertices:
            _, _, f, _ = tree.find_nearest(v.co)
            near = min(self.f[f], key=lambda i: (Vector(self.v[i]) - v.co).length)
            out.v.append(v.co[:])
            out.c.append(self.c[near])
            out.m.append(self.m[near])
        out.f = [list(f.vertices) for f in me.polygons]
        out.s = [True] * len(out.f)
        bpy.data.objects.remove(o)
        return out

    def knitted(self, line, r, stitch=0.0125, row=0.0105):
        """Works out where every stitch goes, round and round along `line`, so they follow the sleeve."""
        pts = [Vector(p) for p in line]
        n = max(8, round(math.tau * r / stitch))
        dirs = [(b - a).normalized() for a, b in zip(pts, pts[1:])]
        side = [dirs[0].orthogonal().normalized()]
        for a, b in zip(dirs, dirs[1:]):
            side.append((a.rotation_difference(b) @ side[-1]).normalized())
        start = [0.0]
        for a, b in zip(pts, pts[1:]):
            start.append(start[-1] + (b - a).length)
        for i, v in enumerate(self.v):
            if i in self.knit or KINDS[self.m[i]] != "cloth":
                continue
            p, best = Vector(v), None
            for j, d in enumerate(dirs):
                t = (p - pts[j]).dot(d)
                l = start[j + 1] - start[j]
                q = max(0 if j else t, min(t, t if j == len(dirs) - 1 else l))
                away = (p - pts[j] - d * q).length
                if best is None or away < best[0]:
                    o = p - pts[j] - d * t
                    best = (away, math.atan2(o.dot(d.cross(side[j])), o.dot(side[j])), start[j] + t)
            self.knit[i] = (best[1], n, best[2] / row)
        return self

    def tint(self, lo, hi):
        """Colours it from foot to top."""
        z = [v[2] for v in self.v]
        a, b, z0, z1 = lin(lo), lin(hi), min(z), max(z)
        self.c = [mix(a, b, (q - z0) / (z1 - z0)) for q in z]
        return self

    def shaded(self, reach, ground=True, floor=0.36, rays=22):
        """Darkens the places little light gets into: creases, corners, under eaves, where things meet the ground."""
        me = self.mesh("shade")
        tree = BVHTree.FromPolygons(self.v, self.f)
        dirs = []
        for i in range(rays):
            z = math.sqrt((i + 0.5) / rays)
            a, k = i * 2.399963, math.sqrt(1 - z * z)
            dirs.append(Vector((math.cos(a) * k, math.sin(a) * k, z)))
        for i, v in enumerate(me.vertices):
            n = Vector(self.n[i]).normalized() if i in self.n else v.normal
            q = n.to_track_quat("Z", "Y")
            p, open_ = v.co + n * 0.012 * min(1, reach), 0.0
            for d in dirs:
                w = q @ d
                hit = tree.ray_cast(p, w, reach)[3]
                if ground and w.z < 0 and p.z > 0:
                    down = -p.z / w.z
                    if down < reach:
                        hit = min(hit or reach, down)
                open_ += 1 if hit is None else hit / reach
            k = floor + (1 - floor) * (open_ / rays) ** 1.25
            # Shade keeps some warmth.
            self.c[i] = self.c[i] * np.array([k ** 0.9, k, k ** 0.96])
        bpy.data.meshes.remove(me)
        return self

    def split(self, longest):
        """Cuts large flat faces up, so that shading has somewhere to sit."""
        for _ in range(4):
            f2, s2, cut = [], [], {}
            def half(a, b):
                key = (min(a, b), max(a, b))
                if key not in cut:
                    cut[key] = len(self.v)
                    self.v.append(((Vector(self.v[a]) + Vector(self.v[b])) / 2)[:])
                    self.c.append((self.c[a] + self.c[b]) / 2)
                    self.m.append(self.m[a])
                return cut[key]
            for f, smooth in zip(self.f, self.s):
                if len(f) == 4:
                    e = [(Vector(self.v[f[i]]) - Vector(self.v[f[(i + 1) % 4]])).length for i in range(4)]
                    k = 0 if e[0] + e[2] >= e[1] + e[3] else 1
                    if max(e) > longest:
                        a, b, c, d = f[k:] + f[:k]
                        x, y = half(a, b), half(c, d)
                        f2 += [[a, x, y, d], [x, b, c, y]]
                        s2 += [smooth, smooth]
                        continue
                f2.append(f)
                s2.append(smooth)
            if len(f2) == len(self.f):
                break
            self.f, self.s = f2, s2
        return self

    def obj(self, name):
        me = self.mesh(name)
        me.validate()
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        col.data.foreach_set("color", np.c_[np.clip(np.array(self.c), 0, 1), np.array(self.m) / 16].ravel())
        me.color_attributes.active_color = col
        me.materials.append(mat)
        if self.uv:
            # Everything that is not a leaf takes its colour from the plain corner of the sheet.
            layer = me.uv_layers.new(name="sheet")
            layer.data.foreach_set("uv", [c for l in me.loops for c in self.uv.get(l.vertex_index, (0.875, 0.5))])
        if self.knit:
            # Per corner, so that a round of stitches can close where its angle starts over.
            if not self.uv:
                me.uv_layers.new(name="sheet").data.foreach_set("uv", [0.875, 0.5] * len(me.loops))
            layer = me.uv_layers.new(name="knit")
            out = np.zeros(len(me.loops) * 2)
            low = min(k[2] for k in self.knit.values())
            for f in me.polygons:
                first = None
                for l in f.loop_indices:
                    k = self.knit.get(me.loops[l].vertex_index)
                    if not k:
                        continue
                    a = k[0]
                    if first is None:
                        first = a
                    a -= math.tau * round((a - first) / math.tau)
                    out[l * 2] = min(1, max(0, (a / math.tau + 1) * k[1] / 512))
                    out[l * 2 + 1] = min(1, max(0, (k[2] - low) / 512))
            layer.data.foreach_set("uv", out)
        me.update()
        if self.n:
            normals = [self.n.get(i, tuple(v.normal)) for i, v in enumerate(me.vertices)]
            me.normals_split_custom_set_from_vertices(normals)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o

def euler(r):
    return Matrix.Rotation(r[2], 4, "Z") @ Matrix.Rotation(r[1], 4, "Y") @ Matrix.Rotation(r[0], 4, "X")

def at(x, y, z, rz=0.0, s=1.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(s, 4)

