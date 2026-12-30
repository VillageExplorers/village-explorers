"""
The lie of the land, the road through it, and where everything stands.

The walk runs along +y: over the rise to the signpost (y 1), through the
explorers' house (y 26 to 36), past the blanket in the back garden (45), the
campfire (73), the writer (78), the billboard (108), and in at the village
gate (122) to the notice board (132) and the lantern at home (150).
"""
from kit import *

HILLS = [  # centre x, y, spread x, y, height
    (-36, 50, 25, 19, 9.5), (32, 48, 22, 18, 10.5), (-46, 12, 19, 17, 6), (47, 10, 19, 17, 6.4), (-25, -32, 12, 22, 3.6), (27, -28, 13, 20, 3.4),
    (-84, 60, 30, 34, 21), (86, 66, 32, 34, 23), (-80, -10, 30, 34, 13), (82, -14, 30, 34, 13),
    (-39, 92, 19, 17, 8.5), (43, 88, 20, 19, 10), (-44, 130, 20, 20, 10), (45, 128, 21, 20, 9), (-92, 118, 34, 36, 25), (94, 124, 36, 36, 27),
    (-30, 178, 26, 18, 11), (32, 182, 28, 19, 13), (0, 214, 44, 20, 17), (-70, 196, 36, 30, 27), (76, 200, 38, 30, 29), (-20, 262, 70, 28, 34), (60, 270, 60, 26, 38), (-95, 262, 50, 30, 40),
]
PADS = [  # level ground: centre x, y, radius, softness
    (0, 31, 7.6, 6), (-4.7, 45, 2.8, 4), (11, 73, 3.4, 4), (-7.5, 78.5, 1.6, 3), (7.5, 108, 3.2, 5), (-6.5, 132, 3.4, 5), (-13, 146, 6, 7), (13, 146, 6, 7), (0, 150, 6, 8),
]
def raw(x, y):
    z = 2.5 * math.exp(-((y + 17) / 8.5) ** 2) * (0.86 + 0.14 * math.cos(x / 9))
    z -= 0.7 * math.exp(-((y - 15) / 8) ** 2)
    if y > 38:
        z += (0.75 * math.sin((y - 38) / 9.5) + 0.35 * math.sin((y - 38) / 5.3)) * min(1, (y - 38) / 10) * max(0.25, 1 - max(0, y - 112) / 14)
    for cx, cy, rx, ry, h in HILLS:
        z += h * math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    far = min(1, max(0, abs(x) - 12) / 30)
    return z + 0.14 * math.sin(x * 0.23 + y * 0.11) + 0.09 * math.sin(y * 0.31 - x * 0.17) + far * (0.9 * math.sin(x * 0.11 + 1.4 * math.sin(y * 0.07)) + 0.6 * math.sin(y * 0.16 + x * 0.05))
LEVEL = [raw(x, y) for x, y, _, _ in PADS]
def land(x, y):
    z = raw(x, y)
    for (cx, cy, r, soft), level in zip(PADS, LEVEL):
        d = math.hypot(x - cx, y - cy)
        if d < r + soft:
            t = min(1, max(0, (r + soft - d) / soft))
            z += (level - z) * t * t * (3 - 2 * t)
    return z

def spline(pts, step=0.5):
    out = []
    P = [np.array(p, float) for p in pts]
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        n = max(2, int(np.linalg.norm(p2 - p1) / step))
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.array(out + [P[-1]])

ROAD = spline([(0, -72), (0.6, -58), (2, -47), (-1.8, -35), (1.6, -24), (-0.9, -14), (0.3, -6), (-0.2, 1), (-1.9, 9), (0.8, 17), (0, 23), (0, 31), (0, 38), (1.4, 46), (-1.7, 55), (1.3, 64), (0.4, 73), (-1.4, 82), (1.5, 91), (-1.2, 101), (0.9, 112), (0, 122), (-0.8, 131), (0.5, 141), (-0.3, 152), (3, 163), (-5, 176), (6, 190), (-3, 204), (5, 218), (0, 236)])
SIDES = [spline(p) for p in (
    [(-0.2, 0.4), (-5, 3.4), (-12, 6.4), (-20, 14), (-25, 26), (-30, 38), (-34, 47)],
    [(-0.2, -0.6), (6, 2.2), (13, 4.6), (21, 12), (24, 25), (27, 37), (30, 45)],
    [(0.9, 68.5), (4, 71), (8.6, 72.6)],
    [(-1.3, 81), (-9, 86), (-18, 87), (-28, 92), (-38, 96)],
    [(1.2, 92), (8, 95), (18, 94), (30, 90), (42, 88)],
    [(-0.6, 133), (-9, 138), (-20, 137), (-32, 133), (-43, 131)],
    [(0.4, 140), (10, 139), (22, 134), (34, 131), (45, 128)],
)]
ALL = np.vstack([ROAD, *SIDES])
def off_road(x, y):
    return float(np.min(np.hypot(ALL[:, 0] - x, ALL[:, 1] - y)))

