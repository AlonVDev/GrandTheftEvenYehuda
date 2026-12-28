"""What is painted on the asphalt: lines, arrows and words, dark repairs, and the speed bumps that rise from it."""
import math

from common import Cells, lines, pieces, rings, union
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

ZEBRA = (2.6, 9)   # half length and half width of the place a crossing keeps free of other paint
BUMP = 1.6         # half length of a speed bump
ISLAND = 0.3       # metres of clear asphalt round an island


def polygon(flat):
    pts = [list(zip(r[::2], r[1::2])) for r in flat]
    p = Polygon(pts[0], pts[1:])
    return p if p.is_valid else p.buffer(0)


def turned(x, y, dx, dy, half_long, half_wide):
    return affinity.translate(affinity.rotate(box(-half_long, -half_wide, half_long, half_wide), math.degrees(math.atan2(dy, dx)), origin=(0, 0)), x, y)


def lay(paint, asphalt, islands, crossings, bumps, roads, drive):
    """Cut the paint to the asphalt. Lines stop at crossings, bumps and islands; an arrow or a word is left out whole."""
    keep = [turned(x, y, math.cos(n[1]), math.sin(n[1]), *ZEBRA) for x, y in crossings if (n := roads.near(x, y, drive, 9))]
    keep += [turned(b[0], b[1], b[2], b[3], BUMP, math.dist(b[4:6], b[6:8]) / 2 + 0.3) for b in bumps]
    keep += [i["shape"].buffer(ISLAND) for i in islands]
    tree, tar, out, left = STRtree(keep), Cells(asphalt), {}, {}
    for color, shapes in paint.items():
        done = []
        for flat in shapes:
            p = polygon(flat)
            mine = p.intersection(tar.near(p))
            blocks = [keep[k] for k in tree.query(p) if keep[k].intersects(p)]
            if color == "tar":
                blocks = [] if mine.area > 0.95 * p.area and not blocks else [p]
            q = mine.difference(union(blocks)) if blocks else mine
            left[color] = left.get(color, 0) + q.is_empty
            done += [rings(g) for g in pieces(q, 0.03)]
        out[color] = done
    return out, left


def fit_bumps(bumps, asphalt, crossings, islands):
    """Bumps from kerb to kerb, where the road is free of crossings and islands."""
    tar, isles, out = Cells(asphalt), union([i["shape"] for i in islands]), []
    for x, y, dx, dy, *_ in bumps:
        across = LineString([(x + dy * 8, y - dx * 8), (x - dy * 8, y + dx * 8)])
        parts = [l for l in lines(across.intersection(tar.near(across))) if LineString(l).distance(Point(x, y)) < 0.3]
        if not parts or not 3 < LineString(parts[0]).length < 13 or Point(x, y).distance(isles) < 6 or any(math.dist((x, y), c) < 8 for c in crossings):
            continue
        (ax, ay), (bx, by) = parts[0][0], parts[0][-1]
        l = math.dist((ax, ay), (bx, by))
        ux, uy = (bx - ax) / l * 0.12, (by - ay) / l * 0.12
        out.append([x, y, dx, dy, *(round(v, 2) for v in (ax + ux, ay + uy, bx - ux, by - uy))])
    return out
