"""Trees, grass and flowers."""
from kit import *

def far_crown(s, blobs, dark, light):
    """Foliage as one lumpy, sculpted shape, for trees seen from a distance."""
    c = Shape().of("foliage")
    for x, y, z, r in blobs:
        c.ball((x, y, z), r, dark, light, 3, (1, 1, 0.86))
    lumps = lambda p, n: 0.1 * math.sin(p.x * 6.1 + 2 * math.sin(p.z * 3.7)) * math.sin(p.y * 6.7 + p.z * 2.1) * math.sin(p.z * 6.3 + p.x) + 0.05 * math.sin(p.x * 13 + p.z * 9) * math.sin(p.y * 12 - p.z * 7)
    s.join(c.fused(0.15, 1, 1500, lumps))

def oak():
    s = Shape()
    s.tube((0, 0, -0.3), (0.05, 0, 1.7), 0.26, 0.16, BARK, "#7d5d40")
    s.tube((0, 0, 1.3), (0.75, 0.1, 2.5), 0.12, 0.07, BARK).tube((0, 0, 1.2), (-0.7, -0.1, 2.4), 0.12, 0.07, BARK)
    far_crown(s, [(0, 0, 3.3, 1.15), (1.05, 0.1, 2.75, 0.86), (-1.05, -0.1, 2.7, 0.88), (0.35, 0.75, 2.75, 0.8), (-0.3, -0.75, 2.8, 0.82), (0.55, -0.2, 3.95, 0.72), (-0.5, 0.2, 3.85, 0.7)], "#5b8a4b", "#a9d07d")
    return s

def roundtree():
    s = Shape()
    s.tube((0, 0, -0.3), (0, 0, 1.5), 0.15, 0.1, BARK, "#7d5d40", 8)
    far_crown(s, [(0, 0, 2.35, 0.95), (0.5, 0.1, 1.85, 0.62), (-0.52, 0, 1.9, 0.62), (0.05, -0.5, 1.95, 0.6)], "#6b9a55", "#bcdc8e")
    return s

def pine():
    """Seven skirts of boughs with ragged hems."""
    s = Shape()
    s.tube((0, 0, -0.3), (0, 0, 0.8), 0.15, 0.12, BARK, None, 8)
    dark, light = lin("#3a6943"), lin("#86b66f")
    for t in range(7):
        k = t / 6
        z, r, h, n = 0.5 + 2.65 * k, 1.16 * (1 - k) ** 0.9 + 0.2, 0.95 - 0.1 * k, 11 - t // 2
        top = len(s.v)
        s.v.append((0, 0, z + h))
        s.c.append(mix(dark, light, 0.45 + 0.4 * k))
        s.m.append(KINDS.index("foliage"))
        for i in range(n * 2):
            a = i * math.pi / n + t * 0.5
            q = r * (1.08 if i % 2 else 0.72)
            s.v.append((math.cos(a) * q, math.sin(a) * q, z - (0.1 if i % 2 else -0.12)))
            s.c.append(mix(dark, light, 0.62 if i % 2 else 0.05))
            s.m.append(KINDS.index("foliage"))
        for i in range(n * 2):
            s.f.append([top, top + 1 + i, top + 1 + (i + 1) % (n * 2)])
            s.s.append(True)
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


# ---------- the same trees up close: bark, branches and leaves ----------
def trunk(parts, r):
    """Trunk, roots and branches grown together, with furrowed bark."""
    t = Shape().of("bark")
    for pts, r0, r1 in parts:
        limbs(t, pts, r0, r1, "#5d4430", "#7d5d40", 9)
    roots(t, r)
    def furrow(p, n):
        a = math.atan2(n.y, n.x)
        return (0.02 * math.sin(a * 9 + 2.2 * math.sin(p.z * 5)) + 0.01 * math.sin(a * 17 + p.z * 7)) * min(1, r * 4) * (1 if abs(n.z) < 0.8 else 0)
    return t.fused(0.035 if r > 0.2 else 0.026, 1, 1900, furrow)

def limbs(s, pts, r0, r1, lo, hi=None, seg=9):
    n = len(pts) - 1
    for i in range(n):
        a, b = r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n
        s.tube(pts[i], pts[i + 1], a, b, lo, hi or lo, seg)
        s.ball(pts[i + 1], b * 1.0, hi or lo, None, 1)