def grid():
    """The ground as heights on a grid: closer together near the walk, wider apart towards the hills."""
    u = np.linspace(-1, 1, 141)
    xs = 30 * u + 130 * np.sign(u) * np.abs(u) ** 3
    w = np.linspace(0, 1, 275)
    ys = -82 + 262 * w + 125 * w ** 6
    return xs, ys, np.array([[land(x, y) for x in xs] for y in ys])

# Kept open, so the camera sees what it goes to.
OPEN = [(2.6, 1.5, 6), (0, 31, 9.5), (0, 20, 5), (-3.6, 44.5, 6), (0, 40, 5), (6, 71, 7.5), (11, 74, 5.5), (-4.5, 77, 6), (5, 103, 8), (7.5, 107, 5), (-3.5, 129, 7), (0, 122, 4.5), (0, 148, 9), (30, 47, 8), (-34, 47, 9)]

def scatter():
    P = {}
    def put(k, x, y, s=1.0, r=None, sink=0.0):
        P.setdefault(k, []).append([round(v, 3) for v in (x, y, land(x, y) - sink, random.uniform(0, math.tau) if r is None else r, s)])
    spots = []
    def tree(k, x, y, s):
        spots.append((x, y))
        near = k != "sheep" and off_road(x, y) < 15 and abs(x) < 17 and y < 168
        put(k + ("_near" if near else ""), x, y, s)
    for k, x, y, s in [("pine", -7.4, -47, 1.25), ("oak", 7.6, -45, 1.1), ("roundtree", -6, -38, 1.15), ("pine", 8.4, -37, 1.3), ("pine", 10.6, -35, 1), ("oak", -7.6, -29, 1.15), ("roundtree", 6.6, -28, 1.1),
                       ("pine", -10, -23, 1.3), ("pine", -8.2, -20.5, 1), ("roundtree", 10.5, -19, 1.1), ("oak", -10.5, -6, 1.2), ("roundtree", -13.5, -4, 1), ("oak", 14.5, -3, 1.15), ("pine", 17.5, -1, 1.2),
                       # Beside the house, round the fire, and behind the writer and the boards.
                       ("oak", -8.4, 24, 1.3), ("roundtree", 8.2, 25, 1.25), ("oak", 8.8, 38, 1.25), ("roundtree", -8.6, 39.5, 1.2), ("roundtree", -9.5, 48, 1.1), ("oak", 7.4, 49, 1.15),
                       ("oak", 16.5, 77, 1.35), ("pine", 14.6, 79, 1.4), ("pine", 17.5, 71, 1.35), ("roundtree", 15.8, 67.5, 1.15), ("oak", -11, 80.5, 1.3), ("roundtree", -11.8, 76.5, 1.1), ("pine", -9.4, 83.4, 1.25),
                       ("pine", 13.5, 111, 1.4), ("roundtree", 3.2, 113.5, 1.1), ("oak", -8, 104, 1.2), ("oak", -12, 135, 1.25), ("roundtree", -3.4, 137, 1.0), ("oak", 7, 126, 1.2), ("roundtree", 6.5, 155.5, 1.1), ("oak", -7.5, 156.5, 1.25)]:
        tree(k, x, y, s)
    for step, (lo, hi, y0, y1, want, wood) in enumerate(((5, 17, -58, 168, 62, 0.0), (15, 78, -45, 205, 235, 0.36))):
        got = tries = 0
        while got < want and tries < 9000:
            tries += 1
            x, y = random.choice((-1, 1)) * random.uniform(lo, hi), random.uniform(y0, y1)
            if off_road(x, y) < 3.8 or any(math.hypot(x - a, y - b) < (3.4 if step == 0 else 2.7) for a, b in spots) or any(math.hypot(x - a, y - b) < r for a, b, r in OPEN):
                continue
            # Small woods, with open hillside between them.
            if step and math.sin(x * 0.13 + 1.7) * math.sin(y * 0.12 + 0.6) < wood and random.random() > 0.05:
                continue
            tree("oak" if math.sin(x * 0.2 + y * 0.07) > 0.45 else random.choice(("roundtree", "pine", "pine")), x, y, random.uniform(0.85, 1.4))
            got += 1
    for y in np.arange(-54, 160, 3.1):
        for side in (-1, 1):
            if random.random() < 0.5:
                x = side * random.uniform(2.9, 8)
                if off_road(x, y) > 1.9 and not any(math.hypot(x - a, y - b) < r * 0.62 for a, b, r in OPEN[1:]):
                    put(random.choice(("bush", "bush", "rock", "mushroom")), x, float(y), random.uniform(0.75, 1.25))
    for _ in range(105):
        y = random.uniform(-54, 156)
        x = random.choice((-1, 1)) * (2.1 + abs(random.gauss(0, 3)))
        if off_road(x, y) < 1.9 or (abs(x) < 5.4 and 25 < y < 37.5) or math.hypot(x + 4.7, y - 45) < 3 or math.hypot(x - 11, y - 73) < 3.4:
            continue
        for _ in range(random.randint(3, 7)):
            put(random.choice(("flower_clay", "flower_honey", "flower_cream")), x + random.gauss(0, 0.4), y + random.gauss(0, 0.4), random.uniform(1, 1.7))
    for i in range(5):
        put("fence", 3.9 + 0.25 * math.sin(i), -41 + i * 2.5, 1, math.pi / 2 + 0.06 * math.sin(i * 2))
    for i in range(4):
        put("fence", -6.4 - i * 2.4, 1.2 + i * 0.9, 1, 0.36)
    for i in range(6):
        put("fence", 4.6 + 0.3 * math.sin(i), 50.5 + i * 2.5, 1, math.pi / 2)
    for i in range(6):
        put("fence", -4.9 - 0.3 * math.sin(i), 88.5 + i * 2.5, 1, math.pi / 2)
    for x, y in ((-26, 62), (-29, 65), (-24, 67), (27, 104), (30, 101), (24, 107), (-27, 116), (21, 58), (24, 61), (-22, 110), (33, 106)):
        put("sheep", x, y, random.uniform(0.9, 1.2))
    L, Rr = -math.pi / 2, math.pi / 2
    for k, x, y, r, s in [("cottage", -31.5, 43, 0.35, 1.25), ("cottage_brown", -37.5, 46, 0.1, 1.15), ("cottage", -28, 50, -0.2, 1.1), ("cottage", -42, 52, 0.3, 1.2),
                          ("cottage", 9.5, 135, L + 0.2, 1.35), ("cottage_brown", 10.5, 143.5, L, 1.4), ("cottage", 9.8, 151.5, L - 0.15, 1.35), ("cottage_brown", -13.5, 129, Rr - 0.2, 1.3), ("cottage", -10.5, 142.5, Rr, 1.4), ("cottage", -9.6, 151, Rr + 0.2, 1.35),
                          ("cottage", 16, 131, L, 1.2), ("cottage_brown", 18, 149, L, 1.3), ("cottage", -18, 147, Rr, 1.3), ("cottage_brown", 4.5, 161, L * 0.35, 1.3), ("cottage", -6.5, 164, 0.25, 1.35), ("cottage", 17, 160, 0, 1.2), ("cottage_brown", -17, 162, 0.2, 1.2)]:
        put(k, x, y, s, r, 0.1)
    one = {
        "tent": (-14.5, 8.6, 0.55, 1.15), "picnic": (13.6, 7.8, -0.25, 1.1), "windmill": (30, 48, -0.35, 1.7), "swingtree": (-9.4, 55, 0.5, 1.4), "gate": (-22.4, 20.5, 0.5, 1.1), "garden": (4.6, 42.4, 0.35, 1.1),
        "sign": (2.6, 0.9, 0, 1), "house": (0, 31, 0, 1), "shelf": (-4.1, 31, Rr, 1), "table": (2.9, 32.6, Rr, 1), "blanket": (-4.7, 45, 0, 1), "campfire": (11, 73, 0, 1), "campers": (11, 73, 0, 1), "writer": (-7.5, 78.5, -1.95, 1),
        "billboard": (7.5, 108, -0.42, 1), "village_gate": (0, 122, 0, 1), "notices": (-6.5, 132, 0.5, 1), "lantern": (1.9, 150, 0.4, 1.15), "glow": (1.9, 150, 0.4, 1.15),
    }
    return P, {k: [x, y, round(land(x, y), 3), r, s] for k, (x, y, r, s) in one.items()}
