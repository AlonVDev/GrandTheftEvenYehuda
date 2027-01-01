"""Parts of a shopping street: roller shutters, awnings, glazed fronts, goods on the pavement, railings, sign posts. Used by hadassim.py.
A part that stands along a front has its front on its right: one that faces north runs from east to west. Small things are cloth, which is drawn from both sides and is not solid."""
import math

import numpy as np
from yardparts import tone


def quad(a, b, c, d):
    return [(a, b, c), (a, c, d)]


def spot(k, u, v, up):
    return (*k.point(u, v), k.z + up)


def panel(k, u, v, lo, hi, w, color, surface="cloth"):
    """A thin upright sheet along the direction of the part."""
    k.triangles(surface, color, quad(*(spot(k, a, v, z) for a, z in ((u - w / 2, lo), (u + w / 2, lo), (u + w / 2, hi), (u - w / 2, hi)))))


def fan(k, pts, color):
    k.triangles("cloth", color, [(pts[0], pts[i], pts[i + 1]) for i in range(1, len(pts) - 1)])


def shutter(k, x, y, deg, wide, high, up=0, color="#a9aaa8", hood="#8f908d"):
    """A closed roller shutter: rounded slats between two rails, its box above it."""
    k.at(x, y, deg)
    n = round(high / 0.13)
    for i in range(n):
        lo, rise = up + high * i / n, high / n
        a, b, c = [], [], []
        for u in (-wide / 2, wide / 2):
            a.append(spot(k, u, -0.02, lo))
            b.append(spot(k, u, -0.065, lo + rise * 0.5))
            c.append(spot(k, u, -0.02, lo + rise))
        k.triangles("cloth", color, quad(a[0], a[1], b[1], b[0]))
        k.triangles("cloth", tone(color, 1.12), quad(b[0], b[1], c[1], c[0]))
    k.box("paint", 0, 0.03, up, wide, 0.06, high, tone(color, 0.8))
    for u in (-wide / 2, wide / 2):
        k.box("paint", u, -0.04, up, 0.1, 0.12, high, hood)
    k.box("paint", 0, -0.12, up + high, wide + 0.2, 0.34, 0.36, hood)


def awning(k, x, y, deg, wide, out, high, low, color, stripes=None, drop=0.28, scallop=False):
    """Cloth that falls from a wall to its front edge, with a strip that hangs from that edge in one colour or two."""
    k.at(x, y, deg)
    k.triangles("cloth", color, quad(*(spot(k, u, v, z) for u, v, z in ((-wide / 2, 0, high), (wide / 2, 0, high), (wide / 2, -out, low), (-wide / 2, -out, low)))))
    for u in (-wide / 2, wide / 2):
        k.triangles("cloth", tone(color, 0.85), [(spot(k, u, 0, high), spot(k, u, -out, low), spot(k, u, 0, low))])
        k.box("paint", u, -out / 2, low - 0.03, 0.04, out, 0.04, "#d9d9d4")
    k.box("paint", 0, -out, low - 0.04, wide, 0.05, 0.06, "#e2e2dc")
    each = 0.24
    n = max(1, round(wide / each))
    for c, shade in enumerate(stripes or [tone(color, 0.94)] * 2):
        tris = []
        for i in range(c, n, 2):
            a, b = -wide / 2 + wide * i / n, -wide / 2 + wide * (i + 1) / n
            tris += quad(spot(k, a, -out - 0.03, low), spot(k, b, -out - 0.03, low), spot(k, b, -out - 0.03, low - drop), spot(k, a, -out - 0.03, low - drop))
            if scallop:
                tris.append((spot(k, a, -out - 0.03, low - drop), spot(k, b, -out - 0.03, low - drop), spot(k, (a + b) / 2, -out - 0.03, low - drop - 0.1)))
        k.triangles("cloth", shade, tris)


def slats(k, x, y, deg, wide, low, high, color, pitch=0.14, thick=0.07):
    """Cladding of level boards, no two of the same tone."""
    k.at(x, y, deg)
    n = max(1, round((high - low) / pitch))
    k.box("paint", 0, 0, low, wide, thick * 0.6, high - low, tone(color, 0.42))
    for i in range(n):
        panel(k, 0, -thick / 2 - 0.012, low + (high - low) * (i + 0.06) / n, low + (high - low) * (i + 0.94) / n, wide, tone(color, 0.9 + 0.2 * (i * 7 % 5) / 4))