def roots(s, r, n=6):
    for i in range(n):
        a = i * math.tau / n + 0.3
        s.tube((math.cos(a) * r * 2.3, math.sin(a) * r * 2.3, -0.12), (math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, 0.42), r * 0.32, r * 0.3, "#56402c", "#77593c", 6)

def crown(s, blobs, dark, mid, light, leaf=0.5, dense=150):
    first = len(s.v)
    for x, y, z, r in blobs:
        s.of("foliage").ball((x, y, z), r * 0.8, dark, dark, 2, (1, 1, 0.86), 0.05)
        s.leaves((x, y, z), r, int(dense * r * r), leaf, dark, light, (1, 1, 0.86))
    s.kind = None
    # Darker where one cushion of leaves meets the next, and underneath.
    low, high = min(b[2] - b[3] for b in blobs), max(b[2] + b[3] for b in blobs)
    for i in range(first, len(s.v)):
        p, deep = Vector(s.v[i]), 0.0
        inside = sorted(((p - Vector(b[:3])).length / b[3] for b in blobs))
        if len(inside) > 1:
            deep = max(0.0, 1.12 - inside[1]) * 1.5
        s.c[i] = s.c[i] * (1 - 0.6 * min(1, deep)) * (0.72 + 0.36 * (p.z - low) / (high - low))

OAK = [(0, 0, 3.35, 1.18), (1.12, 0.1, 2.8, 0.9), (-1.1, -0.1, 2.75, 0.92), (0.38, 0.85, 2.8, 0.84), (-0.3, -0.85, 2.85, 0.86), (0.6, -0.25, 4.02, 0.78), (-0.55, 0.25, 3.95, 0.76)]
def oak_near():
    s = trunk([([(0, 0, -0.3), (0.05, 0.02, 0.6), (-0.02, 0.05, 1.25), (0.05, 0, 1.8)], 0.28, 0.17), ([(0, 0, 1.3), (0.45, 0.05, 1.95), (0.95, 0.1, 2.5)], 0.12, 0.05),
               ([(0, 0, 1.2), (-0.4, -0.05, 1.85), (-0.9, -0.1, 2.45)], 0.12, 0.05), ([(0, 0, 1.55), (0.15, 0.4, 2.1), (0.3, 0.75, 2.55)], 0.12, 0.05), ([(0, 0, 1.6), (-0.1, -0.4, 2.2), (-0.25, -0.75, 2.6)], 0.12, 0.05)], 0.27).shaded(0.5)
    crown(s, OAK, "#3f6b38", "#5f9049", "#b4da84", 0.56, 150)
    return s

def roundtree_near():
    s = trunk([([(0, 0, -0.3), (0.03, 0, 0.6), (-0.02, 0.02, 1.1), (0, 0, 1.6)], 0.17, 0.1), ([(0, 0, 1.1), (0.25, 0.05, 1.5), (0.45, 0.1, 1.8)], 0.07, 0.04)], 0.16).shaded(0.4)
    crown(s, [(0, 0, 2.4, 0.98), (0.55, 0.12, 1.9, 0.66), (-0.56, 0, 1.95, 0.66), (0.05, -0.55, 2.0, 0.64), (-0.05, 0.5, 2.05, 0.6)], "#4d7d3f", "#76a659", "#cbe79b", 0.44, 210)
    return s

def pine_near():
    s = Shape()
    s.join(trunk([([(0, 0, -0.3), (0, 0, 0.5), (0, 0, 3.4)], 0.16, 0.03)], 0.13))
    tiers = 11
    dark, light = lin("#2c5638"), lin("#7fb36c")
    for t in range(tiers):
        k = t / (tiers - 1)
        z, r = 0.55 + 2.9 * k, 1.22 * (1 - k) ** 0.85 + 0.12
        n = 12 - t // 3
        for i in range(n):
            # One drooping bough: a ridge with its needles falling away on both sides.
            a = i * math.tau / n + t * 0.37
            out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            l, w = r * random.uniform(0.9, 1.12), 0.36 * r + 0.1
            rows = [(0.02, 1.0, 0.3), (0.4, 1.0, 0.17), (0.75, 1.0, -0.02), (1.08, 1.0, -0.2)]
            base = len(s.v)
            for d, ww, h in rows:
                for q, dz in ((-1, -0.1), (0, 0), (1, -0.1)):
                    p = out * l * d + side * q * w * ww + Vector((0, 0, z + h * (0.5 + r * 0.6) + dz * ww))
                    s.n[len(s.v)] = (out * 0.75 + side * q * 0.45 + Vector((0, 0, 0.6))).normalized()[:]
                    s.uv[len(s.v)] = ((1.5 + q * 0.48) / 4, 0.01 + 0.98 * (d - 0.02) / 1.06)
                    s.m.append(KINDS.index("foliage"))
                    s.v.append(p[:])
                    s.c.append(mix(dark, light, 0.12 + 0.62 * d + 0.18 * k + random.uniform(-0.05, 0.05)))
            for j in range(3):
                for q in range(2):
                    e = base + j * 3 + q
                    s.f.append([e, e + 3, e + 4, e + 1])
                    s.s.append(True)
    return s

