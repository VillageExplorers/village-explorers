"""Colours and mesh helpers shared by the valley's models. Everything is painted per vertex."""
import json, math, os, random, sys
import bpy  # before bmesh, which it brings along
import bmesh
import numpy as np
from mathutils import Matrix, Vector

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
        self.n = {}  # normals of our own, for foliage: vertex -> direction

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

    def leaves(self, centre, r, count, size, dark, light, squash=(1, 1, 1), droop=0.0):
        """Leaves over a ball of foliage, lit as one soft shape instead of as separate cards."""
        a, b, C = lin(dark), lin(light), Vector(centre)
        for i in range(count):
            z = 1 - 2 * (i + 0.5) / count
            t = i * 2.399963 + random.uniform(-0.2, 0.2)
            k = math.sqrt(max(0, 1 - z * z))
            d = Vector((math.cos(t) * k, math.sin(t) * k, z))
            q = d.to_track_quat("Z", "Y").to_matrix().to_4x4() @ euler((random.uniform(-0.75, 0.75), random.uniform(-0.75, 0.75), random.uniform(0, math.tau)))
            at_ = C + Vector((d.x * squash[0], d.y * squash[1], d.z * squash[2])) * r * random.uniform(0.9, 1.1)
            l = size * random.uniform(0.7, 1.25)
            base = len(self.v)
            # A folded leaf: two triangles about its spine.
            for x, y, zz in ((0, -l * 0.62, -droop * l), (l * 0.36, 0, 0.07 * l), (0, l * 0.62, -droop * l), (-l * 0.36, 0, 0.07 * l)):
                v = at_ + q @ Vector((x, y, zz))
                self.n[len(self.v)] = (d * 0.86 + Vector((0, 0, 0.22)) + (q @ Vector((0, 0, 1))) * 0.2).normalized()[:]
                self.v.append(v[:])
                self.c.append(mix(a, b, 0.5 + 0.42 * d.z + random.uniform(-0.2, 0.2)))
            self.f += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
            self.s += [True, True]
        return self

    def join(self, other, m=Matrix()):
        base = len(self.v)
        turn = m.to_3x3().normalized()
        self.n.update({i + base: (turn @ Vector(n))[:] for i, n in other.n.items()})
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

