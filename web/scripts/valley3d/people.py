"""
The two explorers, and the people they meet. Feet on z = 0, facing +y.

Each piece (a head, a jumper, a trouser leg) is roughed out from simple forms,
grown together into one skin and then sculpted: folds, ribbing, strands.
"""
from kit import *

SKIN = "#9a6747"
KID_SKIN = "#edbf9d"  # the child who walks with the grown-up
V = Vector

# ---------- pieces ----------
def folds(p, k=1.0):
    """Creases in cloth: shallow, slanted, never quite regular."""
    a = math.sin(p.z * 34 / k + 7 * p.x + 2.4 * math.sin(p.y * 11 + p.z * 5))
    b = math.sin(p.z * 19 / k - 9 * p.x + 1.7 * math.sin(p.x * 13))
    return (0.0034 * a * abs(a) + 0.0024 * b) * k

# What moves on its own (folk.ts): which model it belongs to, what it hangs from, where it turns, which way it faces.
JOINTS = []

def joint(of, name, at, up=None, turn=0.0, back=0.0, axis=None, size=Matrix()):
    m = Matrix.Rotation(turn, 4, "Z") @ Matrix.Translation((0, -back, 0)) @ size
    d = {"of": of, "name": name, "up": up, "at": [round(v, 4) for v in m @ V(at)], "turn": turn}
    if axis:
        d["axis"] = [round(v, 4) for v in (m.to_3x3() @ V(axis)).normalized()]
    JOINTS.append(d)

def lids(skin):
    """Closed eyes for head(), there only for a blink."""
    s = Shape()
    for x in (-0.049, 0.049):
        s.of("skin").ball((x, 0.1, 0.018), 0.0264, skin, None, 3, (1, 0.88, 1.0))
        for i in range(6):
            a, b = -1 + i / 3, -1 + (i + 1) / 3
            q = lambda t: (x + t * 0.021, 0.1 + 0.0236 * math.sqrt(max(0, 1 - (t * 0.8) ** 2 - 0.09)), 0.011 - 0.004 * (1 - t * t))
            s.of("plain").tube(q(a), q(b), 0.0024, 0.0024, "#2e2018", None, 6)
    return s

def head(skin, r=0.135, glasses=False, brow="#2e2018", smile=1.0):
    """A head at the origin (its middle), facing +y."""
    k = r / 0.135
    h = Shape().of("skin")
    h.ball((0, -0.012, 0.022), 0.134, skin, None, 3, (0.95, 1.04, 1.02))
    h.ball((0, 0.03, -0.055), 0.098, skin, None, 3, (0.95, 0.92, 0.92))
    h.ball((0, 0.075, -0.1), 0.036, skin, None, 2, (1.15, 0.9, 0.8))
    for x in (-1, 1):
        h.ball((x * 0.055, 0.082, -0.034), 0.042, skin, None, 2, (1, 0.8, 0.85))
        h.ball((x * 0.128, -0.006, -0.006), 0.031, skin, None, 2, (0.5, 0.95, 1.25)).ball((x * 0.12, 0.002, -0.034), 0.017, skin, None, 2)
        h.ball((x * 0.045, 0.108, 0.05), 0.026, skin, None, 2, (1.5, 0.6, 0.6))
    h.limb((0, 0.115, 0.03), (0, 0.137, -0.008), 0.0125, 0.02, skin).ball((0.014, 0.128, -0.014), 0.0125, skin, None, 2).ball((-0.014, 0.128, -0.014), 0.0125, skin, None, 2)
    s = h.fused(0.0065, 4, 2600, lambda p, n: -0.011 * sum(math.exp(-((abs(p.x) - 0.049) ** 2 + (p.z - 0.018) ** 2) / 0.00042) for _ in (0,)) if p.y > 0.06 else 0)
    rosy = mix(lin(skin), lin("#d0664c"), 0.6)
    for i, p in enumerate(s.v):
        k_ = math.exp(-((abs(p[0]) - 0.07) ** 2 + (p[2] + 0.03) ** 2) / 0.0006) if p[1] > 0.04 else 0
        s.c[i] = mix(s.c[i], rosy, 0.75 * k_)
    s.kind = "plain"
    for x in (-0.049, 0.049):
        s.ball((x, 0.1, 0.018), 0.0235, "#fbf6ec", None, 3, (1, 0.62, 1.02))
        s.ball((x * 0.97, 0.1115, 0.0175), 0.0145, "#4a2f1d", None, 3, (1, 0.42, 1.08)).ball((x * 0.97, 0.1168, 0.0175), 0.0082, "#120c09", None, 2, (1, 0.35, 1.08))
        s.ball((x * 0.97 + 0.005, 0.1192, 0.0235), 0.0034, "#ffffff", None, 2)
        # Upper lid and brow.
        for i in range(5):
            a, b = math.pi * (0.12 + 0.76 * i / 5), math.pi * (0.12 + 0.76 * (i + 1) / 5)
            q = lambda t: (x + math.cos(t) * 0.0235, 0.1105 - abs(math.cos(t)) * 0.011, 0.018 + math.sin(t) * 0.0225)
            s.tube(q(a), q(b), 0.0042, 0.0042, brow, None, 6)
        e = 1 if x > 0 else -1
        s.limb((x - e * 0.02, 0.122, 0.064), (x + e * 0.004, 0.1225, 0.0715), 0.0052, 0.0062, brow).limb((x + e * 0.004, 0.1225, 0.0715), (x + e * 0.028, 0.106, 0.063), 0.0062, 0.0035, brow)
    lip = Shape().of("plain")
    for i in range(12):
        q = lambda t: (t * 0.034, 0.1235 - 0.016 * t * t, -0.061 + 0.0135 * smile * t * t)
        a, b = -1 + i / 6, -1 + (i + 1) / 6
        lip.limb(q(a), q(b), 0.0058 * (1.1 - abs(a) * 0.62), 0.0058 * (1.1 - abs(b) * 0.62), "#8a3f2e")
    lip = lip.fused(0.0019, 4, 500, lambda p, n: -0.0022 * math.exp(-((p.z + 0.061 - 0.0135 * smile * (p.x / 0.034) ** 2) / 0.0014) ** 2) if n.y > 0.3 else 0)
    lip.c = [mix(lin(skin), lin("#a8483c"), 0.55)] * len(lip.v)
    s.join(lip)
    if glasses:
        for x in (-0.049, 0.049):
            for i in range(20):
                a, b = i * math.tau / 20, (i + 1) * math.tau / 20
                s.tube((x + math.cos(a) * 0.036, 0.13, 0.016 + math.sin(a) * 0.034), (x + math.cos(b) * 0.036, 0.13, 0.016 + math.sin(b) * 0.034), 0.0036, 0.0036, "#4a331f", None, 5)
            s.tube((x * 1.74, 0.128, 0.02), (x * 2.55, 0.0, 0.015), 0.003, 0.003, "#4a331f", None, 5)
        s.tube((-0.014, 0.132, 0.02), (0.014, 0.132, 0.02), 0.0032, 0.0032, "#4a331f", None, 5)
    return Shape().join(s, Matrix.Scale(k, 4))

