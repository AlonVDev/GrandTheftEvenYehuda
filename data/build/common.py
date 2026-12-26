"""Shared by all map steps: reading, writing, geometry. Frame: metres, x east, y north."""
import base64
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import MultiPolygon, Polygon
from shapely.ops import unary_union

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WORK = os.path.join(ROOT, "out", "map")


def path(p):
    return os.path.join(ROOT, p)


def read(p):
    full = path(p)
    if not os.path.exists(full):
        sys.exit(f"FAIL missing input: {p}")
    with open(full, encoding="utf-8") as f:
        return json.load(f)


def write(p, data):
    os.makedirs(os.path.dirname(path(p)), exist_ok=True)
    with open(path(p), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def step_out(name, data):
    write(f"out/map/{name}.json", data)


def step_in(name):
    return read(f"out/map/{name}.json")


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