def frame(k, x, y, deg, wide, low, high, panes, color="#eeeeea", thick=0.07, mids=()):
    """The bars of a glazed front: posts between the panes, a rail below, one above and any between."""
    k.at(x, y, deg)
    for i in range(panes + 1):
        k.box("paint", -wide / 2 + wide * i / panes, 0, low, thick, thick * 1.3, high - low, color)
    for up in (low, high - thick, *mids):
        k.box("paint", 0, 0, up, wide, thick * 1.3, thick, color)


def post(k, x, y, deg, wide, high, up, color, rim="#e8e8e4", tilt=0, pole="#9da1a3", back=None):
    """A flat board on a steel post; `tilt` turns the board about the post."""
    k.at(x, y, deg)
    k.box("paint", 0, 0.05, -0.2, 0.07, 0.07, up + high + 0.2, pole)
    k.box("paint", 0, 0, up, wide, 0.025, high, rim)
    panel(k, 0, -0.016, up + 0.03, up + high - 0.03, wide - 0.06, color)
    if back:
        k.box("paint", 0, 0, up - 0.3, wide * 0.92, 0.025, 0.24, back)


def chair(k, u, up, size, color="#f4f6f8", v=-0.022):
    """The wheelchair of a disabled bay, from a few strokes: size is its height."""
    s = size / 10
    p = lambda a, b: spot(k, u + a * s, v, up + b * s)
    def line(a, b, w):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        nx, ny = -dy / l * w / 2, dx / l * w / 2
        k.triangles("cloth", color, quad(p(a[0] + nx, a[1] + ny), p(b[0] + nx, b[1] + ny), p(b[0] - nx, b[1] - ny), p(a[0] - nx, a[1] - ny)))
    for a in range(-150, 60, 30):
        q = [(0.1 + 2.9 * math.cos(math.radians(d)), 2.9 + 2.9 * math.sin(math.radians(d))) for d in (a, a + 31)]
        line(*q, 0.8)
    fan(k, [p(-0.6 + 0.9 * math.cos(t), 9 + 0.9 * math.sin(t)) for t in np.arange(8) * math.pi / 4], color)
    for a, b in (((-0.6, 8), (-0.3, 4.2)), ((-0.3, 4.4), (2.6, 4.4)), ((2.5, 4.6), (3.7, 1.2)), ((3.5, 1.3), (4.5, 1.7)), ((-0.5, 6.3), (2.2, 6.3))):
        line(a, b, 1)


def access(k, x, y, deg, size=0.6, up=1.75, on_wall=False, plate=True):
    """The blue board with the wheelchair, on a post or on a wall."""
    if on_wall:
        k.at(x, y, deg)
        k.box("paint", 0, 0, up, size, 0.03, size, "#eef0f2")
        panel(k, 0, -0.018, up + 0.02, up + size - 0.02, size - 0.04, "#2b53a8")
    else:
        post(k, x, y, deg, size, size * 1.15, up, "#2559b8", back="#3a3560" if plate else None)
    chair(k, -0.04 * size, up + size * 0.1, size * 0.8)


def parasol(k, x, y, high=2.5, color="#b9ae96"):
    """A closed parasol in its round plate, with a block on it."""
    k.at(x, y, 0)
    for i in range(4):
        k.box("paint", 0, 0, 0, 1.0, 0.42, 0.06, "#3a3b3c", turn=i * math.pi / 4)
    k.box("paint", 0.18, -0.1, 0.06, 0.4, 0.2, 0.2, "#a8a69e")
    k.box("paint", 0, 0, 0, 0.05, 0.05, high, "#77797a")
    rows = ((0.72, 0.15), (1.1, 0.16), (1.35, 0.1), (1.9, 0.14), (high, 0.03))
    for (a, r), (b, q) in zip(rows, rows[1:]):
        for i in range(8):
            t, w = i * math.pi / 4, (i + 1) * math.pi / 4
            f, g = (0.8, 1.15) if i % 2 else (1.15, 0.8)
            pt = lambda ang, rad, up: spot(k, rad * math.cos(ang), rad * math.sin(ang), up)
            k.triangles("cloth", tone(color, 0.82 + 0.3 * (i % 2)), quad(pt(t, r * f, a), pt(w, r * g, a), pt(w, q * g, b), pt(t, q * f, b)))


def ball(k, u, v, up, r, color):
    """A fruit, as far as it shows over the edge of its crate: four faces."""
    top = spot(k, u, v, up + r)
    ring = [spot(k, u + r * math.cos(t), v + r * math.sin(t), up) for t in (0.4, 1.97, 3.54, 5.11)]
    k.triangles("goods", color, [(a, b, top) for a, b in zip(ring, ring[1:] + ring[:1])])