def hair(style, dark, light, r=0.135):
    """Hair for head(), in the head's own space."""
    k = r / 0.135
    h = Shape().of("hair")
    strand = lambda p, n: 0.0034 * math.sin(math.atan2(p.x, p.y + 0.06) * 46 + 3 * math.sin(p.z * 24)) + 0.0022 * math.sin(math.atan2(p.x, p.y) * 23 + p.z * 30)
    if style == "scarf":
        h.of("cloth")
        h.ball((0, -0.022, 0.026), 0.158, dark, light, 3, (0.98, 1, 1.04)).ball((0, -0.03, -0.075), 0.128, dark, light, 3, (1, 0.98, 1.1)).ball((0, 0.02, -0.15), 0.115, dark, light, 3, (1.25, 1, 0.55))
        s = h.fused(0.009, 3, 2600, lambda p, n: 0.005 * math.sin(p.z * 44 + 14 * abs(p.x) + 9 * p.y) - (0.05 if p.y > 0.062 and (p.x / 0.104) ** 2 + ((p.z + 0.012) / 0.118) ** 2 < 1 else 0))
        return Shape().join(s, Matrix.Scale(k, 4))
    # A cap of hair that leaves the face open.
    h.ball((0, -0.036, 0.046), 0.147, dark, light, 3, (1.02, 0.98, 0.98))
    if style in ("short", "curls"):
        h.ball((0, -0.075, -0.01), 0.105, dark, light, 3, (1.12, 0.75, 1))
        for x in (-1, 1):
            h.ball((x * 0.115, -0.01, 0.035), 0.036, dark, light, 2, (0.6, 1.1, 1.4))
    if style in ("bun", "tails", "long"):
        for x in (-1, 1):
            h.ball((x * 0.062, 0.052, 0.112), 0.062, dark, light, 2, (1.2, 1, 0.55))
        h.ball((0, -0.085, -0.03), 0.1, dark, light, 3, (1.1, 0.66, 1.1))
    if style == "bun":
        h.ball((0, -0.075, 0.186), 0.068, dark, light, 3, (1.05, 1, 0.86))
    if style == "long":
        h.ball((0, -0.095, -0.13), 0.12, dark, light, 3, (1.05, 0.55, 1.35))
    if style == "tails":
        for x in (-1, 1):
            h.limb((x * 0.13, -0.05, 0.03), (x * 0.185, -0.06, -0.05), 0.034, 0.052, dark, light).ball((x * 0.2, -0.055, -0.1), 0.045, dark, light, 2, (0.9, 0.9, 1.3))
    if style == "curls":
        n = 74
        for i in range(n):
            z = 1 - 1.5 * (i + 0.5) / n
            a, q = i * 2.399963, math.sqrt(1 - z * z)
            p = V((math.cos(a) * q * 0.15, math.sin(a) * q * 0.145 - 0.036, 0.046 + z * 0.15))
            if p.y > 0.055 and p.z < 0.1:
                continue
            h.ball(p, 0.031 + 0.007 * math.sin(i * 1.7), dark, light, 2)
        s = h.fused(0.0085, 1, 5200, lambda p, n: 0.0028 * math.sin(p.x * 150 + 5 * math.sin(p.z * 80)) * math.sin(p.z * 140 + p.y * 90))
    else:
        s = h.fused(0.0075, 3, 3600, strand)
    if style == "bun":
        for i in range(16):
            a, b = i * math.tau / 16, (i + 1) * math.tau / 16
            s.tube((math.cos(a) * 0.052, -0.072 + math.sin(a) * 0.05, 0.14), (math.cos(b) * 0.052, -0.072 + math.sin(b) * 0.05, 0.14), 0.009, 0.009, CLAY, None, 6)
    if style == "tails":
        for x in (-1, 1):
            s.ball((x * 0.137, -0.05, 0.022), 0.024, "#d9604a", None, 2, (1, 1, 0.8))
    return Shape().join(s, Matrix.Scale(k, 4))

def hand(wrist, along, palm, skin, size=1.0, curl=0.35, side=1):
    """A resting hand reaching `along` from the wrist, its palm facing `palm`. `curl` 0 is flat, 1 a fist. `side` is 1 for a right hand, -1 for a left."""
    y, z = V(along).normalized(), V(palm)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z) * -side
    P = lambda a, b, c: V(wrist) + (x * a + y * b + z * c) * size
    parts = [([P(0, -0.012, 0), P(-0.004, 0.03, 0), P(-0.014, 0.062, 0)], [0.0245 * size, 0.027 * size, 0.021 * size]), ([P(0.004, 0.02, 0), P(0.018, 0.06, 0)], [0.026 * size, 0.0195 * size])]
    nails = []
    for i, long in enumerate((0.95, 1.06, 1.0, 0.82)):
        r, q = 0.0128 * size * (1 - 0.05 * i), (i - 1.5) * 0.0235
        at_, turn, pts = P(q * 0.9, 0.064 - 0.003 * abs(i - 1.2), 0.0), 0.0, []
        pts.append(at_)
        for bend, l in ((0.7, 0.037), (1.35, 0.027), (1.0, 0.021)):
            turn += bend * curl * (1 + 0.08 * i)
            at_ = at_ + (y * math.cos(turn) + z * math.sin(turn)) * l * long * size + x * (0.0012 * (i - 1.5)) * size
            pts.append(at_)
        parts.append((pts, [r, r * 0.95, r * 0.87, r * 0.72]))
        nails.append((pts[-1], pts[-1] - pts[-2], y * math.sin(turn) - z * math.cos(turn), r * 0.7))
    thumb = [P(-0.012, 0.012, 0.008), P(-0.04, 0.042, 0.018), P(-0.046, 0.07, 0.028 + 0.012 * curl), P(-0.04 + 0.014 * curl, 0.094, 0.036 + 0.02 * curl)]
    parts.append((thumb, [0.0185 * size, 0.0148 * size, 0.0128 * size, 0.0098 * size]))
    nails.append((thumb[-1], thumb[-1] - thumb[-2], -x - z * 0.4, 0.0098 * size))
    return fingers(parts, skin, max(0.0016, 0.0025 * size), 3600, nails)

def nail(s, tip, out, up, r):
    """A fingernail on top of a fingertip that points `out`."""
    out = V(out).normalized()
    up = (V(up) - out * V(up).dot(out)).normalized()
    m = Matrix((out.cross(up), out, up)).transposed()
    s.join(Shape().of("plain").ball((0, 0, 0), r * 0.72, "#c98d76", "#d9a48f", 3, (0.95, 1.2, 0.3)), Matrix.Translation(V(tip) + up * r * 0.84) @ m.to_4x4())

def fingers(parts, skin, voxel=0.0024, faces=6500, nails=()):
    """A hand from its bones: each part is points and the thickness at each. Creased a little at the joints."""
    s, joints = Shape().of("skin"), []
    for pts, rs in parts:
        for a, b, ra, rb in zip(pts, pts[1:], rs, rs[1:]):
            s.limb(a, b, ra, rb, skin)
        joints += [(V(p), r) for p, r in zip(pts[1:-1], rs[1:-1])]
    def crease(p, n):
        d, r = min(((p - q).length, r) for q, r in joints)
        return 0.0007 * math.sin(d * 1500) * math.exp(-(d / (r * 1.05)) ** 4)
    s = s.fused(voxel, 3, faces, crease)
    # Fingertips and knuckles are a little rosier.
    rosy = mix(lin(skin), lin("#c2684c"), 0.35)
    for pts, _ in parts:
        if len(pts) > 2:
            for i, p in enumerate(s.v):
                s.c[i] = mix(s.c[i], rosy, 0.5 * math.exp(-((V(p) - V(pts[-1])).length / 0.014) ** 2))
    for tip, out, up, r in nails:
        nail(s, tip, out, up, r)
    return s

