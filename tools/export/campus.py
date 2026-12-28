"""Hadassim's paved paths and Irus HaArgaman's street from White City, for built.py."""
import math

import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

X, Z = lambda x: round(x - 1779.4, 3), lambda z: round(-(z + 5572.2), 3)
# White City's paving -> our surface and its tint
PAVED = {"herr": ("paving:herringbone", "#ffffff"), "herrD": ("paving:herringbone", "#ffffff"), "grey": ("paving:grey", "#ffffff"), "redsq": ("path", "#e6a294"), "cream": ("stone", "#e0c9a4"), "crazy": ("stone", "#8d8a86")}
EARTH = {"dirt": "soil", "sand": "sand"}
THINGS = {"col": "paint", "metal": "paint", "wood": "wood", "wallS": "stone"}
LAWNS = [(2222, 2300, -7716, -7600), (2300, 2412, -7690, -7552)]  # the campus: watered grass, no garden walls
GATE = (2360, 2430, -7560, -7500)
LOOP, CYCLE = 606, (1785, 1905, -5224, -5196)  # the paved loop is this road; the pavement here is a cycle path
FLAT = 0.3   # paving lower than this over White City's ground lies on the ground
SITE_FENCE, POST = "#c3c8cb", "#7b8084"


def css(linear):
    """White City's colours are recorded as linear light; ours are written as usual web colours."""
    v = [int(linear[i : i + 2], 16) / 255 for i in (0, 2, 4)] if isinstance(linear, str) else [min(1, max(0, c)) for c in linear]
    return "#" + "".join(f"{round(255 * (c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)):02x}" for c in v)


def corners(g):
    """Triangles of a mesh: three times x, height, y in White City's numbers, its ground there and the colour."""
    p, c, land = g["p"], g["c"], g["land"]
    for k in range(0, len(g["i"]), 3):
        t = g["i"][k : k + 3]
        yield [p[i * 3 : i * 3 + 3] for i in t], [land[i] for i in t], css(c[t[0] * 3 : t[0] * 3 + 3])


def upward(t):
    a, b, c = t
    return [a, b, c] if (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) >= 0 else [a, c, b]


def ring(poly):
    return [[[round(x, 2), round(y, 2)] for x, y in r.coords] for r in [poly.exterior, *poly.interiors]]


def area(tris):
    s = unary_union([Polygon([(X(p[0]), Z(p[2])) for p in t]).buffer(0.01, join_style=2) for t in tris]).simplify(0.02)
    return [ring(p) for p in getattr(s, "geoms", [s])]


def campus(d, hang, sign):
    had, sheets, covers, things = d["had"], [], [], []
    for name, (surface, tint) in PAVED.items():
        seen, v, idx, low = {}, [], [], []
        for t, land, _ in corners(had[name]):
            up = max(abs(p[1] - t[0][1]) for p in t) < 0.05 or name != "redsq"
            order = upward(t) if up else t
            ground = {tuple(p): g for p, g in zip(t, land)}
            for p in order:
                k = (tuple(p), up)
                if k not in seen:
                    seen[k] = len(v)
                    v.append([X(p[0]), Z(p[2]), round(p[1], 3), round(ground[tuple(p)], 3)])
                idx.append(seen[k])
            low.append(t)
        sheets.append({"surface": surface, "color": tint, "v": v, "idx": idx})
        covers.append({"kind": "paved", "shapes": area(low)})
    for name, kind in EARTH.items():
        flat = [t for t, land, _ in corners(had[name]) if t[0][1] - land[0] < FLAT]
        covers.insert(0, {"kind": kind, "shapes": area(flat)})
        things += [("paint", "#6f5140", land[0], upward(t)) for t, land, _ in corners(had[name]) if t[0][1] - land[0] >= FLAT]
    for name, surface in THINGS.items():
        for t, land, col in corners(had[name]):
            things.append((surface, "#d7bf8f" if name == "wallS" else col, sum(land) / 3, t))
    field = lambda a, b, c, d: ring(shapely.box(X(a), Z(d), X(b), Z(c)))
    lawn = [field(*q) for q in LAWNS]
    covers.insert(0, {"kind": "lawn", "shapes": lawn})
    gate = next(b for b in d["board"] if b[0][0] == "כפר הנוער הדסים")
    boards = [sign(gate[0][0], gate[0][1], gate[7], gate[8], gate[3], gate[4], gate[5], 0, 1, gate[1], gate[2]), sign("הדסים", "כפר הנוער", "#fbf8f1", "#d8701f", 2279.5, 45.9, -7664.2, 0, 1, 2.3, 2.4)]
    return {"note": "The paths, steps and furniture of the Hadassim youth village, by tools/export/built.py", "sheets": sheets, "covers": covers, "open": [*lawn, field(*GATE)], "shells": hang(things), "signs": boards}


