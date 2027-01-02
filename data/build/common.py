"""Shared by all map steps: reading, writing, geometry. Frame: metres, x east, y north."""
import base64
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

# Shapely divides by zero inside when it widens an empty shape; the answer is still right.
np.seterr(divide="ignore", invalid="ignore")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BED = 0.8  # metres: how deep a pond is
NEW_ID = 200000  # building ids from here on are houses only GEY has
TRACED_ID = 210001  # and from here on buildings traced on the aerial by hand
WORK = os.path.join(ROOT, "out", "map")


def path(p):
    return os.path.join(ROOT, p)


def once(pairs):
    """Two sessions can give the same number to two things: the second would replace the first without a word."""
    out = dict(pairs)
    if len(out) < len(pairs):
        keys = [k for k, _ in pairs]
        sys.exit(f"FAIL written twice in one file: {sorted({k for k in keys if keys.count(k) > 1})[:5]}")
    return out


def read(p):
    full = path(p)
    if not os.path.exists(full):
        sys.exit(f"FAIL missing input: {p}")
    with open(full, encoding="utf-8") as f:
        return json.load(f, object_pairs_hook=once if p.startswith("data/fixes/") else None)


def write(p, data):
    os.makedirs(os.path.dirname(path(p)), exist_ok=True)
    with open(path(p), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def step_out(name, data):
    write(f"out/map/{name}.json", data)


def step_in(name):
    return read(f"out/map/{name}.json")


def border():
    """The play area Alon drew for GEY. Houses and garden walls exist only inside it."""
    return Polygon(read("data/in/gey/playarea.json")["ring"])


def poly(rings):
    """Polygon from [outer, hole, ...], repaired when the source crosses itself."""
    p = Polygon(rings[0], [h for h in rings[1:] if len(h) > 2])
    return p if p.is_valid else p.buffer(0)


def pieces(g, min_area=0.02):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g] if g.area > min_area else []
    return [q for h in getattr(g, "geoms", []) for q in pieces(h, min_area)]


def lines(g, min_len=0.05):
    if g.is_empty:
        return []
    if g.geom_type in ("LineString", "LinearRing"):
        return [list(g.coords)] if g.length > min_len else []
    return [q for h in getattr(g, "geoms", []) for q in lines(h, min_len)]


def rings(p, nd=2):
    r = lambda ring: [[round(x, nd), round(y, nd)] for x, y in list(ring.coords)[:-1]]
    return [r(p.exterior)] + [r(h) for h in p.interiors]


def union(items):
    return unary_union([i for i in items if not i.is_empty]) if items else MultiPolygon()


def noise(a, b):
    """The same repeatable 0..1 number White City used to choose styles, so houses keep their look."""
    h = math.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return h - math.floor(h)

DRIVE = {"primary", "secondary", "tertiary", "residential", "living_street", "unclassified", "trunk"}  # roads with traffic


class Cells:
    """A shape that covers the whole town, cut into squares so that a small place can be looked at quickly. It may be a list of shapes: joining thousands of them first takes minutes."""

    def __init__(self, shape, size=64):
        self.shape, self.parts = shape, []
        todo = [q for s in shape for q in pieces(s, 0)] if isinstance(shape, list) else pieces(shape, 0)
        while todo:
            p = todo.pop()
            x0, y0, x1, y1 = p.bounds
            w, h = x1 - x0, y1 - y0
            if max(w, h) <= size:
                self.parts.append(p)
                continue
            mx, my = (x0 + x1) / 2, (y0 + y1) / 2
            halves = (box(x0, y0, mx, y1), box(mx, y0, x1, y1)) if w >= h else (box(x0, y0, x1, my), box(x0, my, x1, y1))
            for q in halves:
                todo += pieces(p.intersection(q), 0)
        self.tree = STRtree(self.parts)

    def near(self, shape, margin=0.0):
        """The part of the big shape inside the bounds of a small one."""
        x0, y0, x1, y1 = shape.bounds
        b = box(x0 - margin, y0 - margin, x1 + margin, y1 + margin)
        return union([self.parts[k].intersection(b) for k in self.tree.query(b)])

    def has(self, x, y):
        p = Point(x, y)
        return any(self.parts[k].covers(p) for k in self.tree.query(p))


class Ground:
    """Height of the bare ground in metres, from a centimetre grid."""

    def __init__(self, g):
        self.x0, self.y0, self.step, self.nx, self.ny = g["x0"], g["y0"], g["step"], g["nx"], g["ny"]
        self.cm = np.frombuffer(base64.b64decode(g["cm"]), dtype=np.int16).reshape(self.ny, self.nx).astype(float)

    def at(self, x, y):
        gx = min(max((x - self.x0) / self.step, 0), self.nx - 1.001)
        gy = min(max((y - self.y0) / self.step, 0), self.ny - 1.001)
        i, j = int(gx), int(gy)
        fx, fy = gx - i, gy - j
        c = self.cm
        return ((c[j, i] * (1 - fx) + c[j, i + 1] * fx) * (1 - fy) + (c[j + 1, i] * (1 - fx) + c[j + 1, i + 1] * fx) * fy) / 100


def land(corrected=True):
    """White City's ground, and the spots where GovMap's measured heights show it wrong (data/facts/land.json) put right.
    Between its points a correction goes over smoothly, and it fades out round each spot. What is off by the same everywhere can't be seen and stays."""
    g, f = Ground(read("data/in/wc/ground.json")), read("data/facts/land.json")
    if not corrected:
        return g
    X, Y = g.x0 + np.arange(g.nx) * g.step, g.y0 + np.arange(g.ny) * g.step
    for x, y, rx, ry in f["spots"]:
        p = np.array([q for q in f["points"] if abs(q[0] - x) <= rx and abs(q[1] - y) <= ry])
        near = lambda ax, ay, bx, by: np.exp(-((ax[:, None] - bx) ** 2 + (ay[:, None] - by) ** 2) / 2 / f["reach"] ** 2)
        K = near(p[:, 0], p[:, 1], p[:, 0], p[:, 1]) * f["spread"] ** 2 + np.diag(p[:, 3] ** 2 / 3 + 0.8**2)
        pull = np.linalg.solve(K, p[:, 2])
        row = lambda a, b: np.exp(-((a[:, None] - b) ** 2) / 2 / f["reach"] ** 2)
        g.cm += 100 * f["spread"] ** 2 * (row(Y, p[:, 1]) * pull) @ row(X, p[:, 0]).T
    return g