def sleeve(points, r0, r1, colour, cuff=None, kind="cloth"):
    """A sleeve or trouser leg through `points`, creased where it bends, with a ribbed cuff."""
    pts = [V(p) for p in points]
    s, n = Shape().of(kind), len(pts) - 1
    for i in range(n):
        s.limb(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, colour)
    mids = pts[1:-1] or [(pts[0] + pts[-1]) / 2]
    d = (pts[-1] - pts[-2]).normalized()
    def crease(p, _):
        near = min((p - m).length for m in mids)
        t = (p - pts[0]).length
        return (0.0048 * math.exp(-((near / (r0 * 1.5)) ** 2)) + 0.0012) * math.sin(t * 64 + 2.6 * math.sin(p.x * 23 + p.y * 17 + p.z * 5))
    out = s.fused(min(0.011, r1 * 0.2), 2, 1500, crease)
    end = pts[-1] + d * r1 * 0.55
    out.kind = kind
    if kind != "cloth":
        return out.tube(end - d * 0.045, end + d * 0.012, r1 * 1.1, r1 * 1.04, cuff or colour, None, 24).tube(end - d * 0.05, end - d * 0.04, r1 * 1.17, r1 * 1.17, cuff or colour, None, 24)
    # A ribbed cuff.
    side, ribs = d.orthogonal().normalized(), 20
    a0, a1 = end - d * r1 * 0.95, end + d * r1 * 0.32
    out.tube(a0, a1, r1 * 1.02, r1 * 0.97, cuff or colour, None, 22)
    for i in range(ribs):
        o = Matrix.Rotation(i * math.tau / ribs, 3, d) @ side
        out.tube(a0 + o * r1 * 1.04, a1 + o * r1 * 0.97, r1 * 0.15, r1 * 0.13, cuff or colour, None, 7)
    return out.knitted(pts, (r0 + r1) / 2)

def boot(at_, colour, sole="#3a2a1d", k=1.0):
    """Ankle at `at_`, the toe towards +y."""
    p = V(at_)
    s = Shape()
    s.limb(p + V((0, -0.005, 0.03)) * k, p + V((0, 0, -0.05)) * k, 0.062 * k, 0.06 * k, colour)
    s.limb(p + V((0, -0.012, -0.072)) * k, p + V((0, 0.12, -0.082)) * k, 0.056 * k, 0.058 * k, colour).ball(p + V((0, 0.155, -0.085)) * k, 0.056 * k, colour, None, 3, (1, 1.05, 0.82))
    out = s.fused(0.009 * k, 3, 900, lambda q, n: 0.0014 * math.sin(q.y * 150))
    out.box(p + V((0, 0.065, -0.127)) * k, (0.112 * k, 0.285 * k, 0.028 * k), sole, None, 0.01 * k)
    out.tube(p + V((0, -0.005, 0.045)) * k, p + V((0, -0.005, 0.066)) * k, 0.07 * k, 0.07 * k, "#e7d9b9", None, 16)
    for i in range(3):
        y, z = 0.045 + i * 0.03, -0.018 - i * 0.012
        out.tube(p + V((-0.03, y, z)) * k, p + V((0.03, y + 0.004, z)) * k, 0.005 * k, 0.005 * k, "#e7d9b9", None, 5)
    return out

def smooth(line, n):
    """A finer curve through the same points."""
    line = [V(p) for p in line]
    P_ = [line[0], *line, line[-1]]
    return [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(P_, P_[1:], P_[2:], P_[3:]) for t in [k / n for k in range(n)]] + [line[-1]]

# ---------- the explorers ----------
def grownup():
    s = Shape()
    # Trousers at the hip, and a chunky jumper over them.
    hips = Shape().of("plain").ball((0, 0, 0.96), 0.195, "#34503f", "#3f5d4b", 3, (1.03, 0.78, 0.8)).fused(0.014, 2, 700, lambda p, n: folds(p))
    s.join(hips)
    j = Shape().of("cloth")
    for i in range(9):
        k = i / 8
        j.ball((0, -0.005 * k, 0.98 + 0.37 * k), 0.218 - 0.012 * math.sin(k * math.pi), "#d5a43e", None, 3, (1.0, 0.75, 0.62))
    for x in (-1, 1):
        j.ball((x * 0.15, 0, 1.4), 0.098, "#eac66b", None, 3, (1.05, 0.95, 0.9))
        j.ball((x * 0.085, -0.075, 1.31), 0.1, "#e6bb5a", None, 3, (1, 0.7, 1.25))
    j.limb((0, -0.005, 1.4), (0, 0.0, 1.47), 0.115, 0.082, "#eac66b", "#f0cf7c")
    sweep = lambda p, n: folds(p, 1.35) + 0.007 * math.exp(-((p.z - 1.02) / 0.035) ** 2) - 0.012 * math.exp(-(p.x / 0.02) ** 2 - ((p.z - 1.27) / 0.13) ** 2) * (n.y < -0.3)
    s.join(j.fused(0.0115, 6, 6200, sweep).tint("#d29f38", "#efcd78").knitted([(0, 0, 0.8), (0, 0, 1.6)], 0.2))
    s.kind = "cloth"
    # Ribbed hem and a rolled collar.
    dark, pale = lin("#e0a02c"), lin("#ffcf52")
    def ribs(line, n, deep, squash):
        """Knitted ribs all the way round, following a profile of (radius, height)."""
        line = smooth(line, 4)
        rows, m = [], n * 6
        for k, (r, z) in enumerate(line):
            (r0, z0), (r1, z1) = line[max(0, k - 1)], line[min(len(line) - 1, k + 1)]
            size = math.hypot(r1 - r0, z1 - z0) or 1
            row = []
            for q in range(m):
                a = q * math.tau / m
                up = deep * (abs(math.cos(a * n / 2)) ** 0.7 - 0.6)
                reach = r + (z1 - z0) / size * up
                row.append((math.cos(a) * reach, math.sin(a) * reach * squash, z - (r1 - r0) / size * up))
            rows.append(row)
        s.loft(rows, lambda i, q: mix(dark, pale, abs(math.cos(q * math.pi / 6)) ** 0.7))
    ribs([(0.2, 0.872), (0.226, 0.868), (0.236, 0.885), (0.234, 0.925), (0.226, 0.962), (0.205, 0.975)], 52, 0.011, 0.76)
    ribs([(0.088, 1.44), (0.106, 1.442), (0.118, 1.458), (0.116, 1.485), (0.106, 1.51), (0.09, 1.521), (0.075, 1.513), (0.068, 1.49), (0.066, 1.45)], 48, 0.008, 0.95)
    s.of("skin").tube((0, 0, 1.45), (0, 0.004, 1.58), 0.058, 0.055, SKIN, None, 18)
    up = Matrix.Translation((0, 0.012, 1.672))
    top = head(SKIN)
    s.join(top.moving("head"), up)
    # Thick curls gathered up into a bun, with a band of flowers.
    h = Shape().of("hair")
    h.ball((0, -0.036, 0.05), 0.15, "#2e2018", "#5a4030", 3, (1.03, 1, 1))
    random.seed(11)
    for i in range(96):
        z = 1 - 1.62 * (i + 0.5) / 96
        a, q = i * 2.399963, math.sqrt(1 - z * z)
        p = V((math.cos(a) * q * 0.154, math.sin(a) * q * 0.15 - 0.036, 0.05 + z * 0.15))
        if p.y > 0.05 and p.z < 0.105:
            continue
        h.ball(p, random.uniform(0.026, 0.036), "#2e2018", "#5f4433", 2)
    for i in range(46):
        z = 1 - 2 * (i + 0.5) / 46
        a, q = i * 2.399963, math.sqrt(1 - z * z)
        h.ball((math.cos(a) * q * 0.088, math.sin(a) * q * 0.084 - 0.05, 0.248 + z * 0.074), random.uniform(0.02, 0.029), "#33241b", "#6a4c38", 2)
    h.ball((0, -0.05, 0.248), 0.08, "#33241b", "#5a4030", 3)
    s.join(h.fused(0.0076, 2, 13000, lambda p, n: 0.0024 * math.sin(p.x * 170 + 4 * math.sin(p.z * 95)) * math.sin(p.z * 160 + p.y * 110)).moving("head"), up)
    band = Shape()
    for i in range(15):
        a = i * math.tau / 15
        c = V((math.cos(a) * 0.157, math.sin(a) * 0.153 - 0.024, 1.768 + 0.028 * math.sin(a)))
        d = V((math.cos(a), math.sin(a), 0.1)).normalized()
        blossom(band, c, d, 0.031, (CLAY, "#f0b9a2", "#fff3df")[i % 3])
    s.join(band.moving("head"))
    joint("grownup", "head", (0, 0, 1.55))
    s.kind = "cloth"
    # The satchel: strap across the back, flap, buckle, stitching, and a rolled map in the top.
    ring = [V((0.195, 0.05, 1.0)), V((0.12, -0.155, 1.12)), V((-0.02, -0.183, 1.28)), V((-0.115, -0.13, 1.425)), V((-0.135, 0.0, 1.488)), V((-0.08, 0.12, 1.4)), V((0.08, 0.17, 1.2)), V((0.2, 0.1, 1.0))]
    ring = [V((p.x * 1.07, p.y * 1.09, p.z + (0.022 if p.z > 1.35 else 0))) for p in ring]
    P_ = [ring[0], *ring, ring[-1]]
    fine = smooth(ring, 9)
    edge = [(-0.021, 0.002), (-0.0195, 0.0065), (-0.015, 0.0085), (-0.008, 0.0085), (0, 0.008), (0.008, 0.0085), (0.015, 0.0085), (0.0195, 0.0065), (0.021, 0.002), (0.018, -0.004), (0, -0.005), (-0.018, -0.004)]
    rows, frame = [], []
    for k, a in enumerate(fine):
        # A flat strap with a stitched edge.
        o = (a - V((0, 0, 1.22))).normalized()
        w = (fine[min(k + 1, len(fine) - 1)] - fine[max(k - 1, 0)]).normalized().cross(o).normalized()
        frame.append((a, w, o))
        rows.append([a + w * x + o * y for x, y in edge])
    s.of("plain").loft(rows, lambda i, q: lin("#7a5533" if q in (0, 1, 7, 8) else "#6b4a2c"))
    for (a, w, o), (b, *_ ) in list(zip(frame, frame[1:])):
        for q in (-0.0155, 0.0155):
            s.tube(a.lerp(b, 0.2) + w * q + o * 0.0085, a.lerp(b, 0.7) + w * q + o * 0.0085, 0.0011, 0.0011, "#e0c794", None, 5)
    s.kind = "plain"
    s.box((0.275, -0.02, 0.87), (0.11, 0.3, 0.23), "#7a5735", "#94704a", 0.03).box((0.29, -0.02, 0.925), (0.115, 0.315, 0.14), "#8a6340", "#a97d52", 0.03)
    s.box((0.352, -0.02, 0.862), (0.014, 0.05, 0.07), "#6c4c2e", None, 0.005).box((0.36, -0.02, 0.858), (0.012, 0.034, 0.036), HONEY, "#f6dc92", 0.004)
    for i in range(12):
        s.ball((0.349, -0.155 + i * 0.0245, 0.985), 0.0045, "#f3dfb4", None, 1)
    s.tube((0.27, -0.16, 0.97), (0.26, 0.1, 1.05), 0.024, 0.024, "#f3e6c8", "#fff8e6", 12)
    return s

