"""A house gets another outline: its roof, front door and windows go over to the new walls."""
import math
from collections import Counter

from common import poly, union
from shapely import affinity
from shapely.geometry import Point, box
from shapely.geometry.polygon import orient

TURN = math.cos(math.radians(35))  # a window only goes to a wall that faces about the same way
EDGE, BETWEEN, EVERY = 0.35, 0.4, 3.4  # metres from a window to the corner, to the next one, and from middle to middle on a new wall
FULL = 0.84  # share of its rectangle a house must fill to get one hipped roof


def walls(ring):
    """x, y, direction along, direction out, length of every wall; for rings in either direction."""
    sign = 1 if poly([ring]).exterior.is_ccw else -1
    out = []
    for a, c in zip(ring, ring[1:] + ring[:1]):
        L = math.dist(a, c) or 1e-6
        ux, uy = (c[0] - a[0]) / L, (c[1] - a[1]) / L
        out.append((*a, ux, uy, uy * sign, -ux * sign, L))
    return out


def nearest(W, x, y, nx, ny, half):
    """The wall that faces the same way and is closest to a point, and the place along it where something fits."""
    best = None
    for e, (ax, ay, ux, uy, ox, oy, L) in enumerate(W):
        if ox * nx + oy * ny < TURN or L < 2 * (half + EDGE):
            continue
        t = min(max((x - ax) * ux + (y - ay) * uy, half + EDGE), L - half - EDGE)
        d = math.dist((x, y), (ax + ux * t, ay + uy * t))
        if best is None or d < best[0]:
            best = (d, e, t)
    return best


