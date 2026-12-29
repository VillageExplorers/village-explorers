"""The two explorers, and the people they meet. Feet on z = 0, facing +y."""
from kit import *

SKIN, HAIR = "#9a6747", "#3b2a20"
def grownup():
    s = Shape()
    s.ball((0, 0, 0.98), 0.2, "#36503f", "#3f5a49", 2, (1.05, 0.8, 0.75))
    s.tube((0, 0, 0.88), (0, 0, 1.42), 0.235, 0.17, "#d5a43e", "#f0cf7c", 16)
    s.ball((0, 0, 1.42), 0.185, "#eac66b", "#f2d58a", 2, (1.08, 0.82, 0.55))
    s.tube((0, 0, 1.45), (0, 0, 1.56), 0.06, 0.055, SKIN)
    face(s, 1.67, SKIN, 0.135, False, 0.01)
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
    face(s, 1.0, "#b97f5a", 0.118)
    s.ball((0, -0.02, 1.02), 0.127, "#4a2f1f", "#6b4630", 2, (1, 1, 0.95))
    s.tube((0, 0, 1.055), (0, 0, 1.075), 0.225, 0.215, "#e0cb95", "#f6e8bf", 24)
    s.ball((0, 0, 1.08), 0.128, "#eadbae", "#fff6da", 2, (1, 1, 0.82))
    s.tube((0, 0, 1.075), (0, 0, 1.115), 0.131, 0.13, CLAY, None, 20)
    return s


# ---------- anyone else ----------
def bend(s, a, b, r0, r1, colour, end, down=0.1, out=0.0):
    """An arm or a leg from a to b, bent in the middle."""
    a, b = Vector(a), Vector(b)
    m = (a + b) / 2 + Vector((out, 0, -down))
    s.limb(a, m, r0, (r0 + r1) / 2, colour).limb(m, b, (r0 + r1) / 2, r1, colour)
    return s.ball(b + (b - m).normalized() * r1 * 0.9, r1 * 1.12, end, None, 2)

def face(s, z, skin, r=0.135, glasses=False, y=0.0):
    k = r / 0.135
    s.ball((0, y, z), r, skin, None, 3, (0.95, 1, 1.07))
    s.ball((0, y + 0.133 * k, z - 0.012 * k), 0.019 * k, skin, None, 1)
    for x in (-0.05 * k, 0.05 * k):
        s.ball((x, y + 0.121 * k, z + 0.022 * k), 0.0165 * k, "#2a1d16", None, 2, (0.85, 0.5, 1.15))
        s.ball((x * 1.55, y + 0.103 * k, z - 0.03 * k), 0.024 * k, "#d98f76", None, 1, (1, 0.35, 0.7))
        s.ball((x * 2.65, y, z), 0.028 * k, skin, None, 1)
        if glasses:
            for i in range(10):
                a, b = i * math.tau / 10, (i + 1) * math.tau / 10
                s.tube((x + math.cos(a) * 0.034, y + 0.135, z + 0.022 + math.sin(a) * 0.034), (x + math.cos(b) * 0.034, y + 0.135, z + 0.022 + math.sin(b) * 0.034), 0.004, 0.004, "#4a331f", None, 4)
    for i in range(6):
        a, b = math.pi * (1.2 + 0.6 * i / 6), math.pi * (1.2 + 0.6 * (i + 1) / 6)
        p = lambda t: (math.cos(t) * 0.045 * k, y + (0.122 - 0.02 * abs(math.cos(t))) * k, z - 0.018 * k + math.sin(t) * 0.036 * k)
        s.tube(p(a), p(b), 0.0055 * k, 0.0055 * k, "#8a3f2e", None, 5)