def blossom(s, c, d, r, petal):
    """One small flower lying flat on whatever faces `d`."""
    q = d.to_track_quat("Z", "Y")
    for i in range(5):
        a = i * math.tau / 5
        s.of("plain").ball(c + q @ V((math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, r * 0.1)), r * 0.46, petal, None, 1, (1, 1, 0.75))
    s.ball(c + d * r * 0.3, r * 0.34, HONEY, None, 1)

def arm(length, r, colour, skin, swing=(0, 0), side=1, palm=None, curl=0.4):
    d = V((swing[0], swing[1], -1)).normalized()
    out = V((0.02 * side, -0.02, 0)) * (length / 0.56)
    k = length / 0.56
    s = sleeve([(-0.07 * side * k, 0, -0.03 * k), (0, 0, 0.0), d * length * 0.42 + out, d * length * 0.8], r, r * 0.74, colour)
    return s.join(hand(d * length * 0.86, d, palm or (-side, 0.25, 0), skin, 0.95 * k ** 0.8, curl, side))

# Where the explorers' hands meet: how far the wrists are from there, across and up (crew.ts brings the arms to them).
CLASP = {"grownup": (-0.012, 0.0, 0.098), "child": (0.066, -0.004, -0.012)}

def reach(length, r, colour, side):
    """A sleeve from the shoulder straight down to a wrist `length` away: crew.ts turns it to the hands."""
    k = length / 0.48
    return sleeve([(-0.07 * side * k, 0, -0.03 * k), (0, 0, 0), (0.022 * side * k, -0.02 * k, -length * 0.48), (0, 0, -length + r * 0.5)], r, r * 0.74, colour)

def clasped():
    """The child's hand held in the grown-up's: its fingers lie in the palm, and the big hand closes over them."""
    s = Shape()
    # The child's fingers point across to the grown-up; the big fist is round them, thumb over the back.
    d = V((-1, 0.0, 0.12)).normalized()
    big, _ = gripping((0, 0, 0), d, (-0.1, 0, 0.5), 1, SKIN, 0.96, 0.008)
    s.join(big)
    return s.join(hand(CLASP["child"], d, (0, 0.8, 0.6), KID_SKIN, 0.66, 0.3, -1))

def leg(length, r, trouser, shoe):
    k = length / 0.92
    s = sleeve([(0, 0, 0.0), (0, 0.012, -length * 0.45), (0, -0.004, -length * 0.8)], r, r * 0.74, trouser, None, "plain")
    return s.join(boot((0, -0.01, -length + 0.14 * min(1, k * 1.25)), shoe if shoe != WOOD_D else "#7a5232", "#3a2a1d" if k > 0.8 else "#f3e6c8", min(1, k * 1.25)))