def openings(old, W, moved, door):
    """The windows of the old walls on the new ones; long walls that stay empty get the usual window of the house."""
    out, had = [], old.get("openings") or []
    if not had:
        return []
    storey = (old["top"] - old["base"]) / max(1, old["floors"])

    def fits(e, t, z, w, h):
        if door and door[0] == e and z - h / 2 < 2.2 and abs(t - door[1]) < w / 2 + 0.9:
            return False
        return all(q[0] != e or abs(q[2] - z) >= (q[4] + h) / 2 or abs(q[1] - t) >= (q[3] + w) / 2 + BETWEEN for q in out)

    V = walls(old["ring"])
    for e, t, z, w, h, kind in had:
        ax, ay, ux, uy, ox, oy, _ = V[e]
        hit = nearest(W, ax + ux * t + moved[0], ay + uy * t + moved[1], ox, oy, w / 2)
        if hit and hit[0] < 6 and fits(hit[1], hit[2], z, w, h):
            out.append([hit[1], round(hit[2], 2), z, w, h, kind])
    usual = Counter((z, w, h, kind) for _, _, z, w, h, kind in had if kind != 2)
    for f in range(old["floors"]):
        mine = [q for q in usual.most_common() if f * storey <= q[0][0] < (f + 1) * storey]
        if not mine:
            continue
        z, w, h, kind = mine[0][0]
        for e, wall in enumerate(W):
            if wall[6] < max(3, w + 2 * EDGE) or any(q[0] == e and abs(q[2] - z) < storey / 2 for q in out):
                continue
            n = max(1, int((wall[6] - 0.9) // max(EVERY, w + 1)))
            for t in (wall[6] * (k + 0.5) / n for k in range(n)):
                if fits(e, t, z, w, h):
                    out.append([e, round(t, 2), z, w, h, kind])
    return out


def wing_shape(r):
    return affinity.translate(affinity.rotate(box(-r[2] / 2, -r[3] / 2, r[2] / 2, r[3] / 2), r[4], origin=(0, 0), use_radians=True), r[0], r[1])


def cut_wing(r, p):
    """The part of a roof wing that lies over the house, as a smaller wing; None when little is left."""
    part = wing_shape(r).intersection(p).buffer(-0.6).buffer(0.6, join_style=2)
    if part.area < 0.35 * r[2] * r[3] or part.area < 9:
        return None
    x0, y0, x1, y1 = affinity.rotate(affinity.translate(part, -r[0], -r[1]), -r[4], origin=(0, 0), use_radians=True).bounds
    x0, x1, y0, y1 = max(x0, -r[2] / 2), min(x1, r[2] / 2), max(y0, -r[3] / 2), min(y1, r[3] / 2)
    u, v, c, s = (x0 + x1) / 2, (y0 + y1) / 2, math.cos(r[4]), math.sin(r[4])
    return [round(r[0] + u * c - v * s, 2), round(r[1] + u * s + v * c, 2), round(x1 - x0, 2), round(y1 - y0, 2), *r[4:]]


def rectangle(p):
    """Smallest rectangle round a house: middle, width, depth, angle."""
    R = list(p.minimum_rotated_rectangle.exterior.coords)
    m = p.minimum_rotated_rectangle.centroid
    return [round(v, 3) for v in (m.x, m.y, math.dist(R[0], R[1]), math.dist(R[1], R[2]), math.atan2(R[1][1] - R[0][1], R[1][0] - R[0][0]))]


def roof(b, p, moved):
    """Roof fields over the new outline. Tiled wings are cut to it; when they leave much more bare than before, one roof covers it all."""
    if b["roof"] == 0:
        return {"roof": 0}
    if b["roof"] == 5:
        old = poly([b["ring"]])
        all_wings = union([wing_shape(w) for w in b["wings"]])
        ways = [(moved[0] + i / 2, moved[1] + j / 2) for i in range(-8, 9) for j in range(-8, 9)]
        dx, dy = max(ways, key=lambda q: affinity.translate(all_wings, *q).intersection(p).area - 0.2 * math.dist(q, moved))
        go = lambda r: [r[0] + dx, r[1] + dy, *r[2:]]
        wings = [w for w in (cut_wing(go(r), p) for r in b["wings"]) if w]
        cover = lambda ws, q: union([wing_shape(w) for w in ws]).intersection(q).area / q.area if ws else 0
        beyond = union([wing_shape(w) for w in wings]).difference(p.buffer(0.3)).area if wings else 0
        if wings and beyond < 0.06 * p.area and cover(wings, p) > cover(b["wings"], old) - 0.15:
            over = union([wing_shape(w) for w in wings]).buffer(0.1)
            pits = [[round(v, 3) for v in go(r)] for r in b.get("pits", []) if over.contains(wing_shape(go(r)))]
            return {"roof": 5, "wings": wings, "pits": pits}
    rect = rectangle(p)
    return {"roof": 1, "rect": rect} if p.area > FULL * rect[2] * rect[3] else {"roof": 4}


def fit(b, ring):
    """The house b with its walls on another ring."""
    old = poly([b["ring"]])
    p = orient(poly([ring]).simplify(0.2), 1 if old.exterior.is_ccw else -1)
    R = [[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]]
    p, W = poly([R]), walls(R)
    moved = (p.centroid.x - old.centroid.x, p.centroid.y - old.centroid.y)
    out = {k: v for k, v in b.items() if k not in ("rect", "wings", "pits", "door", "doorEdge")}
    out.update(ring=R, **roof(b, p, moved))
    door = None
    if b.get("door"):
        _, _, _, _, ox, oy, _ = walls(b["ring"])[b.get("doorEdge", 0)]
        x, y = b["door"][0] + moved[0], b["door"][1] + moved[1]
        hit = nearest(W, x, y, ox, oy, 0.6) or min((Point(x, y).distance(Point(w[0] + w[2] * w[6] / 2, w[1] + w[3] * w[6] / 2)), e, w[6] / 2) for e, w in enumerate(W) if w[6] > 1.5)
        door = (hit[1], hit[2])
        ax, ay, ux, uy, ox, oy, _ = W[door[0]]
        out.update(doorEdge=door[0], door=[round(ax + ux * door[1] + ox * 0.03, 2), round(ay + uy * door[1] + oy * 0.03, 2)])
    out["openings"] = openings(b, W, moved, door)
    return out