def stall(k, x, y, deg, colors, rows=2, low=0.45, high=0.85, crate="#3a4a3c"):
    """Crates of fruit on a sloping stand, one colour a crate; the low side is on the right."""
    k.at(x, y, deg)
    wide, deep = 0.56, 0.42
    n, rnd = math.ceil(len(colors) / rows), np.random.default_rng(int(x * 100) * 7919 + int(y * 100))
    k.box("paint", 0, 0, 0, n * wide, rows * deep, low - 0.06, "#5b4330")
    for i, c in enumerate(colors):
        row, u = i // n, (i % n - (n - 1) / 2) * wide
        v, up = (row - (rows - 1) / 2) * deep, low + (high - low) * row / max(1, rows - 1)
        k.box("paint", u, v, low - 0.06, wide - 0.03, deep - 0.03, up + 0.1 - low + 0.06, crate)
        for a in range(4):
            for b in range(3):
                ball(k, u + (a - 1.5) * 0.12 + rnd.normal(0, 0.012), v + (b - 1) * 0.12 + rnd.normal(0, 0.012), up + 0.14 + 0.03 * rnd.random(), 0.065, tone(c, 0.88 + 0.24 * rnd.random()))


def baskets(k, x, y, deg, n, color="#1e2023", rim="#e0315f", size=0.42, high=0.42):
    """Shopping baskets pushed into each other, the handle of the last one up."""
    k.at(x, y, deg)
    for i in range(n):
        up, w = i * 0.1, size
        k.box("paint", 0, 0, up, w * 0.86, w * 0.7, high - 0.05, tone(color, 1 + 0.15 * (i % 2)))
        k.box("paint", 0, 0, up + high - 0.05, w, w * 0.82, 0.035, rim)
    top = (n - 1) * 0.1 + high
    for u in (-size * 0.4, size * 0.4):
        k.box("paint", u, size * 0.4, top - 0.05, 0.03, 0.03, 0.42, color)
    k.box("paint", 0, size * 0.4, top + 0.36, size * 0.86, 0.035, 0.04, color)


def trolleys(k, x, y, deg, n=3, color="#b9bdc0", grip="#c62f2f"):
    """A row of shopping trolleys pushed together: wire baskets, a grip and four wheels each."""
    for i in range(n):
        k.at(x, y, deg)
        u = i * 0.3
        corner = lambda s, t, up: spot(k, u + s, t, up)
        for t in (-0.27, 0.27):
            for j in range(4):
                up = 0.52 + 0.15 * j
                k.triangles("goods", color, quad(corner(-0.4 + 0.05 * (3 - j) / 3, t, up), corner(0.42, t, up), corner(0.42, t, up + 0.018), corner(-0.4 + 0.05 * (3 - j) / 3, t, up + 0.018)))
            for j in range(8):
                a = -0.38 + 0.11 * j
                k.triangles("goods", color, quad(corner(a, t, 0.52), corner(a + 0.014, t, 0.52), corner(a + 0.014, t, 0.98), corner(a, t, 0.98)))
            for a in (-0.34, 0.34):
                k.box("paint", u + a, t, 0, 0.05, 0.035, 0.1, "#2a2b2c")
            k.box("paint", u, t, 0.1, 0.8, 0.025, 0.03, color)
            k.box("paint", u + 0.38, t, 0.1, 0.025, 0.025, 0.95, color)
        k.triangles("goods", color, quad(corner(-0.38, -0.27, 0.53), corner(0.42, -0.27, 0.53), corner(0.42, 0.27, 0.53), corner(-0.38, 0.27, 0.53)))
        k.box("paint", u + 0.44, 0, 1.03, 0.035, 0.58, 0.035, grip)


def rack(k, x, y, deg, wide, high, colors, rows=6, body="#6d6f70"):
    """A wire stand full of packs: each has a colour and a white label."""
    k.at(x, y, deg)
    rnd = np.random.default_rng(int(x * 100) * 7919 + int(y * 100))
    for u in (-wide / 2, wide / 2):
        k.box("paint", u, 0, 0, 0.04, 0.34, high, body)
    n = max(2, round(wide / 0.2))
    for j in range(rows):
        up, h = 0.15 + (high - 0.3) * j / rows, (high - 0.3) / rows
        k.box("paint", 0, 0, up - 0.02, wide, 0.34, 0.02, body)
        for i in range(n):
            u, w, c = -wide / 2 + wide * (i + 0.5) / n, wide / n - 0.03, colors[int(rnd.integers(len(colors)))]
            shade = tone(c, 0.9 + 0.2 * rnd.random())
            for side in (-0.12, 0.14):   # only its two faces: hundreds of whole boxes are too much for a phone
                panel(k, u, side, up, up + h * 0.8, w, shade, "goods")
            panel(k, u, -0.124, up + h * 0.3, up + h * 0.55, w * 0.7, "#f2f1ec", "goods")