def child():
    s = Shape()
    s.join(Shape().of("plain").ball((0, 0, 0.49), 0.13, "#6a8358", "#7b9368", 3, (1.03, 0.85, 0.8)).fused(0.012, 2, 500, lambda p, n: folds(p, 0.7)))
    j = Shape().of("cloth")
    for i in range(7):
        k = i / 6
        j.ball((0, 0, 0.54 + 0.22 * k), 0.145 - 0.008 * k, "#bd7055", None, 3, (1.01, 0.81, 0.7))
    for x in (-1, 1):
        j.ball((x * 0.095, 0, 0.79), 0.062, "#dd9a80", None, 3)
    j.limb((0, 0, 0.79), (0, 0, 0.85), 0.075, 0.056, "#d58b70", "#e3a38c")
    s.join(j.fused(0.0095, 5, 2600, lambda p, n: folds(p, 0.8) + 0.005 * math.exp(-((p.z - 0.5) / 0.02) ** 2)).tint("#b9694e", "#e09c83").knitted([(0, 0, 0.4), (0, 0, 1)], 0.13))
    for i in range(20):
        a, b = i * math.tau / 20, (i + 1) * math.tau / 20
        s.of("cloth").tube((math.cos(a) * 0.058, math.sin(a) * 0.056, 0.864), (math.cos(b) * 0.058, math.sin(b) * 0.056, 0.864), 0.0155, 0.0155, "#e3a38c", None, 7)
    s.of("skin").tube((0, 0, 0.84), (0, 0, 0.92), 0.042, 0.04, KID_SKIN, None, 14)
    # A canvas backpack: pocket, straps, buckles, piping, a leaf badge.
    s.kind = "cloth"
    s.box((0, -0.165, 0.655), (0.25, 0.135, 0.33), "#426b48", "#6a9764", 0.05).box((0, -0.18, 0.79), (0.262, 0.16, 0.1), "#5b8a58", "#7cab72", 0.042).box((0, -0.245, 0.585), (0.185, 0.05, 0.14), "#3c6343", "#4f7d55", 0.022)
    s.kind = "plain"
    for x in (-0.065, 0.065):
        s.box((x, -0.262, 0.74), (0.024, 0.014, 0.13), "#7a5735", "#8d6640", 0.004).box((x, -0.27, 0.7), (0.032, 0.012, 0.026), HONEY, "#f6dc92", 0.004)
        s.of("cloth").limb((x * 1.45, -0.09, 0.8), (x * 1.5, 0.03, 0.845), 0.02, 0.02, "#3c6343").limb((x * 1.5, 0.03, 0.845), (x * 1.55, 0.115, 0.7), 0.02, 0.018, "#3c6343").of("plain")
    s.tube((-0.03, -0.17, 0.845), (0.03, -0.17, 0.845), 0.011, 0.011, "#7a5735", None, 8)
    s.ball((0, -0.272, 0.595), 0.038, PARCH, None, 3, (0.62, 0.2, 1.1), 0, (0, 0.5, 0)).tube((-0.014, -0.281, 0.57), (0.014, -0.281, 0.625), 0.0025, 0.0025, SAGE, None, 5)
    s.of("cloth").tube((-0.14, -0.17, 0.5), (0.14, -0.17, 0.5), 0.032, 0.032, "#c79a35", "#eac66b", 16)
    s.moving("body")
    top = Matrix.Translation((0, 0.008, 0.995))
    s.join(head(KID_SKIN, 0.118, False, "#96683a"), top).join(hair("short", "#b98544", "#e9c587", 0.118), top)
    # A straw hat, woven round and round.
    for i in range(13):
        r, z = 0.118 + i * 0.0092, 1.072 - 0.0016 * i - 0.00012 * i * i
        n = 34
        for q in range(n):
            a, b = q * math.tau / n, (q + 1) * math.tau / n
            w = 0.004 * math.sin(a * 3 + 1)
            w2 = 0.004 * math.sin(b * 3 + 1)
            s.of("plain").tube((math.cos(a) * r, math.sin(a) * r, z + w * i / 12), (math.cos(b) * r, math.sin(b) * r, z + w2 * i / 12), 0.0062, 0.0062, "#e0cb95" if (q + i) % 2 else "#f2e2b6", None, 5)
    for i in range(11):
        t = i / 11
        r, z = 0.13 * math.sqrt(max(0.0, 1 - (t * 0.98) ** 2.6)), 1.075 + 0.108 * t
        n = 26
        for q in range(n):
            a, b = q * math.tau / n, (q + 1) * math.tau / n
            s.tube((math.cos(a) * r, math.sin(a) * r, z), (math.cos(b) * r, math.sin(b) * r, z), 0.0066, 0.0066, "#e6d3a0" if (q + i) % 2 else "#f6e8bf", None, 5)
    s.ball((0, 0, 1.07), 0.127, "#e6d3a0", "#f2e2b6", 2, (1, 1, 0.84))
    s.of("cloth").tube((0, 0, 1.078), (0, 0, 1.112), 0.1395, 0.136, CLAY, "#e39b80", 30)
    # Head, hair and hat turn together; the rest stays with the child.
    s.moving("head")
    s.part = {i: j for i, j in s.part.items() if j != "body"}
    joint("child", "head", (0, 0, 0.885))
    return s

# ---------- the people they meet ----------
around = lambda p, k: Matrix.Translation(p) @ Matrix.Scale(k, 4) @ Matrix.Translation(-V(p))
#: A child on the same log as the grown-ups.
YOUNG = around((0, 0, 0.42), 0.7)

def seated(who, skin, style, tone, top, trouser, shoe, right, left, glasses=False, elbows=(None, None), young=False):
    """Someone on a log 0.42 high, facing +y, with their wrists at `right` and `left`. Hands are made for what they hold."""
    s = Shape()
    j = Shape().of("cloth")
    for i in range(8):
        k = i / 7
        j.ball((0, 0.025 * k, 0.59 + 0.36 * k), 0.198 - 0.016 * math.sin(k * math.pi), top[0], None, 3, (1.03 + 0.02 * k, 0.85, 0.7))
    for x in (-1, 1):
        j.ball((x * 0.145, 0.03, 0.985), 0.086, top[1], None, 3)
    j.limb((0, 0.03, 1.0), (0, 0.035, 1.075), 0.1, 0.072, top[1])
    s.join(j.fused(0.0125, 5, 2000, lambda p, n: folds(p, 1.1) + 0.007 * math.exp(-((p.z - 0.55) / 0.03) ** 2)).tint(top[0], top[1]).knitted([(0, 0, 0.4), (0, 0, 1.2)], 0.19))
    s.kind = "cloth"
    for i in range(22):
        a, b = i * math.tau / 22, (i + 1) * math.tau / 22
        s.tube((math.cos(a) * 0.074, 0.037 + math.sin(a) * 0.07, 1.09), (math.cos(b) * 0.074, 0.037 + math.sin(b) * 0.07, 1.09), 0.0185, 0.0185, top[1], None, 7)
    s.of("skin").tube((0, 0.035, 1.05), (0, 0.045, 1.18), 0.054, 0.052, skin, None, 16)
    s.moving(who + "up")
    s.join(Shape().of("plain").ball((0, 0.0, 0.5), 0.185, trouser, None, 3, (1.08, 0.95, 0.55)).fused(0.014, 2, 500))
    for x in (-0.11, 0.11):
        hip, knee, ankle, foot = (x * 0.9, 0.04, 0.53), (x * 1.25, 0.46, 0.5), (x * 1.2, 0.49, 0.2), boot((x * 1.2, 0.49, 0.142), shoe)
        if young:
            # Feet that do not reach the ground, and so swing.
            s.join(Shape().of("plain").limb(hip, knee, 0.094, 0.082, trouser).fused(0.011, 2, 1200, lambda p, n: folds(p, 0.8)))
            s.join(sleeve([knee, ankle], 0.083, 0.066, trouser, None, "plain").join(foot).moving(who + ("shinr" if x > 0 else "shinl")))
        else:
            s.join(sleeve([hip, knee, ankle], 0.094, 0.066, trouser, None, "plain")).join(foot)
    for end, elbow, x in ((V(right), elbows[0], 1), (V(left), elbows[1], -1)):
        a = V((0.195 * x, 0.035, 0.975))
        mid = V(elbow) if elbow else (a + end) / 2 + V((0.075 * x, -0.03, -0.125))
        d = (end - mid).normalized()
        arm_ = sleeve([a, mid, end - d * (0.012 if elbow else 0.055)], 0.066, 0.045, top[1])
        # The writer's left arm rests; the right one writes.
        s.join(arm_ if not who and x < 0 else arm_.moving(who + "arms"))
    h = head(skin, 0.135, glasses, tone[0] if style != "bun" else "#a59f97").join(hair(style, *tone, 0.135))
    h.moving(who + "head")
    h.late = lids(skin).moving(who + "lids")
    # A child's head is large for its body.
    big = around((0, 0.045, 1.15), 1.3 if young else 1.0)
    return s.join(h, big @ Matrix.Translation((0, 0.05, 1.285)) @ Matrix.Rotation(-0.2, 4, "X"))