def hair(s, z, style, dark, light, r=0.135):
    k = r / 0.135
    if style == "scarf":
        s.ball((0, -0.02 * k, z + 0.012), r * 1.14, dark, light, 3, (1, 1, 1.08))
        s.ball((0, 0.045 * k, z), r * 0.93, light, None, 2)
        return s.tube((0, -0.01, z - 0.17 * k), (0, -0.01, z - 0.04 * k), 0.15 * k, 0.12 * k, dark, light, 14)
    s.ball((0, -0.034 * k, z + 0.034 * k), r * 1.1, dark, light, 3, (1.02, 1, 1), 0.006)
    if style == "bun":
        s.ball((0, -0.06, z + 0.19 * k), 0.075 * k, dark, light, 2)
    if style == "curls":
        for i in range(16):
            a = i * 2.4
            h = 0.02 + 0.15 * (i % 4) / 3
            s.ball((math.cos(a) * 0.12 * k, math.sin(a) * 0.1 * k - 0.045, z + h * k), 0.052 * k, dark, light, 1)
    if style == "long":
        s.ball((0, -0.085, z - 0.1 * k), 0.13 * k, dark, light, 2, (1, 0.62, 1.4))
    if style == "tails":
        for x in (-1, 1):
            s.ball((x * 0.155 * k, -0.04, z - 0.03), 0.06 * k, dark, light, 2, (0.8, 0.8, 1.3))
    return s

def seated(skin, style, tone, top, trouser, shoe, right, left, k=1.0, glasses=False):
    """Someone on a log 0.42 high, facing +y, with their hands at `right` and `left`."""
    s = Shape()
    s.ball((0, 0, 0.55), 0.19, trouser, None, 2, (1.1, 0.95, 0.7))
    s.tube((0, 0, 0.5), (0, 0.03, 1.02), 0.215, 0.165, top[0], top[1], 16)
    s.ball((0, 0.03, 1.02), 0.178, top[1], None, 2, (1.12, 0.85, 0.55))
    s.tube((0, 0.03, 1.05), (0, 0.04, 1.17), 0.058, 0.055, skin)
    for x in (-0.11, 0.11):
        s.limb((x, 0.05, 0.53), (x * 1.25, 0.46, 0.5), 0.094, 0.078, trouser).limb((x * 1.25, 0.46, 0.5), (x * 1.2, 0.5, 0.1), 0.076, 0.06, trouser)
        s.ball((x * 1.2, 0.56, 0.06), 0.085, shoe, None, 2, (0.8, 1.4, 0.65))
    bend(s, (0.2, 0.04, 0.98), right, 0.06, 0.046, top[1], skin, 0.12, 0.06)
    bend(s, (-0.2, 0.04, 0.98), left, 0.06, 0.046, top[1], skin, 0.12, -0.06)
    head = Shape()
    face(head, 0, skin, 0.135 if k > 0.8 else 0.16, glasses)
    hair(head, 0, style, *tone, 0.135 if k > 0.8 else 0.16)
    s.join(head, Matrix.Translation((0, 0.05, 1.27 if k > 0.8 else 1.29)) @ Matrix.Rotation(-0.16, 4, "X"))
    return Shape().join(s, Matrix.Scale(k, 4))

def stick(s, a, b, dog=True):
    a, b = Vector(a), Vector(b)
    s.tube(a - (b - a) * 0.1, b, 0.012, 0.008, "#6c4c2e", "#94704a", 6)
    if dog:
        d = (b - a).normalized()
        s.limb(b - d * 0.17, b - d * 0.02, 0.028, 0.028, "#b5583c", "#cf7a55")
    return s

def round_the_fire():
    """Four people roasting hot dogs. The fire is at the origin; the open side faces -x, to the road."""
    s = Shape()
    def sit(who, a, r=1.75):
        s.join(who, Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0, -r, 0)))
    tip = (0.03, 1.36, 0.72)
    dad = seated("#7a4b33", "short", ("#1e1613", "#3a2a22"), ("#4f7a86", "#79a3ab"), "#4a4f63", "#5b4632", (0.18, 0.44, 0.78), (-0.12, 0.46, 0.76))
    stick(dad, (0.05, 0.46, 0.77), tip)
    girl = seated("#b97f5a", "tails", ("#3b2419", "#6b4630"), ("#d58b70", "#eeb19a"), "#6f8f9a", "#c25f3f", (0.16, 0.46, 0.8), (-0.12, 0.46, 0.78), 0.72)
    stick(girl, (0.05, 0.33, 0.57), (0.02, 1.4, 0.66))
    gran = seated("#e2b591", "bun", ("#b9b3ab", "#ebe6dc"), ("#8a6f93", "#b7a0bd"), "#5d6b52", "#6c4c2e", (0.2, 0.42, 0.82), (-0.2, 0.36, 0.72), 1, True)
    stick(gran, (0.2, 0.42, 0.82), (0.04, 1.32, 0.76))
    mum = seated("#a56f4c", "scarf", ("#c08b2f", "#eac66b"), ("#54805a", "#86b07f"), "#3f5a49", "#5b4632", (0.2, 0.44, 0.92), (-0.2, 0.44, 0.92))
    sit(dad, 2.55)
    sit(girl, 3.35, 1.62)
    sit(gran, 4.25)
    sit(mum, 0.95)
    return s

