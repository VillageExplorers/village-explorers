"""Things people made: cottages, the windmill, fences, the signpost."""
from kit import *
from nature import tuft, flower, roundtree

def leafy_box(s, c, w, blooms):
    """A window box: soil, trailing leaves and flowers."""
    s.box(c, (w, 0.18, 0.13), WOOD, None, 0.02)
    n = int(w / 0.055)
    for i in range(n):
        x = c[0] - w / 2 + w * (i + 0.5) / n
        s.of("foliage").ball((x, c[1] - 0.05 + 0.05 * (i % 2), c[2] + 0.08 + 0.02 * math.sin(i * 2.3)), 0.055, "#4f7f45", "#a3c878", 1, (1, 1, 0.8), 0.01).of(None)
        if i % 2:
            blossom(s, Vector((x, c[1] - 0.07, c[2] + 0.135 + 0.02 * math.sin(i))), Vector((0.2 * math.sin(i * 1.7), -0.7, 0.7)).normalized(), 0.045, blooms[i // 2 % len(blooms)])

def blossom(s, c, d, r, petal):
    q = d.to_track_quat("Z", "Y")
    s.of("plain")
    for i in range(5):
        a = i * math.tau / 5
        s.ball(c + q @ Vector((math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, r * 0.1)), r * 0.46, petal, None, 1, (1, 1, 0.75))
    s.ball(c + d * r * 0.3, r * 0.34, HONEY, None, 1).of(None)

def stones(s, x0, x1, y, h, face=-1, size=0.24):
    """A course of rounded stones along a wall's foot."""
    n = max(1, int((x1 - x0) / size))
    rows = max(1, int(h / 0.17))
    for r in range(rows):
        for i in range(n):
            t = (i + 0.5 + 0.5 * (r % 2)) / n
            if t < 1:
                s.box((x0 + (x1 - x0) * t, y + face * 0.02, (r + 0.5) * h / rows), ((x1 - x0) / n * (0.93 + 0.05 * math.sin(i * 3.1)), 0.1, h / rows * 0.92), ("#a9a897", "#bdbba8", "#9b9c8c")[(i * 7 + r * 3) % 3], ("#c9c7b4", "#d8d5c2", "#bcbca9")[(i * 5 + r) % 3], 0.03)

def panelled(s, c, w, h, lo, hi, knob):
    """A plank door in its frame, with hinges."""
    x, y, z = c
    n = 5
    for i in range(n):
        s.box((x - w / 2 + w * (i + 0.5) / n, y, z), (w / n - 0.012, 0.08, h), lo, hi, 0.012)
    for q in (-0.3, 0.3):
        s.box((x, y - 0.045, z + q * h), (w * 0.94, 0.03, 0.08), "#5a412c", None, 0.008)
    for q in (-1, 1):
        s.box((x + q * (w / 2 + 0.045), y, z + 0.03), (0.09, 0.15, h + 0.1), "#e7d9b9", "#fffaf0", 0.015)
    s.box((x, y - 0.01, z + h / 2 + 0.07), (w + 0.26, 0.19, 0.1), "#e7d9b9", "#fffaf0", 0.015)
    s.ball((x + knob, y - 0.08, z), 0.04, HONEY, None, 2)

def cottage(roof="#c97a5f", wall="#fff3dc"):
    s = Shape()
    s.box((0, 0, 0.9), (2.6, 2.1, 2.0), "#eadbbb", wall, 0.05)
    s.prism([(-1.3, 0), (1.3, 0), (0, 1.35)], 2.08, Matrix.Translation((0, 0, 1.85)), wall)
    a = math.atan2(1.35, 1.3)
    # Rows of tiles, each lying on the one below.
    for side in (-1, 1):
        for i in range(7):
            t = 0.14 + i * 0.31
            s.of("roof").box((side * math.cos(a) * t, 0, 3.3 - math.sin(a) * t), (0.36, 2.62, 0.07), roof, "#e2a184", 0.02, (0, side * (a + 0.1), 0)).of(None)
        s.box((side * 1.36, 0, 1.78), (0.07, 2.62, 0.12), "#e7d9b9", "#fffaf0", 0.015)
        for y in (-1.28, 1.28):
            s.box((side * 0.72, y, 2.5), (2.05, 0.07, 0.13), "#e7d9b9", "#fffaf0", 0.015, (0, side * a, 0))
        stones(s, -1.33, 1.33, side * 1.05, 0.34, side)
    s.of("roof").tube((0, -1.33, 3.34), (0, 1.33, 3.34), 0.085, 0.085, roof, "#e2a184", 10).of(None)
    s.box((0.72, 0.35, 3.1), (0.36, 0.36, 1.0), "#a5644c", "#b87a61", 0.03).box((0.72, 0.35, 3.62), (0.44, 0.44, 0.09), "#8a5442", None, 0.02).of("plain").tube((0.72, 0.35, 3.62), (0.72, 0.35, 3.84), 0.09, 0.075, "#b9654a", "#d98d70", 12).of(None)
    panelled(s, (0, -1.09, 0.65), 0.6, 1.2, "#6c4c2e", "#8a6644", 0.2)
    for x in (-0.8, 0.8):
        s.of("plain").box((x, -1.06, 1.12), (0.52, 0.08, 0.56), "#f4c95a", "#ffe7a0", 0.02)
        for dx, w, h in ((0, 0.05, 0.6), (-0.27, 0.06, 0.62), (0.27, 0.06, 0.62)):
            s.box((x + dx, -1.095, 1.12), (w, 0.08, h), PARCH, None, 0.008)
        for dz in (-0.29, 0, 0.29):
            s.box((x, -1.095, 1.12 + dz), (0.58, 0.08, 0.05), PARCH, None, 0.008)
        for q in (-1, 1):
            if abs(x + q * 0.39) > 0.42:
                for k in range(6):
                    s.box((x + q * 0.38, -1.075, 0.88 + k * 0.095), (0.16, 0.05, 0.085), "#4e7a5c", "#6f9c78", 0, (0.25, 0, 0))
        s.kind = None
        leafy_box(s, (x, -1.16, 0.77), 0.6, (CLAY, "#fff3df", "#f0b9a2"))
    s.box((0, -1.4, 0.03), (0.95, 0.55, 0.12), "#cbbf9f", None, 0.03)
    return s

def cottage_far(roof="#c97a5f", wall="#fff3dc"):
    """The same cottage for when it is a long way off."""
    s = Shape()
    s.box((0, 0, 0.9), (2.6, 2.1, 2.0), "#eadbbb", wall, 0)
    s.prism([(-1.3, 0), (1.3, 0), (0, 1.35)], 2.08, Matrix.Translation((0, 0, 1.85)), wall)
    a = math.atan2(1.35, 1.3)
    for side in (-1, 1):
        s.of("roof").box((side * 0.79, 0, 2.52), (2.15, 2.62, 0.14), roof, "#e2a184", 0, (0, side * a, 0)).of(None)
        s.box((0, side * 1.07, 0.17), (2.66, 0.08, 0.34), "#a9a897", "#c9c7b4", 0)
        s.box((side * 0.72, -1.28, 2.5), (2.05, 0.07, 0.13), "#fffaf0", None, 0, (0, side * a, 0))
    s.box((0.72, 0.35, 3.1), (0.36, 0.36, 1.05), "#a5644c", "#b87a61", 0).box((0, -1.07, 0.65), (0.78, 0.1, 1.3), "#6c4c2e", "#8a6644", 0)
    for x in (-0.8, 0.8):
        s.of("plain").box((x, -1.08, 1.12), (0.52, 0.08, 0.56), "#f4c95a", "#ffe7a0", 0).box((x, -1.12, 1.12), (0.05, 0.05, 0.6), PARCH, None, 0).box((x, -1.12, 1.12), (0.56, 0.05, 0.05), PARCH, None, 0)
        s.box((x, -1.16, 0.8), (0.6, 0.18, 0.16), "#5f8f4c", CLAY, 0).of(None)
    return s

def windmill():
    s = Shape()
    s.tube((0, 0, -0.4), (0, 0, 5.2), 1.55, 1.0, "#e5d6b6", "#fff6e2", 20)
    s.tube((0, 0, 1.7), (0, 0, 1.86), 1.42, 1.4, CLAY, None, 20)
    s.ball((0, 0, 5.15), 1.12, "#b9654a", "#dd9478", 3, (1, 1, 0.95))
    panelled(s, (0, -1.5, 0.7), 0.72, 1.4, "#6c4c2e", "#8a6644", 0.25)
    for i in range(3):
        for q in range(22):
            a = (q + 0.5 * (i % 2)) * math.tau / 22
            r = 1.56 - i * 0.02
            s.box((math.cos(a) * r, math.sin(a) * r, 0.1 + i * 0.2), (0.12, 0.42, 0.19), ("#a9a897", "#bdbba8", "#9b9c8c")[(q + i) % 3], ("#c9c7b4", "#d8d5c2", "#bcbca9")[(q * 2 + i) % 3], 0.03, (0, 0, a))
    for a in (0.6, 2.2, 3.9):
        c, sn = math.cos(a), math.sin(a)
        s.of("plain").box((c * 1.25, sn * 1.25, 2.9), (0.16, 0.42, 0.56), "#f4c95a", "#ffe7a0", 0.02, (0, 0, a)).box((c * 1.31, sn * 1.31, 2.9), (0.12, 0.05, 0.62), PARCH, None, 0, (0, 0, a)).box((c * 1.31, sn * 1.31, 2.9), (0.12, 0.5, 0.05), PARCH, None, 0, (0, 0, a)).of(None)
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


# ---------- the explorers' house, open front and back ----------
HOUSE = {"w": 9.0, "d": 10.0, "h": 2.9, "door": 1.8, "lintel": 2.4}
def wall_with_openings(s, length, place, lo, hi, openings, h=2.9, t=0.22):
    """A wall along local x; `openings` are (centre, width, sill, head). `place` puts it in the room."""
    edges = sorted({-length / 2, length / 2, *[c - w / 2 for c, w, _, _ in openings], *[c + w / 2 for c, w, _, _ in openings]})
    for a, b in zip(edges, edges[1:]):
        hole = next((o for o in openings if abs((a + b) / 2 - o[0]) < o[1] / 2), None)
        for z0, z1 in ([(0, h)] if not hole else [(0, hole[2]), (hole[3], h)]):
            if z1 - z0 > 0.01:
                s.join(Shape().box(((a + b) / 2, 0, (z0 + z1) / 2), (b - a, t, z1 - z0), lo, hi, 0), place)

def window(s, place, w, z0, z1, frame="#fffaf0"):
    f = Shape()
    f.box((0, 0, z0), (w + 0.16, 0.34, 0.08), frame, None, 0.015).box((0, 0, z1), (w + 0.12, 0.28, 0.08), frame, None, 0.015)
    for x in (-w / 2, w / 2):
        f.box((x, 0, (z0 + z1) / 2), (0.08, 0.28, z1 - z0), frame, None, 0.015)
    f.box((0, 0, (z0 + z1) / 2), (0.05, 0.06, z1 - z0), frame, None, 0).box((0, 0, (z0 + z1) / 2), (w, 0.06, 0.05), frame, None, 0)
    s.join(f, place)

def house():
    s = Shape()
    W, D, H, DOOR, LINTEL = HOUSE["w"], HOUSE["d"], HOUSE["h"], HOUSE["door"], HOUSE["lintel"]
    T, R = Matrix.Translation, lambda a: Matrix.Rotation(a, 4, "Z")
    out, warm = ("#efe0c0", "#fffaf0"), ("#efe0c0", "#fff6e2")
    door = (0, DOOR, 0, LINTEL)
    front = [door, (-2.9, 1.3, 0.95, 2.15), (2.9, 1.3, 0.95, 2.15)]
    side = [(-2.4, 1.5, 0.9, 2.15), (2.2, 1.5, 0.9, 2.15)]
    for y, turn in ((-D / 2, 0), (D / 2, math.pi)):
        wall_with_openings(s, W, T((0, y, 0)) @ R(turn), *out, front)
        wall_with_openings(s, W - 0.4, T((0, y - 0.13 * (1 if y > 0 else -1), 0)) @ R(turn), *warm, front, H, 0.04)
        for x in (-2.9, 2.9):
            window(s, T((x, y, 0)), 1.3, 0.95, 2.15)
        # Door frame and the two doors, standing open.
        for x in (-DOOR / 2 - 0.05, DOOR / 2 + 0.05):
            s.box((x, y, LINTEL / 2), (0.13, 0.34, LINTEL), WOOD, "#a07a52", 0.02)
        s.box((0, y, LINTEL + 0.06), (DOOR + 0.24, 0.36, 0.14), WOOD, "#a07a52", 0.02)
        # They swing out, into the garden.
        o = 1 if y > 0 else -1
        for x in (-1, 1):
            leaf = Shape().box((0.42, 0, 1.18), (0.84, 0.07, 2.28), "#4e7a5c", "#6f9c78", 0.02).box((0.42, 0.0, 1.65), (0.5, 0.085, 0.8), "#f4e3b0", "#fff3cd", 0.01).ball((0.74, 0.06, 1.05), 0.035, HONEY, None, 1).ball((0.74, -0.06, 1.05), 0.035, HONEY, None, 1)
            s.join(leaf, T((x * DOOR / 2, y + o * 0.16, 0)) @ R((0.35 if x > 0 else math.pi - 0.35) * o))
        # Gable.
        s.prism([(-W / 2, 0), (W / 2, 0), (0, 2.7)], 0.22, T((0, y, H - 0.02)), *out)
        s.box((0, y + o * 0.12, H + 0.85), (0.9, 0.1, 0.9), "#f4c95a", "#ffe7a0", 0.02).box((0, y + o * 0.15, H + 0.85), (0.06, 0.1, 0.96), "#fffaf0", None, 0).box((0, y + o * 0.15, H + 0.85), (0.96, 0.1, 0.06), "#fffaf0", None, 0)
        s.box((0, y + o * 0.7, 0.02), (2.4, 1.1, 0.1), "#cbbf9f", "#ddd2b3", 0.03)
        for x in (-2.9, 2.9):
            s.box((x, y + o * 0.26, 0.82), (1.4, 0.26, 0.2), WOOD, None, 0.02)
            for i in range(20):
                s.of("foliage").ball((x - 0.62 + i * 0.065, y + o * (0.27 + 0.04 * (i % 2)), 0.94 + 0.02 * math.sin(i * 2.1)), 0.068, "#4f7f45", "#a3c878", 2, (1, 1, 0.8), 0.012).of(None)
                if i % 2:
                    blossom(s, Vector((x - 0.62 + i * 0.065, y + o * 0.33, 1.01 + 0.025 * math.sin(i))), Vector((0.2 * math.sin(i * 1.7), o * 0.75, 0.65)).normalized(), 0.06, (CLAY, "#fff3df", "#f0b9a2")[i // 2 % 3])
            for q in (-1, 1):
                for k in range(12):
                    s.of("plain").box((x + q * 0.92, y + o * 0.13, 1.0 + k * 0.1), (0.34, 0.05, 0.09), "#4e7a5c", "#6f9c78", 0, (0.25 * o, 0, 0))
                for dx in (-0.19, 0.19):
                    s.box((x + q * 0.92 + dx, y + o * 0.14, 1.55), (0.05, 0.07, 1.26), "#426b4f", "#5f8c69", 0.01)
                s.kind = None
        for x0, x1 in ((-W / 2, -DOOR / 2 - 0.15), (DOOR / 2 + 0.15, W / 2)):
            stones(s, x0, x1, y + o * 0.11, 0.52, o)
        for q in (-1, 1):
            s.box((q * W * 0.27, y + o * 0.55, H + 1.27), (5.7, 0.09, 0.2), "#e7d9b9", "#fffaf0", 0.02, (0, q * math.atan2(2.7, W / 2), 0))
    wall_with_openings(s, D, T((-W / 2, 0, 0)) @ R(math.pi / 2), *out, [])
    wall_with_openings(s, D - 0.4, T((-W / 2 + 0.13, 0, 0)) @ R(math.pi / 2), "#dfe6cc", "#edf1de", [], H, 0.04)
    wall_with_openings(s, D, T((W / 2, 0, 0)) @ R(math.pi / 2), *out, side)
    wall_with_openings(s, D - 0.4, T((W / 2 - 0.13, 0, 0)) @ R(math.pi / 2), *warm, side, H, 0.04)
    for y, w, _, _ in side:
        window(s, T((W / 2, y, 0)) @ R(math.pi / 2), w, 0.9, 2.15)
    # Roof with rows of tiles.
    a, L = math.atan2(2.7, W / 2), math.hypot(2.7, W / 2) + 0.55
    for x in (-1, 1):
        for i in range(13):
            t = (i + 0.5) / 13 * L
            s.box((x * (math.cos(a) * t), 0, H + 2.82 - math.sin(a) * t), (L / 13 + 0.09, D + 1.0, 0.09), "#b9654a" if i % 2 else "#c57355", "#d98d70" if i % 2 else "#e2a184", 0.02, (0, x * (a + 0.07), 0))
    for i in range(24):
        y = -(D + 1.0) / 2 + (i + 0.5) * (D + 1.0) / 24
        s.of("plain").tube((0, y - 0.25, H + 2.82), (0, y + 0.22, H + 2.87), 0.13, 0.15, "#a5644c", "#d98d70", 12).of(None)
    s.box((2.6, 1.6, H + 2.2), (0.75, 0.75, 1.9), "#a5644c", "#c08067", 0.03).box((2.6, 1.6, H + 3.2), (0.9, 0.9, 0.14), "#8a5442", None, 0.02)
    # Inside: boards underfoot, beams overhead, a rug.
    for i in range(18):
        s.box((-W / 2 + 0.25 + (i + 0.5) * (W - 0.5) / 18, 0, 0.03), ((W - 0.5) / 18 - 0.015, D - 0.3, 0.06), ("#b98f61", "#c49b6c", "#af8557")[i % 3], None, 0)
    s.box((0, 0, H + 0.02), (W - 0.2, D - 0.2, 0.06), "#f6ead0", None, 0)
    for i in range(6):
        s.box((0, -D / 2 + 1.0 + i * 1.6, H - 0.1), (W - 0.3, 0.16, 0.2), "#7a5a3a", "#94704a", 0.02)
    for r, c in ((1.55, "#d58b70"), (1.35, "#fff3dc"), (1.15, "#91ad80"), (0.7, "#fff3dc"), (0.5, HONEY)):
        s.tube((-1.6, 0, 0.06), (-1.6, 0, 0.078 + (1.6 - r) * 0.008), r, r, c, None, 40)
    return s

def book(s, x, z, w, h, c, lean=0.0, y=0.0):
    s.join(Shape().box((0, 0, h / 2), (w, 0.24, h), c, None, 0.008).box((0, -0.121, h * 0.75), (w * 1.0, 0.004, h * 0.08), PARCH, None, 0).box((0, -0.121, h * 0.86), (w, 0.004, h * 0.02), HONEY, None, 0).box((0, -0.121, h * 0.16), (w, 0.004, h * 0.03), HONEY, None, 0).box((0, -0.121, h * 0.45), (w * 0.4, 0.004, h * 0.26), PARCH, None, 0), Matrix.Translation((x, y, z)) @ Matrix.Rotation(lean, 4, "Y"))

def shelf():
    """The long shelf in the house: along x, its front to -y."""
    s = Shape()
    W, rows = 6.4, [0.14, 0.86, 1.5, 2.12]
    for i in range(26):
        s.box((-W / 2 + (i + 0.5) * W / 26, 0.17 + 0.003 * (i % 2), 1.37), (W / 26 - 0.008, 0.05, 2.7), ("#cdaa7c", "#d8b88c", "#c7a273")[i % 3], ("#e6cba0", "#efd7af", "#e0c396")[i % 3], 0)
    for x in (-W / 2, -W / 6, W / 6, W / 2):
        s.box((x, 0, 1.37), (0.09, 0.38, 2.74), WOOD, "#b08a60", 0.015)
    for z in rows + [2.74]:
        s.box((0, 0, z - 0.03), (W + 0.06, 0.4, 0.07), WOOD, "#b48e63", 0.015)
    reds = ["#c2694c", "#eac66b", "#6f9db0", "#7fa06d", "#d9a58f", "#5c7a58", "#b7a0bd", "#f0d9a6", "#4f7a86"]
    def books(x0, x1, z, k):
        x, i = x0, k
        while x < x1 - 0.06:
            w, h = 0.05 + 0.025 * ((i * 7) % 4), 0.32 + 0.045 * ((i * 5) % 5)
            book(s, x + w / 2, z, w, h, reds[(i * 4 + k) % len(reds)], 0.12 if (i % 9) == 8 else 0)
            x += w + (0.05 if (i % 9) == 8 else 0.006)
            i += 1
    def pot(x, z, k=1.0):
        s.of("plain").tube((x, 0, z), (x, 0, z + 0.17 * k), 0.075 * k, 0.1 * k, "#b9654a", "#d98d70", 20).tube((x, 0, z + 0.14 * k), (x, 0, z + 0.18 * k), 0.112 * k, 0.112 * k, "#c57355", "#d98d70", 20).tube((x, 0, z + 0.176 * k), (x, 0, z + 0.183 * k), 0.095 * k, 0.095 * k, "#4a3324", None, 20).of(None)
        for i in range(16):
            a, up = i * 2.4, 0.35 + 0.6 * ((i * 5) % 16) / 16
            d = Vector((math.cos(a) * (1.1 - up * 0.6), math.sin(a) * 0.7 * (1.1 - up * 0.6), up)).normalized()
            face = Vector((0.5 * math.sin(i * 1.7), -1, 0.5))
            face = (face - d * face.dot(d)).normalized()
            q = Matrix((d.cross(face), d, face)).transposed()
            s.card(Vector((x, 0, z + 0.17 * k)), q, 0.17 * k, (0.25 + 0.05 * (i % 3)) * k, 0, lin("#3f7040"), lin("#a3c878"), lambda v, _: (d * 0.5 + Vector((0, -0.6, 0.5))).normalized()[:])
    def jar(x, z, c, k=1.0):
        s.tube((x, 0, z), (x, 0, z + 0.24 * k), 0.09 * k, 0.09 * k, c, None, 16).tube((x, 0, z + 0.24 * k), (x, 0, z + 0.29 * k), 0.075 * k, 0.075 * k, WOOD, None, 16)
    def rings(x, z):
        s.tube((x, 0, z), (x, 0, z + 0.05), 0.14, 0.14, WOOD, None, 18)
        for i, c in enumerate((CLAY, HONEY, "#7fa06d", "#6f9db0")):
            s.ball((x, 0, z + 0.09 + i * 0.075), 0.135 - i * 0.022, c, None, 2, (1, 1, 0.34))
    def bear(x, z):
        c, d = "#a97c50", "#c79c6c"
        s.ball((x, 0, z + 0.14), 0.135, c, d, 2).ball((x, -0.02, z + 0.34), 0.105, c, d, 2).ball((x, -0.11, z + 0.32), 0.042, "#e7cfa3", None, 2).ball((x, -0.15, z + 0.335), 0.014, "#2a1d16", None, 1)
        for q in (-1, 1):
            s.ball((x + q * 0.08, 0, z + 0.43), 0.038, c, None, 2).ball((x + q * 0.038, -0.1, z + 0.365), 0.012, "#2a1d16", None, 1)
            s.ball((x + q * 0.13, -0.05, z + 0.2), 0.05, c, None, 2, (0.8, 1, 1.4)).ball((x + q * 0.08, -0.13, z + 0.045), 0.055, c, d, 2, (0.9, 1.3, 0.9))
    def globe(x, z):
        s.tube((x, 0, z), (x, 0, z + 0.04), 0.1, 0.08, WOOD, None, 14).tube((x, 0, z), (x, 0, z + 0.12), 0.02, 0.02, WOOD, None, 6).ball((x, 0, z + 0.27), 0.155, "#5f93a8", "#86b5c4", 3)
        for a, b, r in ((0.3, 0.4, 0.07), (-0.4, 0.1, 0.06), (0.1, -0.4, 0.065)):
            s.ball((x + 0.115 * math.sin(a), -0.115 * math.cos(a), z + 0.27 + 0.1 * b), r, "#8fb36f", None, 2, (1, 0.6, 1))
    def basket(x, z, w=0.5):
        s.of("wicker").box((x, 0, z + 0.125), (w, 0.3, 0.25), "#b48b55", "#d3ab72", 0.03)
        for q in (-0.15, 0.15):
            for e in (-1, 1):
                s.limb((x - w / 2 + 0.01, q, z + 0.25 + 0.008 * e), (x + w / 2 - 0.01, q, z + 0.25 + 0.008 * e), 0.013, 0.013, "#c59c63")
        s.of("plain").box((x, -0.153, z + 0.13), (0.13, 0.008, 0.075), "#fbf4df", None, 0.004).box((x, -0.158, z + 0.13), (0.08, 0.003, 0.012), SAGE, None, 0).of(None)
        for i in range(5):
            s.ball((x - w / 2 + 0.08 + i * w / 5, -0.02, z + 0.29), 0.07, reds[(i * 2) % 9], None, 2)
    def blocks(x, z):
        for dx, dz, c in ((-0.13, 0, CLAY), (0.03, 0, HONEY), (0.19, 0, "#6f9db0"), (-0.05, 0.15, "#7fa06d"), (0.11, 0.15, CLAY), (0.03, 0.3, HONEY)):
            s.box((x + dx, -0.02, z + dz + 0.072), (0.142, 0.142, 0.142), c, None, 0.015)
    A, B, C, Dz = [r + 0.005 for r in rows]
    third = W / 3
    basket(-2.75, A); basket(-2.0, A, 0.6); rings(-1.3, A); basket(-0.4, A, 0.62); bear(0.55, A); basket(1.5, A, 0.55); globe(2.2, A); jar(2.8, A, "#eac66b")
    books(-3.1, -2.2, B, 1); pot(-1.75, B); jar(-1.3, B, "#d98d70"); blocks(-0.6, B); books(0.0, 0.95, B, 5); bear(1.45, B); books(1.8, 2.55, B, 9); pot(2.9, B, 0.9)
    globe(-2.75, C); books(-2.4, -1.5, C, 12); rings(-1.24, C); pot(-0.7, C, 1.1); jar(-0.2, C, "#7fa06d"); jar(0.08, C, "#eac66b", 0.85); books(0.35, 0.98, C, 15); blocks(1.6, C); jar(2.2, C, "#6f9db0"); books(2.45, 3.1, C, 18)
    pot(-2.8, Dz, 1.1); basket(-2.0, Dz, 0.55); books(-1.6, -1.15, Dz, 21); bear(-0.75, Dz); books(-0.4, 0.5, Dz, 23); globe(0.8, Dz); pot(1.5, Dz, 1.15); books(1.9, 2.5, Dz, 26); jar(2.85, Dz, "#d9a58f")
    return s

def table():
    """The craft table by the window."""
    s = Shape()
    s.box((0, 0, 0.62), (1.7, 0.95, 0.07), "#b98f61", "#d0a878", 0.02)
    for x in (-0.72, 0.72):
        for y in (-0.36, 0.36):
            s.tube((x, y, 0.06), (x * 0.96, y * 0.96, 0.6), 0.04, 0.045, WOOD_D, WOOD, 8)
    for x, y, c, r in ((-0.35, 0.05, "#fffdf6", 0.2), (0.15, -0.1, "#dbe7cf", -0.15), (0.45, 0.14, "#f6dfb5", 0.4)):
        s.box((x, y, 0.662), (0.34, 0.25, 0.006), c, None, 0, (0, 0, r))
    for i, c in enumerate((CLAY, HONEY, "#6f9db0", "#7fa06d")):
        s.tube((0.62 + 0.03 * math.cos(i * 1.6), 0.28 + 0.03 * math.sin(i * 1.6), 0.7), (0.62 + 0.06 * math.cos(i * 1.6), 0.28 + 0.06 * math.sin(i * 1.6), 0.9), 0.011, 0.009, c, None, 6)
    s.tube((0.62, 0.28, 0.655), (0.62, 0.28, 0.79), 0.055, 0.06, "#e8b09a", None, 12)
    for x in (-0.5, 0.45):
        s.tube((x, -0.75, 0.06), (x, -0.75, 0.36), 0.17, 0.19, WOOD, "#b48e63", 16).tube((x, -0.75, 0.36), (x, -0.75, 0.41), 0.2, 0.19, SAGE, "#b9d0a8", 16)
    return s

# ---------- in the garden, and along the road ----------
def blanket():
    """A picnic blanket with things found on the walk. Lies on the ground, 4.4 by 3.2."""
    s = Shape()
    W, D = 4.4, 3.2
    n, m = 22, 16
    cols = {(0, 0): lin("#fbf4df"), (1, 0): lin("#e8efd9"), (0, 1): lin("#e8efd9"), (1, 1): lin("#d3dfc0")}
    for i in range(n):
        for j in range(m):
            base = len(s.v)
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                x, y = -W / 2 + W * (i + a) / n, -D / 2 + D * (j + b) / m
                s.v.append((x, y, 0.045 + 0.012 * math.sin(x * 3.1 + y * 1.7) + 0.01 * math.sin(y * 4.3)))
                s.c.append(cols[(i // 2 % 2, j // 2 % 2)])
                s.m.append(KINDS.index("linen"))
            s.f.append([base, base + 1, base + 2, base + 3])
            s.s.append(False)
    for i in range(44):
        for e in (-1, 1):
            s.box((-W / 2 + W * (i + 0.5) / 44, e * (D / 2 + 0.05), 0.04), (0.035, 0.11, 0.015), "#fbf4df", None, 0)
    k = Shape()
    k.of("wicker").box((0, 0, 0.19), (0.86, 0.6, 0.34), "#b48b55", "#d3ab72", 0.05).box((0, 0.14, 0.4), (0.92, 0.34, 0.055), "#c59c63", "#dcb681", 0.02, (0.25, 0, 0)).of("plain")
    for y in (-0.3, 0.3):
        for q in (-1, 1):
            k.limb((-0.42, y, 0.36 + 0.013 * q), (0.42, y, 0.36 + 0.013 * q), 0.018, 0.018, "#c59c63")
    # A cloth tucked in at the open side.
    k.of("linen").box((0.05, -0.16, 0.375), (0.62, 0.26, 0.05), "#f3d9cb", "#fbf0e4", 0.022, (0.1, 0, 0.04)).of(None)
    for i in range(9):
        a, b = math.pi * i / 9, math.pi * (i + 1) / 9
        k.tube((math.cos(a) * 0.44, 0, 0.36 + math.sin(a) * 0.32), (math.cos(b) * 0.44, 0, 0.36 + math.sin(b) * 0.32), 0.024, 0.024, "#94704a", None, 6)
    s.join(k, at(-1.72, 1.1, 0.05, 0.35))
    for x, y, r, c in ((1.55, 1.1, 0.13, CLAY), (1.78, 0.98, 0.12, "#c79a35"), (1.66, 1.28, 0.115, "#7fa06d")):
        s.ball((x, y, 0.05 + r * 0.9), r, c, None, 4, (1, 1, 0.93)).tube((x, y, 0.05 + r * 1.7), (x + 0.02, y, 0.1 + r * 1.9), 0.012, 0.01, WOOD_D, None, 5)
    # A magnifying glass, a snail, leaves and a pine cone.
    for i in range(48):
        a, b = i * math.tau / 48, (i + 1.4) * math.tau / 48
        s.tube((1.55 + math.cos(a) * 0.17, -1.05 + math.sin(a) * 0.17, 0.08), (1.55 + math.cos(b) * 0.17, -1.05 + math.sin(b) * 0.17, 0.08), 0.02, 0.02, HONEY, None, 14)
    s.tube((1.67, -1.17, 0.08), (1.92, -1.42, 0.08), 0.028, 0.034, WOOD_D, WOOD, 8)
    for i, (x, y) in enumerate(((-1.95, -1.1), (-1.6, -1.28), (-1.75, -0.85))):
        q = Matrix.Rotation(i * 1.9 + 0.4, 3, "Z") @ euler((0.06, 0.05, 0)).to_3x3()
        s.card(Vector((x, y, 0.075 + i * 0.004)), q, 0.34, 0.44, 0, lin(("#a9532f", "#b58426", "#6b9a55")[i]), lin(("#e08a63", "#f0cb68", "#b2d488")[i]), lambda v, _: (0, 0, 1))
    return s

def billboard():
    """Two posts and a big board at the side of the road, its face to -y, 6 wide and 3.6 high."""
    s = Shape()
    W, H, Z = 6.0, 3.6, 4.3
    for x in (-2.1, 2.1):
        s.tube((x, 0.22, -0.4), (x, 0.22, Z + 1.4), 0.15, 0.12, WOOD_D, WOOD, 12)
        s.tube((x, 1.6, -0.3), (x, 0.3, Z - 0.6), 0.09, 0.08, WOOD_D, WOOD, 8)
    s.box((0, 0.08, Z), (W + 0.1, 0.12, H + 0.1), "#94704a", "#b48e63", 0.02)
    for i in range(6):
        s.box((0, 0.0, Z - H / 2 + (i + 0.5) * H / 6), (W, 0.06, H / 6 - 0.02), "#f1d6c8", "#f7e0d4", 0.01)
    for x in (-1, 1):
        s.box((x * (W / 2 + 0.06), -0.02, Z), (0.2, 0.2, H + 0.42), WOOD, "#a07a52", 0.03)
    for z in (-1, 1):
        s.box((0, -0.02, Z + z * (H / 2 + 0.06)), (W + 0.5, 0.2, 0.2), WOOD, "#a07a52", 0.03)
    s.box((0, -0.45, Z - H / 2 - 0.2), (W, 0.8, 0.07), "#7a5a3a", None, 0.01)
    for x in (-2, 0, 2):
        s.tube((x, 0, Z + H / 2 + 0.1), (x, -0.75, Z + H / 2 + 0.42), 0.025, 0.02, "#4a4a44", None, 6).tube((x, -0.75, Z + H / 2 + 0.44), (x, -0.83, Z + H / 2 + 0.3), 0.07, 0.17, "#4e7a5c", None, 14).ball((x, -0.82, Z + H / 2 + 0.31), 0.09, "#ffe7a0", None, 2)
    for i in range(9):
        a = i * 0.7
        s.join(tuft(), at(-2.6 + i * 0.65, -0.3 + 0.3 * math.sin(a), 0, a, 1.5))
    return s

def notices():
    """The village notice board: two wide panels under one roof, their faces to -y."""
    s = Shape()
    for x in (-2.75, 0, 2.75):
        s.box((x, 0, 1.35), (0.17, 0.17, 3.0), WOOD_D, WOOD, 0.03)
    for x in (-1.375, 1.375):
        s.box((x, 0, 1.72), (2.55, 0.1, 1.85), "#b48e63", "#caa677", 0.02)
        s.box((x, -0.055, 1.72), (2.36, 0.03, 1.66), "#f3e6d8" if x < 0 else "#e4eadb", None, 0.01)
        for dx in (-1.08, 1.08):
            for dz in (-0.72, 0.72):
                s.ball((x + dx, -0.09, 1.72 + dz), 0.034, CLAY if x < 0 else HONEY, None, 2)
    for y in (-1, 1):
        for i in range(4):
            t = (i + 0.5) / 4
            s.box((0, y * t * 0.75, 3.18 - t * 0.42), (6.3, 0.23, 0.06), "#b9654a" if i % 2 else "#c57355", "#e2a184", 0.015, (-y * 0.52, 0, 0))
    s.box((0, 0, 3.2), (6.35, 0.14, 0.1), "#a5644c", None, 0.02)
    for i in range(16):
        s.join(tuft(), at(-2.9 + i * 0.39, 0.1 * math.sin(i * 2.1), -0.02, i, 1.4))
    return s

def village_gate():
    """Two stone pillars and a wooden arch over the road, 5 wide."""
    s = Shape()
    for x in (-2.5, 2.5):
        for i in range(8):
            for q in range(2):
                s.box((x + (q - 0.5) * 0.36 + 0.09 * (i % 2 - 0.5), 0, 0.14 + i * 0.28), (0.38, 0.66, 0.26), ("#a9a897", "#bdbba8", "#9b9c8c")[(i + q) % 3], ("#c9c7b4", "#d8d5c2", "#bcbca9")[(i + q) % 3], 0.045)
        s.box((x, 0, 2.36), (0.96, 0.9, 0.14), "#cfcbb6", None, 0.03).ball((x, 0, 2.62), 0.2, "#ffdf8a", "#fff3c4", 2)
    arch = [(-2.5 + 5 * i / 20, 2.7 + 1.15 * math.sin(math.pi * i / 20)) for i in range(21)]
    for off in (0, 0.34):
        for a, b in zip(arch, arch[1:]):
            s.tube((a[0], 0, a[1] + off), (b[0], 0, b[1] + off), 0.07, 0.07, WOOD, "#a07a52", 8)
    for i, (x, z) in enumerate(arch[1:-1]):
        s.tube((x, 0, z), (x, 0, z + 0.34), 0.035, 0.035, WOOD_D, None, 6)
        s.leaves((x, 0, z + 0.36), 0.3, 24, 0.2, "#41703a", "#b9da88")
        if i % 2:
            s.ball((x, -0.27, z + 0.35), 0.085, (CLAY, "#fff8e6", HONEY)[i % 3], None, 2)
    return s

def lantern():
    s = Shape()
    s.tube((0, 0, -0.2), (0, 0, 0.35), 0.17, 0.12, "#2f4438", "#4c6654", 12).tube((0, 0, 0.3), (0, 0, 2.5), 0.06, 0.05, "#2f4438", "#4c6654", 10)
    s.tube((0, 0, 2.45), (0.55, 0, 2.62), 0.035, 0.03, "#3b5445", None, 8).tube((0.55, 0, 2.62), (0.55, 0, 2.46), 0.018, 0.018, "#3b5445", None, 6)
    s.tube((0.55, 0, 2.38), (0.55, 0, 2.5), 0.2, 0.05, "#2f4438", "#4c6654", 8).tube((0.55, 0, 1.94), (0.55, 0, 1.99), 0.17, 0.17, "#2f4438", None, 8)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        s.tube((0.55 + math.cos(a) * 0.155, math.sin(a) * 0.155, 1.97), (0.55 + math.cos(a) * 0.17, math.sin(a) * 0.17, 2.4), 0.014, 0.014, "#2f4438", None, 5)
    return s

def glow():
    """What shines at night: kept apart so the page can light it."""
    return Shape().tube((0.55, 0, 1.99), (0.55, 0, 2.38), 0.13, 0.145, "#ffd97a", "#fff1bd", 10)
