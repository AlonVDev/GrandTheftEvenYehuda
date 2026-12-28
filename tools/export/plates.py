"""Traffic signs as solid coloured plates: no picture to load. Each faces +z, sizes in metres, Three.js frame."""
import math

import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

RED, WHITE, BLUE, BACK, BLACK = (0.52, 0.012, 0.02), (0.88, 0.88, 0.86), (0.013, 0.09, 0.36), (0.32, 0.34, 0.35), (0.02, 0.02, 0.022)
THICK, STEP = 0.014, 0.0022


def plate(outline, layers, y=0.0, z=0.05):
    """An edged plate with flat coloured shapes on its face, each a little in front of the one before."""
    P, N, C, I = [], [], [], []

    def tri(shape, depth, color, front=True):
        for g in getattr(shape, "geoms", [shape]):
            for t in shapely.constrained_delaunay_triangles(g).geoms:
                q = list(t.exterior.coords)[:3]
                if ((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0) != front:
                    q.reverse()
                for a, b in q:
                    I.append(len(P) // 3)
                    P.extend((a, b + y, depth))
                    N.extend((0, 0, 1 if front else -1))
                    C.extend(color)

    tri(outline, z - THICK, BACK, False)
    ring = list(outline.exterior.coords)
    if not outline.exterior.is_ccw:
        ring.reverse()
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        l = math.dist((ax, ay), (bx, by)) or 1
        n, k = ((by - ay) / l, -(bx - ax) / l, 0), len(P) // 3
        for x, h, d in ((ax, ay, z - THICK), (bx, by, z - THICK), (bx, by, z), (ax, ay, z)):
            P.extend((x, h + y, d))
            N.extend(n)
            C.extend(BACK)
        I.extend((k, k + 1, k + 2, k, k + 2, k + 3))
    for i, (shape, color) in enumerate(layers):
        tri(shape, z + i * STEP, color)
    return {"p": P, "n": N, "c": C, "i": I}


def regular(n, r, turn=0.0):
    return Polygon([(r * math.cos(turn + k * 2 * math.pi / n), r * math.sin(turn + k * 2 * math.pi / n)) for k in range(n)])


def hand():
    """The raised palm of the Israeli stop sign."""
    fingers = [LineString([(x, -0.02), (x * 1.12, top)]).buffer(0.022, 3) for x, top in ((-0.066, 0.115), (-0.02, 0.15), (0.026, 0.14), (0.07, 0.10))]
    thumb = LineString([(-0.06, -0.07), (-0.135, 0.02)]).buffer(0.023, 3)
    return unary_union([*fingers, thumb, Polygon([(-0.088, 0.0), (0.09, 0.0), (0.075, -0.11), (0.045, -0.16), (-0.045, -0.16), (-0.075, -0.1)])])


def turning():
    """Three arrows round a circle."""
    out = []
    for k in range(3):
        a0 = k * 2 * math.pi / 3
        arc = [(0.17 * math.cos(a0 + t * 0.14), 0.17 * math.sin(a0 + t * 0.14)) for t in range(10)]
        x, y, a = *arc[-1], a0 + 9 * 0.14
        tx, ty = -math.sin(a), math.cos(a)
        out += [LineString(arc).buffer(0.024, cap_style=2), Polygon([(x + tx * 0.085, y + ty * 0.085), (x + math.cos(a) * 0.062, y + math.sin(a) * 0.062), (x - math.cos(a) * 0.062, y - math.sin(a) * 0.062)])]
    return unary_union(out)


def walker():
    leg = lambda *q: LineString(q).buffer(0.017, 2)
    return unary_union([Point(0.012, 0.115).buffer(0.026, 4), leg((0.005, 0.075), (-0.008, -0.01)), leg((-0.008, -0.01), (0.035, -0.06), (0.03, -0.115)), leg((-0.008, -0.01), (-0.035, -0.06), (-0.075, -0.105)),
                        leg((0.004, 0.065), (0.05, 0.02)), leg((0.004, 0.065), (-0.045, 0.02))])


def give_way():
    t = Polygon([(-0.315, 0.315), (0.315, 0.315), (0, -0.25)]).buffer(-0.03).buffer(0.03, 3)
    return plate(t, [(t, RED), (t.buffer(-0.062, join_style=2), WHITE)], z=0.017)


def stop():
    o = regular(8, 0.335, math.pi / 8)
    return plate(o, [(o, WHITE), (o.buffer(-0.022, join_style=2), RED), (hand(), WHITE)], z=0.017)


def roundabout():
    c = regular(28, 0.3)
    return plate(c, [(c, WHITE), (regular(28, 0.282), BLUE), (turning(), WHITE)], y=1.72)


def crossing():
    s = box(-0.3, -0.3, 0.3, 0.3).buffer(-0.03).buffer(0.03, 3)
    t = Polygon([(-0.22, -0.18), (0.22, -0.18), (0, 0.21)])
    return plate(s, [(s, WHITE), (s.buffer(-0.018), BLUE), (t, WHITE), (shapely.affinity.translate(shapely.affinity.scale(walker(), 1.05, 1.05, origin=(0, 0)), 0, -0.045), BLACK)], y=2.6)


def striped(h=2.9, n=11, half=0.037):
    """A square post in black and white bands."""
    P, N, C, I = [], [], [], []
    for k in range(n):
        a, b, c = h * k / n, h * (k + 1) / n, WHITE if k % 2 else BLACK
        for nx, nz in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            m = len(P) // 3
            for s, y in ((-1, a), (1, a), (1, b), (-1, b)):
                P.extend((nx * half + s * nz * half, y, nz * half - s * nx * half))
                N.extend((nx, 0, nz))
                C.extend(c)
            I.extend((m, m + 1, m + 2, m, m + 2, m + 3))
    return {"p": P, "n": N, "c": C, "i": I}


def rail():
    """A guard rail as seen from a distance: the beam's two waves in one piece, and two posts."""
    P, N, C, I = [], [], [], []
    steel, dark = (0.4, 0.43, 0.44), (0.26, 0.29, 0.3)

    def strip(a, b, n, c):
        m = len(P) // 3
        for x, (y, z) in ((-2.01, a), (2.01, a), (2.01, b), (-2.01, b)):
            P.extend((x, y, z))
            N.extend(n)
            C.extend(c)
        I.extend((m, m + 1, m + 2, m, m + 2, m + 3))

    wave = [(0.445, 0), (0.51, 0.075), (0.545, 0.075), (0.6, 0.012), (0.655, 0.075), (0.69, 0.075), (0.755, 0)]
    for a, b in zip(wave, wave[1:]):
        l = math.dist(a, b)
        strip(a, b, (0, -(b[1] - a[1]) / l, (b[0] - a[0]) / l), steel)
    for x in (-1, 1):
        for nx, nz, w, d in ((0, 1, 0.03, 0.06), (0, -1, 0.03, 0.06), (1, 0, 0.06, 0.03), (-1, 0, 0.06, 0.03)):
            m = len(P) // 3
            for s, y in ((-1, -0.3), (1, -0.3), (1, 0.75), (-1, 0.75)):
                P.extend((x + nx * d + s * nz * w, y, -0.14 + nz * d - s * nx * w))
                N.extend((nx, 0, nz))
                C.extend(dark)
            I.extend((m, m + 1, m + 2, m, m + 2, m + 3))
    return {"p": P, "n": N, "c": C, "i": I}


PLATES = {"sign_yield": give_way, "sign_stop": stop, "sign_round": roundabout, "crossing_sign": crossing, "crossing_pole": striped}