def grass():
    """A clump of grass: three crossing cards."""
    s = Shape()
    lo, hi = lin("#5f9046"), lin("#cbe597")
    for i in range(3):
        a = i * math.tau / 3 + 0.4
        q = euler((math.pi / 2 - 0.16, 0, a)).to_3x3()
        s.card(Vector((math.sin(a) * 0.05, -math.cos(a) * 0.05, -0.03)), q, 0.5, 0.36 - 0.05 * i, 2, lo, hi, lambda v, x: (0.12 * v.x, 0.12 * v.y, 0.99))
    return s

def bush():
    s = Shape()
    crown(s, [(0, 0, 0.42, 0.55), (0.5, 0.1, 0.32, 0.42), (-0.46, -0.05, 0.34, 0.44)], "#41703a", "#66964f", "#b9da88", 0.32, 260)
    for i in range(9):
        a = i * 2.4
        s.ball((math.cos(a) * 0.5, math.sin(a) * 0.4, 0.55 + 0.22 * math.sin(i * 1.9)), 0.05, ("#f0b9a2", "#fff8e6", CLAY)[i % 3], None, 1)
    return s

def rock():
    s = Shape().of("stone")
    for x, y, z, r in ((0, 0, 0.1, 0.42), (0.42, 0.1, 0.04, 0.26), (-0.3, -0.25, 0.02, 0.2)):
        s.ball((x, y, z), r, "#8c9488", "#cfd3c2", 3, (1.1, 0.9, 0.66), 0, (0.2, 0.1, x))
    # Worn flat on some sides, cracked on others.
    chip = lambda p, n: 0.035 * math.sin(p.x * 9 + 3 * p.z) * math.sin(p.y * 10 + 1) + 0.02 * (round(math.sin(p.x * 13 + p.y * 7) * 1.5) / 1.5) - 0.02 * (abs(math.sin(p.x * 7 - p.y * 5 + p.z * 9)) < 0.12)
    return s.fused(0.032, 1, 1100, chip)

def mushroom():
    s = Shape()
    for x, y, k in ((0, 0, 1), (0.17, 0.07, 0.65)):
        s.tube((x, y, -0.02), (x, y, 0.16 * k), 0.035 * k, 0.026 * k, "#f3e6c8", "#fff8e6", 8)
        s.ball((x, y, 0.16 * k), 0.11 * k, "#c06c50", "#df9076", 2, (1, 1, 0.62))
        for a in range(4):
            s.ball((x + math.cos(a * 1.7) * 0.065 * k, y + math.sin(a * 1.7) * 0.065 * k, 0.21 * k), 0.018 * k, "#fff8e6", None, 1)
    return s

def sheep():
    s = Shape()
    s.ball((0, 0, 0.55), 0.34, "#e0d9c6", "#fffaf0", 2, (0.85, 1.25, 0.85), 0.03)
    for i in range(12):
        a = i * 2.4
        s.ball((math.cos(a) * 0.2, math.sin(a) * 0.34, 0.6 + 0.16 * math.sin(i)), 0.15, "#ece5d3", "#fffdf6", 1)
    s.ball((0, 0.5, 0.68), 0.12, "#4a4038", "#5f5348", 2, (0.85, 1.25, 1))
    for x in (-0.14, 0.14):
        for y in (-0.22, 0.22):
            s.tube((x, y, 0), (x, y, 0.35), 0.035, 0.04, "#4a4038", None, 6)
    return s
