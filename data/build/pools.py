"""Swimming pools from the aerial (data/facts/pools.json): a stone rim, tiles down to the water, and level water on sloping ground."""
import numpy as np
import shapely
from common import read
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient

RIM, HIGH = 0.42, 0.13   # metres: how wide the stones round a pool are, and how high over the highest ground beside it
WATER = 0.09             # the water under the stones
FOOT = 0.25              # the outer side goes this far into the lowest ground
LEFT, LEAST = 0.6, 6     # a pool of which a house or a street leaves less than this share, or fewer square metres, is left out
BRIGHT = 1.75            # the game draws water as dark glass; this brings it to the brightness of the aerial, compared by eye
STONE, TILE = "#ddd3c0", "#8fc3cf"


def rounded(p):
    """A pool with more than five corners is a curved one: its corners are cut twice."""
    ring = list(p.exterior.coords)[:-1]
    for _ in range(2 if len(ring) > 5 else 0):
        ring = [(a[0] * k + b[0] * (1 - k), a[1] * k + b[1] * (1 - k)) for a, b in zip(ring, ring[1:] + ring[:1]) for k in (0.75, 0.25)]
    return Polygon(ring).simplify(0.02)


def basins(houses, paved):
    """Every pool's outline and colour, cut back where it meets a house or a street. houses, paved: Cells."""
    out = []
    for q in read("data/facts/pools.json")["pools"]:
        p = rounded(Polygon(q["ring"]))
        free = p.difference(houses.near(p.buffer(2)).buffer(RIM, join_style=2)).difference(paved.near(p.buffer(2)).buffer(RIM, join_style=2))
        free = max(getattr(free, "geoms", [free]), key=lambda s: s.area)
        if free.area >= max(LEFT * p.area, LEAST):
            water = [min(255, round(int(q["color"][k:k + 2], 16) * BRIGHT)) for k in (1, 3, 5)]
            out.append((orient(Polygon(free.simplify(0.02).exterior)), "#%02x%02x%02x" % tuple(water)))
    return out


def flat(shape, z):
    """A level surface that looks up."""
    return [[(x, y, z) for x, y in orient(t).exterior.coords[:3]] for t in shapely.constrained_delaunay_triangles(shape).geoms]


def side(ring, low, high, inward):
    """An upright band along a ring that runs counter-clockwise."""
    out = []
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if inward:
            ax, ay, bx, by = bx, by, ax, ay
        out += [[(ax, ay, low), (bx, by, low), (bx, by, high)], [(ax, ay, low), (bx, by, high), (ax, ay, high)]]
    return out


def build(shape, T):
    """Triangles of one pool: [surface, colour or None for the water's own, triangles]."""
    outer = orient(shape.buffer(RIM, join_style=2, mitre_limit=2))
    x0, y0, x1, y1 = outer.bounds
    X, Y = np.meshgrid(np.linspace(x0, x1, 12), np.linspace(y0, y1, 12))
    land = [T.at(x, y) for x, y in [*outer.exterior.coords, *np.column_stack([X.ravel(), Y.ravel()])[shapely.contains_xy(outer, X.ravel(), Y.ravel())]]]
    top, low = max(land) + HIGH, min(land) - FOOT
    return [("stone", STONE, flat(outer.difference(shape), top) + side(list(outer.exterior.coords), low, top, False)),
            ("paint", TILE, side(list(shape.exterior.coords), top - WATER - 0.02, top, True)), ("water", None, flat(shape, top - WATER))]