def gripping(g, d, elbow, side, skin, size=1.0, room=0.0):
    """A hand closed round a stick at `g` that points along `d`: fingers under it and over the top, thumb along it. `room` is for something thicker than a stick. Returns the hand and its wrist."""
    g, d = V(g), V(d).normalized()
    f = (V(elbow) - g).normalized()
    o = (f - d * f.dot(d)).normalized()
    n = d.cross(o) * side
    k = size
    w = g + (o * 0.6 + f * 0.4).normalized() * 0.098 * k
    ring = lambda deg, r, t: g + (o * math.cos(math.radians(deg)) + n * math.sin(math.radians(deg))) * (r + room) * k + d * t * k
    parts = [([w, g + o * 0.056 * k + n * 0.004 * k, ring(35, 0.04, 0.016)], [0.0255 * k, 0.027 * k, 0.018 * k]), ([w, ring(30, 0.044, -0.024)], [0.0255 * k, 0.019 * k])]
    nails = []
    for i, (t, long) in enumerate(((0.036, 236), (0.0115, 246), (-0.0125, 242), (-0.035, 228))):
        z = 1 - 0.06 * i
        pts = [ring(32, 0.041, t * 0.85), ring(88, 0.0315, t), ring(152, 0.0275, t), ring(200, 0.0258, t), ring(long, 0.0245, t)]
        parts.append((pts, [0.0138 * k * z, 0.0129 * k * z, 0.0121 * k * z, 0.0112 * k * z, 0.0098 * k * z]))
        nails.append((pts[-1], pts[-1] - pts[-2], pts[-1] - g - d * (pts[-1] - g).dot(d), 0.0092 * k * z))
    thumb = [g + o * 0.058 * k - n * 0.008 * k + d * 0.004 * k, ring(-32, 0.04, 0.034), ring(-72, 0.0285, 0.056), ring(-96, 0.0245, 0.08)]
    parts.append((thumb, [0.0195 * k, 0.0155 * k, 0.0132 * k, 0.0108 * k]))
    nails.append((thumb[-1], thumb[-1] - thumb[-2], thumb[-1] - g - d * (thumb[-1] - g).dot(d), 0.0104 * k))
    return fingers(parts, skin, 0.0025, 4200, nails), w

def roasting(who, skin, tip, near, far, *look, size=1.0, young=False):
    """Someone on a log with a long stick in both hands, a hot dog over the fire. `near` and `far` are where the right and left hand hold it."""
    near, far = V(near), V(far)
    d = V(tip) - near
    elbows = (V((0.335, 0.17, 0.735)), V((-0.32, 0.24, 0.745)))
    (r, wr), (l, wl) = gripping(near, d, elbows[0], 1, skin, size), gripping(far, d, elbows[1], -1, skin, size)
    s = seated(who, skin, *look[:5], wr, wl, *look[5:], elbows=elbows, young=young).join(r.moving(who + "arms")).join(l.moving(who + "arms"))
    return s.join(stick(Shape(), near - d.normalized() * 0.1, tip, 1.25 if young else 1.0).moving(who + "stick"))

def showing(skin):
    """Both hands on the dinner card, which scene.ts puts at (0, 0.5, 1.0): thumbs behind it, fingertips round its edges."""
    n, up = V((0, 0.987, 0.16)), V((0, -0.16, 0.987))
    s, wrists = Shape(), []
    for x in (1, -1):
        at = lambda a, b, c: V((0.202 * x, 0.5, 1.0)) + V((a * x, 0, 0)) + up * (b - 0.045) + n * c
        w = at(0.052, -0.052, -0.118)
        parts, nails = [([w, at(0.032, -0.018, -0.066), at(0.036, 0.022, -0.05)], [0.0255, 0.028, 0.019]), ([w, at(0.036, -0.03, -0.05)], [0.0255, 0.019])], []
        for i, reach in enumerate((0.02, 0.027, 0.024, 0.014)):
            y, z = 0.037 - i * 0.0245, 1 - 0.06 * i
            pts = [at(0.036, y * 0.85, -0.048), at(0.034, y, -0.012), at(0.02, y + 0.002, 0.0125), at(-reach, y + 0.004, 0.0145)]
            parts.append((pts, [0.0138 * z, 0.0128 * z, 0.0118 * z, 0.0096 * z]))
            nails.append((pts[-1], pts[-1] - pts[-2], n, 0.0092 * z))
        parts.append(([at(0.024, 0.0, -0.06), at(-0.006, 0.026, -0.042), at(-0.034, 0.044, -0.02)], [0.0185, 0.0145, 0.011]))
        s.join(fingers(parts, skin, 0.0025, 4200, nails))
        wrists.append(w)
    return s, wrists

def stick(s, a, b, k=1.0):
    a, b = V(a), V(b)
    s.of(None).tube(a, b, 0.012 * k, 0.008 * k, WOOD_D, WOOD, 7)
    d = (b - a).normalized()
    # A hot dog, scored and shining, in good company with the flames.
    f = Shape().limb(b - d * 0.19 * k, b - d * 0.02 * k, 0.029 * k, 0.029 * k, "#a94c32", "#d9805a").fused(0.0055, 3, 700, lambda p, n: -0.004 * (math.sin((p - b).dot(d) * 150) > 0.86))
    return s.join(f)

def round_the_fire():
    """A grandmother, a mother and two children, roasting hot dogs. The fire is at the origin; the open side faces -x, to the road."""
    s = Shape()
    def sit(who, a, r=1.75, name="", size=Matrix()):
        for part, at_, up in (("up", (0, 0, 0.56), None), ("head", (0, 0.045, 1.165), "up"), ("lids", (0, 0.045, 1.165), "head"), ("arms", (0, 0.035, 0.975), "up")):
            joint("campers", name + part, at_, up and name + up, a, r, size=size)
        s.join(who, Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0, -r, 0)) @ size)
    # The children's sticks are long for them, to reach the fire.
    boy_tip, girl_tip = YOUNG.inverted() @ V((-0.42, 1.2, 0.9)), YOUNG.inverted() @ V((0.12, 1.2, 0.66))
    # Low and to the near side, so that no stick crosses another.
    gran_tip = (0.3, 1.3, 0.66)
    # The other hand, a little further up the same stick.
    along = lambda near, tip: V(near) + (V(tip) - V(near)).normalized() * 0.142
    # skin, tip of the stick, where the right and left hand hold it, then how they look
    boy = roasting("boy_", "#7a4b33", boy_tip, (0.075, 0.36, 0.7), along((0.075, 0.36, 0.7), boy_tip), "short", ("#1e1613", "#3a2a22"), ("#4f7a86", "#79a3ab"), "#4a4f63", "#5b4632", young=True)
    girl = roasting("girl_", "#b97f5a", girl_tip, (0.07, 0.36, 0.71), along((0.07, 0.36, 0.71), girl_tip), "tails", ("#3b2419", "#6b4630"), ("#d58b70", "#eeb19a"), "#6f8f9a", "#c25f3f", young=True)
    gran = roasting("gran_", "#e2b591", gran_tip, (0.08, 0.36, 0.73), along((0.08, 0.36, 0.73), gran_tip), "bun", ("#b9b3ab", "#ebe6dc"), ("#8a6f93", "#b7a0bd"), "#5d6b52", "#6c4c2e", True, size=0.97)
    held_, wrists = showing("#a56f4c")
    mum = seated("mum_", "#a56f4c", "scarf", ("#c08b2f", "#eac66b"), ("#54805a", "#86b07f"), "#3f5a49", "#5b4632", *wrists, elbows=((0.33, 0.13, 0.76), (-0.33, 0.13, 0.76))).join(held_.moving("mum_arms"))
    for who, name, a, r, hold, tip, size in ((boy, "boy_", 2.62, 1.72, (0.075, 0.36, 0.7), boy_tip, YOUNG), (girl, "girl_", 3.22, 1.7, (0.07, 0.36, 0.71), girl_tip, YOUNG), (gran, "gran_", 4.25, 1.75, (0.08, 0.36, 0.73), gran_tip, Matrix())):
        sit(who, a, r, name, size)
        if size is YOUNG:
            for side, x in (("shinr", 0.11), ("shinl", -0.11)):
                joint("campers", name + side, (x * 1.25, 0.46, 0.5), None, a, r, size=size)
        joint("campers", name + "stick", hold, name + "arms", a, r, V(tip) - V(hold), size)
    sit(mum, 0.95, 1.75, "mum_")
    return s

