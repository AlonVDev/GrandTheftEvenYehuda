"""Flat shapes laid on the ground: every shape is cut along the terrain's own triangles, so it lies exactly on it."""
import math

import numpy as np
import shapely
from shapely.geometry import Polygon

from common import pieces


class Terrain:
    """The ground as the game draws it: a grid of squares, each split along the same diagonal."""

    def __init__(self, area, g):
        self.x0, self.y0, self.step, self.nx, self.ny = area["x0"], area["y0"], g["step"], g["nx"], g["ny"]
        self.z = np.array(g["cm"], float) / 100

    def at(self, x, y):
        gx = min(max((x - self.x0) / self.step, 0), self.nx - 1.0001)
        gy = min(max((y - self.y0) / self.step, 0), self.ny - 1.0001)
        i, j = int(gx), int(gy)
        fx, fy = gx - i, gy - j
        a, b, c, d = self.z[j, i], self.z[j, i + 1], self.z[j + 1, i], self.z[j + 1, i + 1]
        return a + (b - a) * fx + (d - b) * fy if fx >= fy else a + (d - c) * fx + (c - a) * fy

    def normal(self, x, y):
        s = 2.0
        dx, dy = (self.at(x + s, y) - self.at(x - s, y)) / (2 * s), (self.at(x, y + s) - self.at(x, y - s)) / (2 * s)
        k = 1 / math.sqrt(dx * dx + dy * dy + 1)
        return -dx * k, -dy * k, k

    def triangles(self, box):
        """Terrain triangles touching a box (x0, y0, x1, y1)."""
        s, out = self.step, []
        i0, i1 = max(0, int((box[0] - self.x0) // s)), min(self.nx - 1, math.ceil((box[2] - self.x0) / s))
        j0, j1 = max(0, int((box[1] - self.y0) // s)), min(self.ny - 1, math.ceil((box[3] - self.y0) / s))
        for j in range(j0, j1):
            for i in range(i0, i1):
                x, y = self.x0 + i * s, self.y0 + j * s
                out.append(Polygon([(x, y), (x + s, y), (x + s, y + s)]))
                out.append(Polygon([(x, y), (x + s, y + s), (x, y + s)]))
        return np.array(out)


class Mesh:
    """Welded triangles with the values every surface needs."""

    def __init__(self, terrain, lift, turned=False):
        self.T, self.lift, self.turned = terrain, lift if callable(lift) else lambda x, y: lift, turned
        self.v, self.keys, self.i = [], {}, []

    def point(self, x, y, extra=()):
        k = (round(x, 2), round(y, 2)) + tuple(extra)
        if k not in self.keys:
            self.keys[k] = len(self.v)
            self.v.append((k[0], k[1], self.T.at(x, y) + self.lift(x, y), *self.T.normal(x, y), *extra))
        return self.keys[k]

    def tri(self, a, b, c, extra=()):
        ids = [self.point(*p, extra) for p in (a, b, c)]
        if len(set(ids)) == 3:
            self.i += ids

    def lay(self, shape, angle=None):
        """Cut the shape along the terrain and add it. angle(x, y): direction of the paving there, in steps of 5 degrees."""
        if shape.is_empty:
            return
        tris = self.T.triangles(shape.bounds)
        if not len(tris):
            return
        shapely.prepare(shape)
        hit = tris[shapely.intersects(shape, tris)]
        whole = shapely.contains_properly(shape, hit)
        for t in hit[whole]:
            c = list(t.exterior.coords)[:3]
            self.tri(*c, extra=(angle(t.centroid.x, t.centroid.y),) if angle else ())
        cut = shapely.intersection(shape, hit[~whole])
        for g in cut:
            for p in pieces(g, 0.0004):
                extra = (angle(p.centroid.x, p.centroid.y),) if angle else ()
                for t in shapely.constrained_delaunay_triangles(p).geoms:
                    c = list(t.exterior.coords)[:3]
                    if (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) < 0:
                        c = [c[0], c[2], c[1]]
                    self.tri(*c, extra=extra)