def buckets(k, x, y, deg, cols, rows, color="#eceae4", size=0.3):
    """Plastic buckets, each layer on the lids of the one below."""
    k.at(x, y, deg)
    rnd = np.random.default_rng(int(x * 100) * 7919 + int(y * 100))
    for i in range(cols):
        for j in range(rows - int(rnd.integers(2))):
            u, up = (i - (cols - 1) / 2) * size * 1.02, j * size * 0.98
            k.box("paint", u, 0, up, size * 0.84, size * 0.84, size * 0.9, tone(color, 0.95 + 0.08 * rnd.random()))
            k.box("paint", u, 0, up + size * 0.9, size * 0.9, size * 0.9, 0.02, ("#8d7ac0", "#f4f3ee", "#f4f3ee")[int(rnd.integers(3))])
            panel(k, u, -size * 0.44, up + size * 0.2, up + size * 0.65, size * 0.5, "#b9c3c9", "goods")


def dumpster(k, x, y, deg, color="#3f7a45", long=1.3, wide=0.95):
    """A large rubbish container on wheels, wider at its top, with a lid of two slopes."""
    k.at(x, y, deg)
    p = lambda u, v, up: spot(k, u * long / 2, v * wide / 2, up)
    low = [p(a * 0.86, b * 0.8, 0.2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    high = [p(a, b, 1.12) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    k.triangles("paint", color, [t for i in range(4) for t in quad(low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i])])
    for u in np.linspace(-0.75, 0.75, 6):
        k.box("paint", u * long / 2, -wide * 0.46, 0.35, 0.05, 0.05, 0.7, tone(color, 1.1))
    k.box("paint", 0, 0, 1.1, long + 0.1, wide + 0.06, 0.06, tone(color, 0.85))
    ridge = [p(-1.02, 0.1, 1.34), p(1.02, 0.1, 1.34)]
    a, b, c, d = (p(u, v, 1.16) for u, v in ((-1.02, -1.02), (1.02, -1.02), (1.02, 1.02), (-1.02, 1.02)))
    k.triangles("paint", tone(color, 1.05), [*quad(a, b, ridge[1], ridge[0]), *quad(c, d, ridge[0], ridge[1]), (b, c, ridge[1]), (d, a, ridge[0])])
    for u in (-0.72, 0.72):
        for v in (-0.6, 0.6):
            k.box("paint", u * long / 2, v * wide / 2, 0, 0.16, 0.06, 0.2, "#1d1e1f")


def bell(k, x, y, high=1.75, radius=0.72, color="#4c8a7c", dark=0.45):
    """A recycling container as a dome, with its round mouth."""
    k.at(x, y, 0)
    n, rows = 12, [(1, 0), (1.02, 0.45), (0.96, 0.7), (0.78, 0.88), (0.45, 0.97), (0.12, 1)]
    at = lambda i, r, h: spot(k, radius * r * math.cos(i * 2 * math.pi / n), radius * r * math.sin(i * 2 * math.pi / n), high * h)
    for j, ((r, h), (q, g)) in enumerate(zip(rows, rows[1:])):
        k.triangles("paint", tone(color, 1 - 0.05 * j), [t for i in range(n) for t in quad(at(i, r, h), at(i + 1, r, h), at(i + 1, q, g), at(i, q, g))])
    k.triangles("paint", color, [(at(i, 0.12, 1), at(i + 1, 0.12, 1), spot(k, 0, 0, high * 1.02)) for i in range(n)])
    for deg in (-90, 90):
        k.at(x, y, deg + 90)
        fan(k, [spot(k, 0.2 * math.cos(t), -radius * 0.99, high * 0.72 + 0.16 * math.sin(t)) for t in np.arange(8) * math.pi / 4], "#15181a")
    k.at(x, y, 0)
    k.box("paint", 0, 0, high, 0.14, 0.14, 0.12, tone(color, dark))


def tarp(k, pts, color="#2f62b5"):
    """A sheet tied at its corners (x, y, height over the ground) that hangs in the middle."""
    c = [np.array([x, y, k.ground(x, y) + up]) for x, y, up in pts]
    n, tris = 6, []
    at = lambda i, j: tuple(c[0] * (1 - i / n) * (1 - j / n) + c[1] * (i / n) * (1 - j / n) + c[2] * (i / n) * (j / n) + c[3] * (1 - i / n) * (j / n) - np.array([0, 0, 0.55 * math.sin(math.pi * i / n) * math.sin(math.pi * j / n)]))
    for i in range(n):
        for j in range(n):
            tris += quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
    k.triangles("cloth", color, tris)


def ribs(k, x, y, deg, wide, deep, high, low, color="#9a9793", pitch=0.3):
    """A roof of corrugated sheets that falls to its right, its edge in waves."""
    k.at(x, y, deg)
    n = round(wide / pitch)
    for i in range(n):
        a, m, b = (-wide / 2 + wide * (i + t) / n for t in (0, 0.5, 1))
        for (s, su), (t, tu), shade in (((a, 0), (m, 0.07), 1.06), ((m, 0.07), (b, 0), 0.86)):
            k.triangles("cloth", tone(color, shade), quad(spot(k, s, 0, high + su), spot(k, s, -deep, low + su), spot(k, t, -deep, low + tu), spot(k, t, 0, high + tu)))


def oval(k, x, y, deg, rx, rz, up, color, rim="#4a4740"):
    """An oval board, the same on both sides."""
    k.at(x, y, deg)
    n = 20
    at = lambda i, s, v: spot(k, rx * s * math.cos(2 * math.pi * i / n), v, up + rz * s * math.sin(2 * math.pi * i / n))
    for v in (-0.05, 0.05):
        fan(k, [at(i, 1, v) for i in range(n)], color)
        for i in range(n):
            k.triangles("cloth", rim, quad(at(i, 0.95, v * 1.06), at(i + 1, 0.95, v * 1.06), at(i + 1, 0.91, v * 1.06), at(i, 0.91, v * 1.06)))
    k.triangles("cloth", tone(color, 0.8), [t for i in range(n) for t in quad(at(i, 1, -0.05), at(i + 1, 1, -0.05), at(i + 1, 1, 0.05), at(i, 1, 0.05))])


def shape(k, x, y, deg, up, size, color, pts, v=0):
    """Any flat outline that looks to the right, its points in parts of `size`; it is filled from its first point."""
    k.at(x, y, deg)
    fan(k, [spot(k, a * size, v, up + b * size) for a, b in pts], color)


def disc(k, x, y, deg, up, radius, color, v=-0.01):
    k.at(x, y, deg)
    fan(k, [spot(k, radius * math.cos(t), v, up + radius * math.sin(t)) for t in np.arange(16) * math.pi / 8], color)


def sheet(k, x, y, deg, wide, low, high, color, v=0):
    """A flat poster or a pane, drawn from both sides and not solid."""
    k.at(x, y, deg)
    panel(k, 0, v, low, high, wide, color)


def checks(k, x, y, deg, wide, low, high, cols, color, back, rows=None, v=-0.02):
    """Small bricks with pale joints on a pillar: `back` is the colour of the joints."""
    k.at(x, y, deg)
    rows = rows or round((high - low) / 0.085)
    k.box("paint", 0, 0.1, low, wide, 0.24, high - low, back)
    tris = []
    for j in range(rows):
        lo, hi = low + (high - low) * (j + 0.07) / rows, low + (high - low) * (j + 0.93) / rows
        edge = [-wide / 2, *(-wide / 2 + wide * (i + 0.5 * (j % 2)) / cols for i in range(1 - j % 2, cols + (j % 2))), wide / 2]
        for a, b in zip(edge, edge[1:]):
            if b - a > 0.03:
                tris += quad(*(spot(k, u, v - 0.004, z) for u, z in ((a + 0.007, lo), (b - 0.007, lo), (b - 0.007, hi), (a + 0.007, hi))))
    k.triangles("cloth", color, tris)


def pickets(k, pts, high, color, each=0.13):
    """A low fence of upright boards."""
    for x, y, l, deg in k.line(pts, 1.4):
        k.at(x, y, deg)
        n = max(1, round(l / each))
        for i in range(n):
            k.box("paint", -l / 2 + l * (i + 0.5) / n, 0, 0.02, l / n - 0.015, 0.025, high * (0.97 + 0.06 * (i * 5 % 4) / 3), tone(color, 0.9 + 0.2 * (i * 7 % 5) / 4))
        for up in (0.2, high - 0.25):
            k.box("paint", 0, 0.03, up, l, 0.03, 0.08, tone(color, 0.8))


def planks(k, pts, high, count, color, thick=0.06, post=0.12):
    """A fence of level boards on posts, with open gaps."""
    for x, y, l, deg in k.line(pts, 1.9):
        k.at(x, y, deg)
        for u in (-l / 2, l / 2):
            k.box("paint", u, 0, -0.1, post, post, high + 0.1, tone(color, 0.9))
        tall = high / count * 0.62
        for i in range(count):
            k.box("paint", 0, -0.05, high * (i + 1) / count - tall, l, thick, tall, tone(color, 0.94 + 0.1 * (i % 2)))


def leaves(k, x, y, deg, long, wide, high, color="#3f5f33", up=0):
    """A block of clipped or plastic leaves."""
    k.at(x, y, deg)
    k.box("hedge", 0, 0, up, long, wide, high, color)


def rubble(k, x, y, radius, n, color="#9a6a58"):
    """Paving stones thrown on a heap."""
    rnd = np.random.default_rng(int(x * 100) * 7919 + int(y * 100))
    for _ in range(n):
        r, t = radius * math.sqrt(rnd.random()), rnd.random() * 2 * math.pi
        k.at(x + r * math.cos(t), y + r * math.sin(t), rnd.random() * 180)
        k.box("paint", 0, 0, max(0, 0.22 * (1 - r / radius)) * rnd.random() * 1.6, 0.21, 0.11, 0.07, tone(color, 0.8 + 0.4 * rnd.random()))


def lattice(k, x, y, high, size=0.7, color="#8f979b"):
    """Four steel legs with crossed bars between them, arms for the wires and a transformer, as on the street's corner."""
    k.at(x, y, 0)
    half = lambda up: size / 2 * (1 - 0.45 * up / high)
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        for i in range(4):
            lo, hi = high * i / 4, high * (i + 1) / 4
            k.box("paint", a * half((lo + hi) / 2), b * half((lo + hi) / 2), lo - (0.3 if i == 0 else 0), 0.07, 0.07, hi - lo + (0.3 if i == 0 else 0), color)
    rows = round(high / 0.75)
    for i in range(rows):
        lo, hi = high * i / rows, high * (i + 1) / rows
        a, b = half(lo), half(hi)
        for s in range(4):
            c, d = ((-1, -1), (1, -1), (1, 1), (-1, 1))[s], ((1, -1), (1, 1), (-1, 1), (-1, -1))[s]
            if i % 2:
                c, d = d, c
            k.triangles("cloth", color, quad(spot(k, c[0] * a, c[1] * a, lo), spot(k, c[0] * a, c[1] * a, lo + 0.05), spot(k, d[0] * b, d[1] * b, hi), spot(k, d[0] * b, d[1] * b, hi - 0.05)))
    for up, long in ((high - 0.25, 2.2), (high - 1.6, 2.2), (high * 0.58, 1.6)):
        k.box("paint", 0, 0, up, 0.1, long, 0.1, color)
        for v in (-long * 0.42, 0, long * 0.42):
            k.box("paint", 0, v, up + 0.1, 0.07, 0.07, 0.2, "#6a4a3c")
    k.box("paint", 0.5, 0, high * 0.5, 0.6, 0.8, 0.95, "#a3a9ab")


def wood_rail(k, pts, high=1.0, color="#c9a87c", ramp=(0, 0), rails=3):
    """A railing of pale timber: square posts and level bars; `ramp` lifts its two ends over the ground."""
    way = list(k.line(pts, 1.25))
    for i, (x, y, l, deg) in enumerate(way):
        k.at(x, y, deg)
        k.z += ramp[0] + (ramp[1] - ramp[0]) * (i + 0.5) / len(way)
        for u in (-l / 2, l / 2):
            k.box("paint", u, 0, -0.1, 0.08, 0.08, high + 0.1, color)
        for j in range(rails):
            k.box("paint", 0, 0, high * (j + 1) / rails - 0.07, l, 0.05 if j < rails - 1 else 0.11, 0.07, tone(color, 0.95 + 0.05 * (j % 2)))


PARTS = {f.__name__: f for f in (shutter, awning, slats, frame, post, access, parasol, stall, baskets, trolleys, rack, buckets, dumpster, bell, tarp, ribs, oval, shape, disc, sheet, checks, pickets, planks, leaves, rubble, lattice, wood_rail)}
