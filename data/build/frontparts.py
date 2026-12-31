"""Parts of a building that its own model can't have: round pillars, canopies, a curved front, a glass pyramid, one long sloping roof. Used by hadassim.py."""
import math

import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from yardparts import tone


def column(k, x, y, radius, low, high, bands, band=0.36, sides=14):
    """A round pillar in rings of two colours, between two heights over the sea."""
    n, ring = max(1, round((high - low) / band)), [(x + radius * math.cos(a), y + radius * math.sin(a)) for a in np.arange(sides) * 2 * math.pi / sides]
    for c in (0, 1):
        tris = []
        for j in range(c, n, 2):
            a, b = low + (high - low) * j / n, low + (high - low) * (j + 1) / n
            for p, q in zip(ring, ring[1:] + ring[:1]):
                tris += [((*p, a), (*q, a), (*q, b)), ((*p, a), (*q, b), (*p, b))]
        k.triangles("paint", bands[c], tris)


def prism(k, ring, low, high, color, surface="paint", under=None, top=None, hole=None):
    """A body with any outline, between two heights over the sea; its under side and top can have their own colour, and a hole can go through it."""
    shape = orient(Polygon(ring, [hole] if hole else []))
    sides = [s for r in (shape.exterior, *shape.interiors) for s in zip(r.coords, r.coords[1:])]
    k.triangles(surface, color, [t for p, q in sides for t in (((*p, low), (*q, low), (*q, high)), ((*p, low), (*q, high), (*p, high)))])
    faces = [list(orient(q).exterior.coords)[:3] for q in constrained_delaunay_triangles(shape).geoms]
    k.triangles("paint" if surface == "brick" else surface, top or color, [tuple((*p, high) for p in t) for t in faces])
    k.triangles("paint", under or color, [tuple((*p, low) for p in t[::-1]) for t in faces])


def arc(a, m, b, n):
    """n + 1 points on the circle through three places, from the first to the last."""
    (ax, ay), (mx, my), (bx, by) = a, m, b
    d = 2 * (ax * (my - by) + mx * (by - ay) + bx * (ay - my))
    p, q, r = ax * ax + ay * ay, mx * mx + my * my, bx * bx + by * by
    cx, cy = (p * (my - by) + q * (by - ay) + r * (ay - my)) / d, (p * (bx - mx) + q * (ax - bx) + r * (mx - ax)) / d
    s, e, w = (math.atan2(y - cy, x - cx) for x, y in (a, b, m))
    e, w = ((v - s) % (2 * math.pi) for v in (e, w))
    e = e if w < e else e - 2 * math.pi
    size = math.hypot(ax - cx, ay - cy)
    return [(cx + size * math.cos(s + e * i / n), cy + size * math.sin(s + e * i / n)) for i in range(n + 1)]


def bow(k, a, m, b, n, thick, low, high, color, surface="paint", out=0, posts=None, rows=0, holes=None):
    """A wall along a curve, between two heights over the sea. `out` moves it to its left. With posts it is a window: panes with bars of that colour; `holes` puts small dark openings at that height."""
    pts = arc(a, m, b, n)
    for p, q in zip(pts, pts[1:]):
        l, deg = math.dist(p, q), math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
        k.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, deg, 0)
        k.box(surface, 0, out, low, l + 0.06, thick, high - low, color)
        if holes:
            k.box("paint", 0, out + thick / 2, holes, 0.18, 0.03, 0.18, "#4d5a62")
        if posts:
            k.box("paint", -l / 2, out, low, 0.07, thick + 0.08, high - low, posts)
            for i in range(rows + 1):
                k.box("paint", 0, out, low + (high - low - 0.06) * i / rows, l + 0.04, thick + 0.08, 0.06, posts)


def pyramid(k, x, y, deg, size, low, high, glass="#7f97a8", bars="#e4e2da"):
    """A glass pyramid with white bars, from a height over the sea."""
    k.at(x, y, deg, 0)
    c, top = [(*k.point(u * size / 2, v * size / 2), low) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], np.array([x, y, high])
    c = [np.array(p) for p in c]
    k.triangles("glass", glass, [(a, b, top) for a, b in zip(c, c[1:] + c[:1])])
    strips = []
    for a, b in zip(c, c[1:] + c[:1]):
        n = np.cross(b - a, top - a)
        up, side = 0.03 * n / np.linalg.norm(n), 0.05 * (b - a) / np.linalg.norm(b - a)
        lines = [(a, top), (b, top)] + [(a + (b - a) * t, top + ((a if t < 0.5 else b) - top) * abs(t - 0.5) * 2) for t in (0.25, 0.5, 0.75)]
        for p, q in lines:
            strips += [(p - side + up, p + side + up, q + side + up), (p - side + up, q + side + up, q - side + up)]
        rise = 0.05 * (top - (a + b) / 2) / np.linalg.norm(top - (a + b) / 2)
        for t in (0.02, 0.34, 0.66):
            p, q = a + (top - a) * t, b + (top - b) * t
            strips += [(p + up, q + up, q + up + 2 * rise), (p + up, q + up + 2 * rise, p + up + 2 * rise)]
    k.triangles("paint", bars, strips)


def leanto(k, a, b, deep, low, high, foot, wall_color, roof_color, windows, ends="#e9e3cf"):
    """The upper part of a long house under one sloping roof: its high wall with windows runs from a to b, the roof falls to its right."""
    l, deg = math.dist(a, b), math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    k.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, deg, 0)
    k.box("plaster", 0, -0.16, low, l, 0.3, high - low, wall_color)
    first, every, n, w, h, up = windows
    for i in range(n):
        u = -l / 2 + first + i * every
        k.box("glass", u, 0.0, up, w, 0.06, h, "#39434c")
        for v in (-w / 2, -w / 6, w / 6, w / 2):
            k.box("paint", u + v, 0.02, up, 0.06, 0.08, h, "#eeeeea")
        for v in (0, h - 0.05):
            k.box("paint", u, 0.02, up + v, w + 0.06, 0.08, 0.06, "#eeeeea")
        k.box("paint", u + every / 2, 0.14, low - 0.4, 0.18, 0.36, high - low + 0.4, wall_color)
    p = lambda u, v, z: (*k.point(u, v), z)
    s, e, far = -l / 2, l / 2, -deep
    gables = [(p(s, 0, low), p(s, 0, high), p(s, far, foot)), (p(s, 0, low), p(s, far, foot), p(s, far, min(low, foot))), (p(e, 0, low), p(e, far, foot), p(e, 0, high)), (p(e, 0, low), p(e, far, min(low, foot)), p(e, far, foot))]
    k.triangles("plaster", ends, [t for t in gables if np.linalg.norm(np.cross(np.subtract(t[1], t[0]), np.subtract(t[2], t[0]))) > 1e-3])
    fall, x0, x1, y0, y1 = (high - foot) / deep, s - 0.2, e + 0.2, 0.45, far - 0.1
    q = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    z = lambda v, t: high + 0.06 + v * fall + t
    top, under = [p(u, v, z(v, 0.12)) for u, v in q], [p(u, v, z(v, 0)) for u, v in q]
    k.triangles("roof", roof_color, [(top[0], top[2], top[1]), (top[0], top[3], top[2])])
    rim = [t for i in range(4) for j in [(i + 1) % 4] for t in ((under[i], top[j], under[j]), (under[i], top[i], top[j]))]
    k.triangles("paint", tone(roof_color, 0.55), [(under[0], under[1], under[2]), (under[0], under[2], under[3]), *rim])

PARTS = {f.__name__: f for f in (column, prism, bow, pyramid, leanto)}