def log(s, a, b, r):
    """A sawn log: bark outside, rings at both ends."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    s.join(Shape().of("bark").tube(a, b, r, r * 0.97, "#6b4e35", "#94704a", 20).split(0.2).fused(0.028, 1, 900, lambda p, n: 0.009 * math.sin(math.atan2(p.z - a.z, (p - a).cross(d).length or 1) * 9 + 6 * (p - a).dot(d)) + 0.006 * math.sin((p - a).dot(d) * 23)))
    for e, o in ((a, -1), (b, 1)):
        for i, c in enumerate(("#d7b98a", "#c39f6c", "#e2c99c", "#c9a675", "#e7d2aa")):
            s.of("plain").tube(e, e + d * o * (0.012 + i * 0.0022), r * (0.9 - i * 0.18), r * (0.9 - i * 0.18), c, None, 22)

def campfire():
    s = Shape()
    random.seed(3)
    for i in range(12):
        a = i * math.tau / 12
        r = 0.13 + 0.02 * (i % 3)
        s.join(Shape().of("stone").ball((math.cos(a) * 0.56, math.sin(a) * 0.56, 0.05), r, "#7d8379", "#bfc4b4", 3, (1.1, 0.9, 0.75), 0, (0, 0, a)).fused(0.022, 1, 260, lambda p, n: 0.014 * math.sin(p.x * 21 + i) * math.sin(p.y * 24 + i * 2) + 0.006 * math.sin(p.z * 50 + p.x * 30)))
    for i in range(6):
        a = i * math.tau / 6
        s.of("bark").tube((math.cos(a) * 0.44, math.sin(a) * 0.44, 0.05), (math.cos(a + 0.4) * 0.05, math.sin(a + 0.4) * 0.05, 0.5), 0.058, 0.045, "#3f2c1f", "#8a6242", 9)
        s.of("plain").tube((math.cos(a) * 0.452, math.sin(a) * 0.452, 0.038), (math.cos(a) * 0.44, math.sin(a) * 0.44, 0.05), 0.05, 0.05, "#d7b98a", None, 9)
    s.ball((0, 0, 0.03), 0.36, "#5a2d1c", "#d2682f", 2, (1, 1, 0.25))
    for i in range(16):
        a = i * 2.4
        s.ball((math.cos(a) * 0.05 * (i % 6), math.sin(a) * 0.05 * (i % 6), 0.1), 0.04, "#e8752f" if i % 3 else "#3a2620", None, 1)
    # Logs to sit on, round three sides.
    for a, r, l in ((2.95, 1.75, 1.9), (4.25, 1.75, 1.2), (0.95, 1.75, 1.2)):
        d = V((math.cos(a), math.sin(a), 0))
        c = V((math.sin(a), -math.cos(a), 0)) * r + V((0, 0, 0.21))
        log(s, c - d * l / 2, c + d * l / 2, 0.21)
    s.of(None).box((-0.5, 1.95, 0.22), (0.62, 0.42, 0.44), "#8a6644", "#a3825c", 0.02)
    for z in (0.1, 0.22, 0.34):
        s.box((-0.5, 1.733, z), (0.64, 0.02, 0.09), "#94704a", "#b48e63", 0.005)
    s.of("plain").ball((-0.62, 1.95, 0.52), 0.1, "#c79a35", HONEY, 2).box((-0.38, 1.92, 0.47), (0.24, 0.2, 0.06), "#fff6e2", None, 0.01)
    for i in range(3):
        s.limb((-0.44 + i * 0.05, 1.86, 0.52), (-0.42 + i * 0.05, 1.99, 0.52), 0.02, 0.02, "#a94c32", "#d9805a")
    return s

# The writer's open notebook, on their knees and tipped towards them: `x` to their right, `y` down the page towards them, `z` off it (scene.ts lays it there).
PAGE = V((0, 0.43, 0.655)), V((0, -0.954, -0.3)), V((0, -0.3, 0.954))
at = lambda x, y, z=0.0: PAGE[0] + V((x, 0, 0)) + PAGE[1] * y + PAGE[2] * z

def writing(skin):
    """Both hands on the notebook: one with the pencil, one keeping the page flat."""
    up, n = at(0, 1) - at(0, 0), at(0, 0, 1) - at(0, 0)
    s = Shape()
    tip, lean = at(0.082, -0.005, 0.001), (n * 0.78 + up * 0.52 + V((0.36, 0, 0))).normalized()
    s.of("plain").tube(tip, tip + lean * 0.006, 0.0008, 0.0022, "#3a2a1d", None, 8).tube(tip + lean * 0.006, tip + lean * 0.022, 0.0022, 0.0055, "#ecd2a6", None, 8)
    s.tube(tip + lean * 0.022, tip + lean * 0.155, 0.0055, 0.0055, "#e0b04a", HONEY, 6).tube(tip + lean * 0.155, tip + lean * 0.166, 0.0058, 0.0058, "#b9b4a4", None, 10).tube(tip + lean * 0.166, tip + lean * 0.178, 0.0054, 0.005, "#d58b70", None, 10)
    w = at(0.166, 0.08, 0.036)
    g = tip + lean * 0.038
    m = at(0.134, 0.05, 0.04)
    left = V((-1, 0, 0))
    index = [at(0.128, 0.062, 0.047), at(0.098, 0.052, 0.058), g + left * 0.002 + n * 0.0115]
    thumb = [at(0.15, 0.085, 0.034), at(0.108, 0.083, 0.032), g + up * 0.012 + left * 0.004]
    middle = [at(0.137, 0.044, 0.042), at(0.108, 0.026, 0.042), tip + lean * 0.026 + V((0.006, 0, 0)) - up * 0.011]
    ring = [at(0.145, 0.028, 0.034), at(0.118, 0.008, 0.034), at(0.108, 0.004, 0.0145)]
    pinky = [at(0.156, 0.016, 0.026), at(0.133, -0.003, 0.025), at(0.124, -0.003, 0.0115)]
    parts = [([w, at(0.146, 0.056, 0.037), m], [0.026, 0.03, 0.022]), ([w, at(0.158, 0.03, 0.03)], [0.026, 0.02]), (index, [0.0135, 0.0125, 0.0092]), (thumb, [0.0185, 0.0145, 0.0105]), (middle, [0.0132, 0.012, 0.0095]), (ring, [0.0128, 0.0115, 0.0098]), (pinky, [0.012, 0.0105, 0.0088])]
    s.join(fingers(parts, skin, nails=[(index[2], index[2] - index[1], n, 0.0088), (thumb[2], thumb[2] - thumb[1], n + up * 0.6, 0.0102)]))
    s.moving("arms")
    # The other hand, flat on the edge of the page.
    w = at(-0.246, 0.1, 0.036)
    parts, nails = [([w, at(-0.226, 0.058, 0.03), at(-0.216, 0.036, 0.026)], [0.025, 0.029, 0.024])], []
    for i, (l, x) in enumerate(((0.062, -0.186), (0.071, -0.2055), (0.066, -0.2255), (0.052, -0.2445))):
        k = 1 - 0.05 * i
        pts = [at(x, 0.036 + 0.004 * i, 0.025), at(x + 0.014, 0.036 - l * 0.55, 0.021), at(x + 0.021, 0.036 - l, 0.0105)]
        parts.append((pts, [0.0132 * k, 0.0118 * k, 0.0092 * k]))
        nails.append((pts[2], pts[2] - pts[1], n, 0.0088 * k))
    t = [at(-0.22, 0.072, 0.027), at(-0.188, 0.062, 0.02), at(-0.166, 0.038, 0.0125)]
    parts.append((t, [0.018, 0.0142, 0.0105]))
    nails.append((t[2], t[2] - t[1], n, 0.0102))
    return s.join(fingers(parts, skin, nails=nails))

def writer():
    """Someone on a stump on the other side of the path, writing in a notebook on their knees."""
    s = seated("", "#8a5a3d", "curls", ("#231812", "#4a3427"), ("#c2694c", "#e39b80"), "#5b6f86", "#6c4c2e", at(0.17, 0.092, 0.045), at(-0.25, 0.112, 0.045), True, elbows=((0.335, 0.1, 0.735), (-0.345, 0.11, 0.73)))
    for part, at_, up in (("up", (0, 0, 0.56), None), ("head", (0, 0.045, 1.165), "up"), ("lids", (0, 0.045, 1.165), "head"), ("arms", (0.195, 0.035, 0.975), None)):
        joint("writer", part, at_, up)
    s.join(Shape().of("bark").tube((0, 0, -0.1), (0, 0, 0.42), 0.29, 0.24, "#6b4e35", "#94704a", 24).split(0.12).fused(0.03, 1, 900, lambda p, n: 0.013 * math.sin(math.atan2(p.y, p.x) * 11 + 2 * math.sin(p.z * 9)) * (1 if p.z < 0.38 else 0) + 0.05 * max(0, 0.08 - p.z) / 0.18 * max(0, math.sin(math.atan2(p.y, p.x) * 5))))
    for i, c in enumerate(("#e0c597", "#c9a675", "#e7d2aa", "#c9a675", "#e7d2aa")):
        s.of("plain").tube((0, 0, 0.415), (0, 0, 0.432 + i * 0.001), 0.222 - i * 0.045, 0.222 - i * 0.045, c, None, 24)
    s.join(writing("#8a5a3d"))
    # A satchel and a flask beside them.
    crease = lambda p, n: 0.004 * math.sin(p.x * 31 + 5 * math.sin(p.z * 17)) - 0.007 * math.exp(-((p.z - 0.1) / 0.02) ** 2)
    s.join(Shape().of("linen").box((0.52, 0.1, 0.16), (0.35, 0.16, 0.31), "#7f9f77", None, 0.05).ball((0.52, 0.11, 0.13), 0.12, "#7f9f77", None, 3, (1.3, 0.8, 0.95)).fused(0.012, 5, 1500, crease).tint("#6d8f68", "#8fb086"))
    # Its flap comes over the front, stitched round the edge.
    over = smooth([(0.02, 0.27), (0.05, 0.325), (0.11, 0.337), (0.175, 0.32), (0.205, 0.27), (0.216, 0.2), (0.217, 0.145)], 4)
    def flap(u, k, lift=0.0):
        y, z, _ = (*over[k][:2], 0)
        low = k / (len(over) - 1)
        half = 0.186 - 0.05 * max(0, low - 0.82) / 0.18
        return V((0.52 + u * half, y + lift - 0.012 * u ** 6, z - 0.01 * u ** 4 + 0.018 * u * u * max(0, low - 0.6)))
    us = [-1, -0.97, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 0.97, 1]
    s.of("linen").loft([[flap(u, k) for u in us] for k in range(len(over))], lambda i, q: lin("#9dbb92" if q not in (0, 10) else "#7f9f77"), False)
    last = len(over) - 1
    for k in range(9, last):
        for u in (-0.9, 0.9):
            a, b = flap(u, k, 0.003), flap(u, k + 1, 0.003)
            s.of("plain").tube(a.lerp(b, 0.2), a.lerp(b, 0.75), 0.0016, 0.0016, "#efe0ba", None, 5)
    for i in range(14):
        a, b = flap(-0.86 + i * 0.123, last - 1, 0.004), flap(-0.86 + (i + 0.6) * 0.123, last - 1, 0.004)
        s.tube(a, b, 0.0016, 0.0016, "#efe0ba", None, 5)
    for x in (0.43, 0.61):
        s.box((x, 0.222, 0.168), (0.03, 0.009, 0.14), "#7a5735", "#8d683f", 0.003).box((x, 0.229, 0.135), (0.04, 0.008, 0.034), "#d9ab48", "#f0cf7c", 0.003)
    grip = smooth([(0.46, 0.11, 0.33), (0.475, 0.11, 0.368), (0.52, 0.11, 0.382), (0.565, 0.11, 0.368), (0.58, 0.11, 0.33)], 5)
    for a, b in zip(grip, grip[1:]):
        s.limb(a, b, 0.0095, 0.0095, "#7a5735")
    s.tube((0.45, 0.42, 0), (0.45, 0.42, 0.2), 0.055, 0.055, "#d58b70", "#e8b09a", 20).tube((0.45, 0.42, 0.2), (0.45, 0.42, 0.235), 0.055, 0.036, "#e8b09a", None, 20).tube((0.45, 0.42, 0.235), (0.45, 0.42, 0.285), 0.04, 0.038, "#4f7a86", "#79a3ab", 20)
    return s

# Where crew.ts puts what the grown-up holds, seen from the left shoulder: its middle, and which way it leans.
def held(middle, lean):
    c = V(middle)
    up, out = V((0, math.sin(lean), math.cos(lean))), V((0, -math.cos(lean), math.sin(lean)))
    return lambda x, y, z=0.0: c + V((x, 0, 0)) + up * y + out * z

def forearm(wrist, elbow, r=0.046):
    s = sleeve([(0.07, 0, -0.03), (0, 0, 0), elbow, V(wrist) - (V(wrist) - V(elbow)).normalized() * r * 0.75], 0.064, r, "#dcb04a")
    return s

def carrying():
    """The grown-up's left arm under the open journal, thumb over the edge of the page."""
    at = held((-0.09, 0.46, -0.165), 0.8)
    w = at(0.035, -0.285, -0.035)
    s = forearm(w, (0.0, 0.02, -0.3))
    parts = [([w, at(0.03, -0.235, -0.04), at(0.022, -0.17, -0.052)], [0.027, 0.034, 0.03])]
    for i in range(4):
        x = 0.052 - i * 0.0215
        parts.append(([at(x, -0.2, -0.046), at(x - 0.002, -0.135, -0.05), at(x - 0.004, -0.085, -0.045)], [0.0135, 0.0115, 0.0095]))
    thumb = [at(0.012, -0.25, -0.03), at(-0.012, -0.224, -0.004), at(-0.018, -0.192, 0.0235), at(-0.013, -0.148, 0.0265)]
    parts.append((thumb, [0.02, 0.0155, 0.0135, 0.0108]))
    n = at(0, 0, 1) - at(0, 0, 0)
    return s.join(fingers(parts, SKIN, nails=[(thumb[-1], thumb[-1] - thumb[-2], n, 0.0108)]))

