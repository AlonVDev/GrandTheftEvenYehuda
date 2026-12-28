"""Islands in the road: roundabouts, planted medians and the small islands that split a street before a roundabout."""
import math

from common import Cells, pieces, rings, union
from shapely.geometry import LineString, Point, Polygon

DRIVE = {"primary", "secondary", "tertiary", "residential", "living_street", "unclassified", "trunk"}
SMALLEST = 1.2       # radius of the smallest roundabout island
SKIRT = 2.2          # asphalt reaches this far out from a roundabout's kerb; the old street outline leaves a gap there
KERB = 0.16
TAPER = 0.35         # how wide a median still is at its ends
DOME = (0.12, 0.04, 0.6)  # height of a roundabout's lawn: at least, more per metre, at most


def middle_radius(x, y, roads):
    """Radius of an island whose size is not known: up to the nearest lane."""
    p, free = Point(x, y), math.inf
    for r in roads:
        if r["class"] in DRIVE:
            d = LineString(r["pts"]).distance(p)
            if d < 45:
                free = min(free, d - r["w"] / 2)
    return free - 0.6


def median(line):
    """A strip along x, y, half width, narrow at both ends."""
    left, right, n = [], [], len(line)
    for k, (x, y, half) in enumerate(line):
        a, b = line[max(0, k - 1)], line[min(n - 1, k + 1)]
        l = math.dist(a[:2], b[:2]) or 1
        nx, ny = -(b[1] - a[1]) / l, (b[0] - a[0]) / l
        w = half * (TAPER if k in (0, n - 1) else 1)
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    p = Polygon(left + right[::-1])
    return p if p.is_valid else p.buffer(0)


def carve(asphalt, sidewalk, items, roads, seen):
    """Cut the islands out of the street; the small ones seen in the photo replace the others near them.
    Returns the new asphalt and pavement and the islands: shape, lawn inside it, dome."""
    out, taken = [], []
    known = [r for r in items["rounds"] if all(math.dist(r[:2], s[:2]) > 6 for s in seen["rounds"])]
    for x, y, r, bed, _ in [*seen["rounds"], *known]:
        if not r:
            r = middle_radius(x, y, roads)
            bed = r - KERB
        if not SMALLEST < r < 30:
            continue
        c = Point(x, y)
        disc, around = c.buffer(r, 24), c.buffer(r + SKIRT, 24)
        asphalt, sidewalk = asphalt.union(around).difference(disc), sidewalk.difference(around)
        low, more, high = DOME
        out.append({"kind": "round", "shape": disc, "bed": c.buffer(min(bed, r - KERB), 24), "dome": [x, y, round(bed, 2), round(min(high, low + bed * more), 2)]})
        taken.append(around)
    for p in [*map(Polygon, seen["medians"]), *map(median, items["medians"])]:
        for q in pieces(p.difference(union(taken)) if taken else p, 2):
            asphalt, sidewalk = asphalt.difference(q), sidewalk.difference(q)
            out.append({"kind": "median", "shape": q, "bed": q.buffer(-KERB, join_style=2)})
            taken.append(q.buffer(1))
    tar, done = Cells(asphalt), union(taken)
    traced = [Polygon(r) for r in seen["islands"]]
    guessed = [r for r in items["splitters"] if not any(Polygon(r).distance(t) < 6 for t in traced) and not any(Polygon(r).distance(Point(q)) < 1 for q in seen["noisland"])]
    for ring in [*seen["islands"], *guessed]:
        p = Polygon(ring).buffer(0)
        # an island that reaches the pavement, or lies on another one, would close the lane
        if p.is_empty or p.geom_type != "Polygon" or p.buffer(0.3).difference(tar.near(p, 1)).area > 0.05 or p.intersection(done).area > 0.3 * p.area + 0.5:
            continue
        for q in pieces(p.difference(done), 0.3):
            out.append({"kind": "splitter", "shape": q})
            done = done.union(q.buffer(1))
    cut = union([i["shape"] for i in out if i["kind"] == "splitter"])
    return asphalt.difference(cut), sidewalk, out


def store(islands):
    return [{**i, "shape": rings(i["shape"]), **({"bed": [rings(p) for p in pieces(i["bed"])]} if "bed" in i else {})} for i in islands]


def rise(domes):
    """Height of a planted island's ground over the street at a point."""
    def at(x, y, foot=0.14):
        for cx, cy, r, h in domes:
            d = math.dist((x, y), (cx, cy))
            if d < r + 0.1:
                return foot + h * math.cos(min(1, d / r) * math.pi / 2)
        return foot
    return at