def campfire():
    s = Shape()
    for i in range(12):
        a = i * math.tau / 12
        s.ball((math.cos(a) * 0.56, math.sin(a) * 0.56, 0.04), 0.13 + 0.02 * (i % 3), "#7d8379", "#bfc4b4", 2, (1, 1, 0.75), 0.01)
    for i in range(5):
        a = i * math.tau / 5
        s.tube((math.cos(a) * 0.42, math.sin(a) * 0.42, 0.05), (math.cos(a + 0.4) * 0.05, math.sin(a + 0.4) * 0.05, 0.48), 0.06, 0.045, "#3f2c1f", "#8a6242", 8)
    s.ball((0, 0, 0.03), 0.36, "#5a2d1c", "#d2682f", 2, (1, 1, 0.25))
    # Logs to sit on, round three sides.
    for a, r, l in ((2.95, 1.75, 1.9), (4.25, 1.75, 1.2), (0.95, 1.75, 1.2)):
        d = Vector((math.cos(a), math.sin(a), 0))
        c = Vector((math.sin(a), -math.cos(a), 0)) * r + Vector((0, 0, 0.21))
        s.tube(c - d * l / 2, c + d * l / 2, 0.21, 0.21, "#6b4e35", "#94704a", 14)
        for e in (-1, 1):
            s.tube(c + d * e * l * 0.5, c + d * e * (l * 0.5 + 0.012), 0.185, 0.185, "#d7b98a", "#e7cfa3", 14)
    s.box((-0.5, 1.95, 0.22), (0.62, 0.42, 0.44), "#8a6644", "#a3825c", 0.03)
    s.ball((-0.62, 1.95, 0.52), 0.1, "#c79a35", HONEY, 2).box((-0.38, 1.92, 0.47), (0.24, 0.2, 0.06), "#fff6e2", None, 0.01)
    return s

def writer():
    """Someone on a stump on the other side of the path, writing in a notebook on their knees."""
    s = seated("#8a5a3d", "curls", ("#231812", "#4a3427"), ("#c2694c", "#e39b80"), "#5b6f86", "#6c4c2e", (0.1, 0.42, 0.72), (-0.2, 0.36, 0.66), 1, True)
    s.tube((0, 0, -0.1), (0, 0, 0.42), 0.27, 0.24, "#6b4e35", "#94704a", 16)
    s.tube((0, 0, 0.42), (0, 0, 0.432), 0.225, 0.225, "#e0c597", None, 16)
    s.tube((0.09, 0.44, 0.66), (0.14, 0.4, 0.86), 0.009, 0.011, HONEY, CLAY, 6)
    # A satchel and a flask beside them.
    s.box((0.52, 0.1, 0.17), (0.36, 0.18, 0.32), "#5c7a58", "#86a57d", 0.05).tube((0.45, 0.42, 0), (0.45, 0.42, 0.26), 0.055, 0.05, "#d58b70", "#e8b09a", 12)
    return s

def carrying():
    """The grown-up's free arm, held out to look at what is in the hand."""
    s = Shape()
    s.limb((0, 0, 0), (-0.05, 0.03, -0.29), 0.062, 0.055, "#dcb04a", "#dcb04a").limb((-0.05, 0.03, -0.29), (0.06, 0.29, -0.21), 0.054, 0.044, "#e3b850", "#e3b850")
    return s.ball((0.075, 0.325, -0.205), 0.05, SKIN, None, 2)