def cycle(x, y, turn):
    """A painted bicycle 1.3 m long: two wheels, the frame, the saddle and the handlebar."""
    line = lambda *p: LineString([((a - 128) / 197, (64 - b) / 197) for a, b in p])
    parts = [Point((c - 128) / 197, (64 - 82) / 197).buffer(32 / 197, 6).exterior for c in (62, 194)]
    parts += [line((62, 82), (110, 30), (170, 30), (194, 82)), line((110, 30), (128, 82), (170, 30)), line((100, 22), (122, 22)), line((170, 30), (165, 14))]
    s = unary_union([p.buffer(0.023, 2) for p in parts])
    c, sn = math.cos(turn), math.sin(turn)
    return shapely.affinity.affine_transform(s, [c, -sn, sn, c, x, y])


def mound(k):
    """A heap of earth on the building site, as loose triangles in White City's numbers."""
    x, z, a, b, h = [(1862, -5112, 3.2, 2.4, 1.3), (1870, -5096, 2.6, 3.1, 1), (1879, -5108, 3.6, 2.2, 1.5), (1884, -5091, 2.4, 2.8, 0.9), (1866, -5085, 3, 2, 1.1)][k]
    at = lambda i, j: [x + math.cos(i * 0.5236) * a * j / 4, h * math.cos(j / 4 * math.pi / 2) ** 1.3 * (1 + 0.12 * math.sin(i * 2.1 + k + j)) - 0.05, z + math.sin(i * 0.5236) * b * j / 4]
    for i in range(12):
        for j in range(4):
            for t in ([at(i, j), at(i + 1, j + 1), at(i, j + 1)], [at(i, j), at(i + 1, j), at(i + 1, j + 1)]):
                yield ("heap", "#9a7350", 0, upward(t))


def irus(d, boxes, hang):
    q, tags = d["irus"], lambda t: t == "irus"
    out = boxes(d, tags)
    # these stand on the ground one by one
    each = {"paint": [], "shutter": []}
    paint = each["paint"]
    for x, z, _, r in q["beds"]:
        n = max(10, round(r * 2 * math.pi / 0.45))
        for k in range(n):
            a = k / n * 2 * math.pi
            paint.append([round(X(x) + math.cos(a) * r, 3), round(Z(z) + math.sin(a) * r, 3), 0, 0, 0.48, 0.14, 0.27, round(a + math.pi / 2, 3), "#cfccc4"])
    site = [[X(x), Z(z)] for x, z in q["site"]]
    for a, b in ((site[5], site[0]), (site[0], site[1])):
        l, yaw = math.dist(a, b), round(math.atan2(b[1] - a[1], b[0] - a[0]), 3)
        n = math.ceil(l / 2.4)
        at = lambda t: [round(a[i] + (b[i] - a[i]) * t, 3) for i in (0, 1)]
        each["shutter"].extend([*at((k + 0.5) / n), 0, 0, round(l / n, 3), 0.04, 2.15, yaw, SITE_FENCE] for k in range(n))
        paint.extend([*at(k / n), 0, 0, 0.07, 0.07, 2.3, yaw, POST] for k in range(n + 1))

    def flat(shape, color, z):
        v, tris = [], [shapely.geometry.polygon.orient(t).exterior.coords[:3] for t in shapely.constrained_delaunay_triangles(shape).geoms]
        for t in tris:
            v += [[round(x, 3), round(y, 3), z, 0] for x, y in t]
        return {"surface": "mark", "color": color, "v": v, "idx": list(range(len(v)))}

    cycles = unary_union([cycle(X(x), Z(z), turn - math.pi / 2) for x, z, _, turn in q["cycles"]])
    mulch = unary_union([Point(X(x), Z(z)).buffer(r, 6) for x, z, _, r in q["beds"]])
    x, z = q["cycles"][4][0] + 1.8, q["cycles"][4][1]
    paint.extend([X(x), Z(z), round(0.13 + k * 0.1625, 3), 0, 0.08, 0.08, 0.1625, 0, "#f2c200" if k % 2 else "#151515"] for k in range(16))
    return {"note": "Garden fronts, raised beds, the cycle path and the building site of Irus HaArgaman street, by tools/export/built.py", "boxes": out, "each": each, "covers": [{"kind": "sand", "shapes": [[site]]}], "open": [[site]], "shells": hang([t for k in range(5) for t in mound(k)]),
            "paved": {"roads": {str(LOOP): "tan"}, "pavements": [{"style": "cycle", "shape": ring(shapely.box(X(CYCLE[0]), Z(CYCLE[3]), X(CYCLE[1]), Z(CYCLE[2])))}]},
            "sheets": [flat(cycles, "#eceae2", 0.295), flat(mulch, "#5a3427", 0.36)]}