def phoning():
    """The same arm with the phone in its palm: thumb up one side, fingertips round the other."""
    at = held((0.02, 0.375, -0.09), 0.62)
    w = at(0.0, -0.215, -0.055)
    s = forearm(w, (0.02, -0.01, -0.29))
    parts = [([w, at(0, -0.15, -0.055), at(0.0, -0.07, -0.055)], [0.027, 0.036, 0.034])]
    nails = []
    n = at(0, 0, 1) - at(0, 0, 0)
    for i in range(4):
        y = -0.028 - i * 0.026
        pts = [at(0.02, y - 0.02, -0.05), at(0.078, y - 0.006, -0.038), at(0.094, y, -0.012), at(0.066, y + 0.005, 0.0115)]
        parts.append((pts, [0.0135, 0.0125, 0.0115, 0.0092]))
        nails.append((pts[-1], pts[-1] - pts[-2], n + V((0.1, 0, 0)), 0.0088))
    thumb = [at(-0.02, -0.13, -0.045), at(-0.066, -0.09, -0.028), at(-0.092, -0.04, -0.006), at(-0.074, 0.016, 0.0125)]
    parts.append((thumb, [0.021, 0.0165, 0.014, 0.011]))
    nails.append((thumb[-1], thumb[-1] - thumb[-2], n + V((-0.7, 0, 0)), 0.0108))
    return s.join(fingers(parts, SKIN, nails=nails))
