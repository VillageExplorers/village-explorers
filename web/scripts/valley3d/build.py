"""
The homepage's world, modelled in code with Blender.

    python3 -m venv .venv && .venv/bin/pip install bpy numpy
    .venv/bin/python scripts/valley3d/build.py            # public/journey/valley.glb
    npx @gltf-transform/cli meshopt public/journey/valley.glb public/journey/valley.glb --level medium --quantize-position 13 --quantize-normal 8 --quantize-texcoord 16

Units are metres. Blender's Y is "ahead" on the walk and Z is up (the export
turns that into three.js's -Z and Y). Everything is coloured per vertex, so
there are no textures to load; leaves and grass are cut from a small sheet the
page draws itself (paint.ts). Each model is exported once; where they stand,
the roads and the height of the ground are in the scene's extras, for
components/journey/valley3d.
"""
import base64
from kit import *
import nature as N, village as V, people as P, world as W

LIB = {
    "oak": N.oak, "roundtree": N.roundtree, "pine": N.pine, "oak_near": N.oak_near, "roundtree_near": N.roundtree_near, "pine_near": N.pine_near,
    "grass": N.grass, "bush": N.bush, "rock": N.rock, "mushroom": N.mushroom, "sheep": N.sheep,
    "flower_clay": lambda: N.flower(CLAY, HONEY), "flower_honey": lambda: N.flower(HONEY, "#fff8e6"), "flower_cream": lambda: N.flower("#fff8e6", HONEY),
    "fence": V.fence, "windmill": V.windmill, "sails": V.sails, "tent": V.tent, "picnic": V.picnic, "swingtree": V.swingtree, "gate": V.gate, "garden": V.garden,
    "cottage": V.cottage, "cottage_brown": lambda: V.cottage("#86603d"), "cottage_far": V.cottage_far, "cottage_brown_far": lambda: V.cottage_far("#86603d"), "sign": V.post,
    "house": V.house, "shelf": V.shelf, "table": V.table, "blanket": V.blanket, "billboard": V.billboard, "notices": V.notices, "village_gate": V.village_gate, "lantern": V.lantern, "glow": V.glow,
    "campfire": P.campfire, "campers": P.round_the_fire, "writer": P.writer,
    "grownup": P.grownup, "grownup_leg": lambda: P.leg(0.92, 0.088, "#3b5545", WOOD_D), "grownup_arm": lambda: P.arm(0.56, 0.062, "#dcb04a", P.SKIN, (-0.12, 0), -1), "grownup_hold": lambda: P.arm(0.56, 0.062, "#e3b850", P.SKIN, palm=(0.25, -1, 0), curl=0.72), "grownup_carry": P.carrying, "grownup_phone": P.phoning,
    "child": P.child, "child_leg": lambda: P.leg(0.47, 0.062, "#758d62", "#c25f3f"), "child_arm": lambda: P.arm(0.3, 0.043, "#c97b5f", P.KID_SKIN, (0.2, 0)), "child_hold": lambda: P.arm(0.27, 0.043, "#c97b5f", P.KID_SKIN, (0, 0), -1, (0.2, 1, 0), 0.6),
}

# How far to look for what keeps the light out, in metres; and how finely to cut large flat faces for it.
SHADE = {"house": (0.8, 0.7, 0.74), "cottage": (0.5, 0.6, 0.55), "cottage_brown": (0.5, 0.6, 0.55), "windmill": (0.7, 0.9, 0.55), "shelf": (0.3, 0.3, 0.78), "table": (0.4, 0.3), "billboard": (0.8, 0.6), "notices": (0.6, 0.4), "village_gate": (0.6, 0.6),
         "tent": (0.8, 0.5), "picnic": (0.5, 0.4), "garden": (0.4, 0.3), "swingtree": (0.6, 9), "gate": (0.4, 0.5), "fence": (0.3, 0.5), "sign": (0.5, 9), "blanket": (0.3, 9), "campfire": (0.35, 9), "campers": (0.3, 9), "writer": (0.3, 9),
         "grownup": (0.22, 9), "child": (0.18, 9), "grownup_carry": (0.06, 9), "grownup_phone": (0.06, 9), "rock": (0.3, 9), "mushroom": (0.12, 9), "sheep": (0.25, 9), "lantern": (0.2, 9), "sails": (0.2, 9)}
FLOATING = {"grownup_carry", "grownup_phone", "sails"}  # not standing on the ground

def b64(a):
    return base64.b64encode(a.tobytes()).decode()

if __name__ == "__main__":
    places, ones = W.scatter()
    for name, make in LIB.items():
        s = make()
        if name in SHADE:
            reach, cut, *floor = SHADE[name]
            s.split(cut).shaded(reach, name not in FLOATING, *floor)
        if s.late:
            s.join(s.late)
        for joint, part in s.apart():
            part.obj(f"{name}_{joint}" if joint else name)
        print(name, sum(len(f) - 2 for f in s.f), flush=True)
    for name, length, height, left, _, _ in V.BOARDS:
        V.plank(length, height, left).obj(name)
    xs, ys, zs = W.grid()
    line = lambda pts: [[round(float(x), 2), round(float(y), 2)] for x, y in pts]
    bpy.context.scene["valley"] = json.dumps({
        "places": places, "ones": ones, "joints": P.JOINTS, "road": line(W.ROAD), "sides": [line(s) for s in W.SIDES],
        # Heights in centimetres.
        "ground": {"xs": [round(float(x), 2) for x in xs], "ys": [round(float(y), 2) for y in ys], "heights": b64(np.round(zs * 100).astype("<i2"))},
        "boards": [{"name": n, "length": l, "height": h, "left": left, "z": z, "tilt": t} for n, l, h, left, z, t in V.BOARDS],
    }, separators=(",", ":"))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/journey")
    os.makedirs(out, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, "valley.glb"), export_format="GLB", export_extras=True, export_materials="NONE",
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=True, export_animations=False, export_yup=True)
