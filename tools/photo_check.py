#!/usr/bin/env python3
"""Measures the finished map against GovMap's aerial photo. Only `apply` changes the map's inputs. No network.

  .venv/bin/python tools/photo_check.py run                       every tile that is saved, about two minutes
  .venv/bin/python tools/photo_check.py run --only houses         one part: houses, roads, trees, pools, new
  .venv/bin/python tools/photo_check.py look <verdict or ids>     a sheet of pictures in out/photo_check/
  .venv/bin/python tools/photo_check.py apply                     puts the proposal into data/fixes/buildings.json

Before `apply`, look at every house (`look move`, `look shape`, `look gone`) and list the wrong ones in
data/report/photo_seen.json under "look". Then build the map again and run this again.

The proposal goes to data/report/photo_check.json: houses to move (metres east, north), houses that should get
GEY's outline (its id), houses that are gone. data/report/photo_seen.json holds what was decided by eye.

Needs out/map/ from `.venv/bin/python data/build/run.py 1_import 2_layout` and the tiles in public/map/photos/20.
What a photo can't show (walls, doors, heights, what is under trees) is not measured. A house counts as
wrong only from MOVE metres on: a roof can look slightly shifted in an aerial photo.
"""
import argparse
import json
import math
import random
import sys
import time
from collections import Counter
from multiprocessing import get_context
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely import STRtree, box
from shapely.affinity import translate
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
OUT, TILES = ROOT / "out" / "photo_check", ROOT / "public" / "map" / "photos" / "20"
SEEN, REPORT = ROOT / "data" / "report" / "photo_seen.json", ROOT / "data" / "report" / "photo_check.json"
FIXES = ROOT / "data" / "fixes" / "buildings.json"
REACH, STEP = 7.0, 0.25  # metres: how far a house is looked for, and in what steps
MOVE = 1.25  # metres: smaller differences can come from the photo itself
SURE, CLEAR, FAINT = 0.08, 0.80, 0.62  # lead over the next best place; strength of a clear outline, and of none at all
SHAPE = 0.08  # how much better GEY's outline must fit before ours counts as the wrong shape
DRIVE = {"residential", "tertiary", "secondary", "primary", "living_street", "unclassified"}

# Same frame as src/map/geo.ts: metres from the origin, x east, y north.
RAD, LAT, LON = math.pi / 180, 32.268, 34.88
_s2, _cos, _tan = math.sin(LAT * RAD) ** 2, math.cos(LAT * RAD), math.tan(LAT * RAD)
_ns = 6378137 * (1 - 0.00669437999014) / (1 - 0.00669437999014 * _s2) ** 1.5
_ew = 6378137 / math.sqrt(1 - 0.00669437999014 * _s2)


class Photo:
    """All saved tiles as one picture."""

    def __init__(self, folder):
        at = [(int(d.name), int(f.stem)) for d in folder.iterdir() if d.is_dir() for f in d.glob("*.jpg")] if folder.is_dir() else []
        if not at:
            sys.exit(f"FAIL no aerial tiles in {folder}")
        self.tx, self.ty = min(t[0] for t in at), min(t[1] for t in at)
        w, h = max(t[0] for t in at) - self.tx + 1, max(t[1] for t in at) - self.ty + 1
        self.saved, self.rgb = np.zeros((h, w), bool), np.zeros((h * 256, w * 256, 3), np.uint8)
        for x, y in at:
            i, j = x - self.tx, y - self.ty
            self.rgb[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = np.asarray(Image.open(folder / str(x) / f"{y}.jpg").convert("RGB"))
            self.saved[j, i] = True
        self.scale = float(np.linalg.norm(self.px([1, 0]) - self.px([0, 0])))  # pixels in a metre

    def px(self, points):
        p = np.asarray(points, float)
        x, y = p[..., 0], p[..., 1]
        d = (y - _tan * x * x / (2 * _ew)) / _ns
        lon, lat, n = LON + x / (_ew * _cos * (1 - _tan * d)) / RAD, LAT + d / RAD, 2**20
        return np.stack([((lon + 180) / 360 * n - self.tx) * 256, ((1 - np.arcsinh(np.tan(lat * RAD)) / math.pi) / 2 * n - self.ty) * 256], -1)

    def metres(self, u, v):
        """Back from pixels, by the straight line that is right within centimetres around the place itself."""
        p = np.array([0.0, 0.0])
        for _ in range(4):
            e = np.array([u, v]) - self.px(p)
            p = p + e / self.scale * [1, -1]
        return p

    def has(self, points):
        q = np.floor(self.px(points) / 256).astype(int).reshape(-1, 2)
        h, w = self.saved.shape
        return bool(np.all((q >= 0) & (q < [w, h])) and self.saved[q[:, 1], q[:, 0]].all())

    def cut(self, bounds, margin):
        x0, y0, x1, y1 = bounds
        a, b = self.px([[x0 - margin, y1 + margin], [x1 + margin, y0 - margin]]).astype(int)
        a = np.maximum(a, 0)
        return self.rgb[a[1]:b[1], a[0]:b[0]], a

    def sample(self, points):
        q = np.round(self.px(points)).astype(int)
        h, w = self.rgb.shape[:2]
        return self.rgb[q[..., 1].clip(0, h - 1), q[..., 0].clip(0, w - 1)]


def edges(rgb):
    """How fast the picture changes to the east and to the north, per colour. Square roots even out sun and shade."""
    a = np.sqrt(rgb.astype(np.float32))
    return np.stack([np.stack([ndi.gaussian_filter(a[..., c], 2, order=(0, 1)), -ndi.gaussian_filter(a[..., c], 2, order=(1, 0))]) for c in range(3)])


def outline(rings):
    p = unary_union([Polygon(r).buffer(0.05, join_style=2) for r in rings if len(r) > 2])
    biggest = lambda g: max(getattr(g, "geoms", [g]), key=lambda q: q.area)
    return biggest(Polygon(biggest(p).exterior).buffer(-0.05, join_style=2))


GX, GY = np.meshgrid(np.arange(-REACH, REACH + 1e-6, STEP), np.arange(-REACH, REACH + 1e-6, STEP))


def fit(photo, shape, field):
    """Strength of the edges under the outline, for every place within REACH. A wall gives one steady change along
    its whole length; leaves and cars change this way and that and cancel out."""
    G, at = field
    total, length, (h, w), c = np.zeros(GX.shape, np.float32), 0.0, G.shape[2:], list(shape.exterior.coords)
    for a, b in zip(np.array(c), np.array(c)[1:]):
        L = float(np.hypot(*(b - a)))
        if L < 1:
            continue
        t, parts = (b - a) / L, max(1, round(L / 4))
        for k in range(parts):
            m = max(3, int(L / parts / 0.4))
            q = photo.px(a + np.outer((k + (np.arange(m) + 0.5) / m) / parts, b - a)) - at
            u = np.round(q[:, 0][:, None, None] + GX * photo.scale).astype(int).clip(0, w - 1)
            v = np.round(q[:, 1][:, None, None] - GY * photo.scale).astype(int).clip(0, h - 1)
            total += np.minimum(sum(np.abs((G[c][0][v, u] * t[1] - G[c][1][v, u] * t[0]).mean(0)) for c in range(3)), 1.2) * (L / parts)
            length += L / parts
    return total / max(length, 0.1)


def best(S):
    """The best place: dx, dy, strength, and its lead over the best place somewhere else."""
    T = S - 0.012 * np.hypot(GX, GY)  # of two equal places the nearer one is more likely
    i = np.unravel_index(T.argmax(), T.shape)
    return float(GX[i]), float(GY[i]), float(S[i]), float(T[i] - T[np.hypot(GX - GX[i], GY - GY[i]) > 1.5].max())


def greens(rgb, least=0.035):
    """Leaves and grass: more green than the mean of red and blue."""
    a = rgb.astype(np.int16)
    return 2 * a[..., 1] - a[..., 0] - a[..., 2] > least * a.sum(-1)


def inside(photo, shape, test):
    rgb, at = photo.cut(shape.bounds, 0.5)
    mask = Image.new("1", (rgb.shape[1], rgb.shape[0]))
    ImageDraw.Draw(mask).polygon([tuple(p) for p in photo.px(list(shape.exterior.coords)) - at], fill=1)
    m = np.asarray(mask)
    return float(test(rgb)[m].mean()) if m.any() else 0.0


def house(job):
    n, rings, theirs = job
    p = outline(rings)
    rgb, at = PHOTO.cut(p.bounds, REACH + 8)
    field, centre = (edges(rgb), at), GX.shape[0] // 2
    S = fit(PHOTO, p, field)
    dx, dy, peak, lead = best(S)
    r = {"id": n, "at": [round(p.centroid.x, 1), round(p.centroid.y, 1)], "area": round(p.area), "now": round(float(S[centre, centre]), 2), "peak": round(peak, 2), "lead": round(lead, 2),
         "move": [dx, dy], "haze": float(np.ptp(np.percentile(rgb.mean(-1), [5, 95]))) < 70}
    r["green"] = round(inside(PHOTO, translate(p, dx, dy), greens), 2)
    d, gey = math.hypot(dx, dy), None
    if theirs:
        g = Polygon(theirs[1]).buffer(0)
        g = max(getattr(g, "geoms", [g]), key=lambda q: q.area)
        G = fit(PHOTO, g, field)
        x, y, top, l2 = best(G)
        gey = {"id": theirs[0], "now": round(float(G[centre, centre]), 2), "peak": round(top, 2), "lead": round(l2, 2), "off": [x, y], "green": round(inside(PHOTO, g, greens), 2)}
        # what our outline lacks or has too much once it stands where the photo shows it
        q = translate(p, dx, dy)
        gey["same"] = round(q.intersection(g).area / q.union(g).area, 2)
        r["gey"] = gey
    r["verdict"] = judge(r)
    return r


def judge(r):
    """What the numbers of one house mean. Only a place that two signs agree on counts as sure."""
    g, d, still = r.get("gey"), math.hypot(*r["move"]), r["now"] >= r["peak"] - 0.1
    fits = g and math.hypot(*g["off"]) < 0.8 and g["now"] >= FAINT  # GEY's outline lies on the edges of a roof as it is
    if r["haze"]:
        return "haze"
    if r["peak"] < FAINT and not fits:
        return "covered" if r["green"] > 0.6 else "look"  # covered: under trees, or not there any more
    if fits and g["same"] < 0.85 and g["now"] - r["peak"] > SHAPE:
        return "shape"  # ours fits nowhere as well as GEY's
    if fits and g["same"] < 0.75 and g["now"] > r["now"] + 0.05 and g["green"] < 0.4:
        return "shape"
    if (d < MOVE and r["peak"] >= FAINT) or (still and r["now"] >= FAINT):
        return "ok"
    if d >= MOVE and fits and g["same"] > 0.7 and r["peak"] >= FAINT:
        return "move"  # two outlines, drawn apart from each other, point to the same place
    against = g["now"] >= FAINT and g["same"] < 0.7 if g else r["now"] >= 0.5  # another outline, or ours as it is, also has edges under it
    if d >= MOVE and r["peak"] >= CLEAR and r["lead"] >= (SURE if d < 3 else 2.5 * SURE) and not against and r["green"] < 0.6:
        return "move"
    if fits and g["now"] - r["now"] > 0.15 and g["green"] < 0.4:
        return "shape"
    return "look"


def houses(town):
    gey, groups, jobs = town["gey"], {}, []
    shapes = [Polygon(b["ring"]).buffer(0) for b in gey]
    tree = STRtree(shapes)
    for b in town["buildings"]:
        groups.setdefault(b.get("annexOf", b["id"]), []).append(b["ring"])
    for n, rings in groups.items():
        if not all(PHOTO.has(r) for r in rings):
            continue
        p = outline(rings)
        near = max(((p.intersection(shapes[k]).area / p.union(shapes[k]).area, int(k)) for k in tree.query(p)), default=(0, 0))
        k = near[1]
        jobs.append((n, rings, (gey[k]["id"], gey[k]["ring"]) if near[0] > 0.15 and PHOTO.has(gey[k]["ring"]) else None))
    return spread(house, jobs)


def road(job):
    """One stretch of 20 m: the picture along it is pressed into one line across, so that cars and shadows fade."""
    n, a, b, left, right = job
    a, b = np.array(a), np.array(b)
    t = (b - a) / np.hypot(*(b - a))
    side, along = np.array([-t[1], t[0]]), np.linspace(0, 1, 60)
    across = np.arange(-right - 5, left + 5, 0.125)
    strip = np.sqrt(PHOTO.sample((a + np.outer(along, b - a))[:, None, :] + across[None, :, None] * side).astype(np.float32))
    line = np.median(strip, axis=0)
    change = np.abs(ndi.gaussian_filter1d(line, 2, axis=0, order=1)).sum(-1)
    out = {"road": n, "at": [round(v, 1) for v in (a + b) / 2], "to": [round(v, 2) for v in side]}
    for name, at in (("left", left), ("right", -right)):
        near = np.abs(across - at) <= 4
        score = np.where(near, change - 0.004 * np.abs(across - at), 0)
        k = int(score.argmax())
        rest = score[np.abs(across - across[k]) > 0.6].max()
        out[name] = [round(float(across[k] - at) * (1 if name == "left" else -1), 2), round(float(score[k]), 3), round(float(score[k] / max(rest, 1e-6)), 2)]
    out["sure"] = all(q[1] > 0.12 and q[2] > 1.15 for q in (out["left"], out["right"]))
    return out


def street(n, rows):
    """One street from its stretches. A single stretch is easily fooled by parked cars or a paved strip, a street
    whose stretches all say the same is not."""
    rows = [r for r in rows if r["sure"]]
    if len(rows) < 3:
        return "unclear", None
    aside = np.array([(r["left"][0] - r["right"][0]) / 2 for r in rows])
    wider = np.array([r["left"][0] + r["right"][0] for r in rows])
    say = [round(float(np.median(aside)), 1), round(float(np.median(wider)), 1)]
    agree = lambda v: np.median(np.abs(v - np.median(v))) < 0.5
    if not (agree(aside) and agree(wider)):
        return "unclear", say
    return ("ok" if abs(say[0]) < 0.75 and abs(say[1]) < 1.5 else "look"), say


def roads(town):
    tar = [Polygon(p[0], p[1:]).buffer(0) for p in town["asphalt"]]
    lines = [(r["id"], LineString(r["pts"])) for r in town["roads"] if r["class"] in DRIVE and len(r["pts"]) > 1]
    tree, jobs = STRtree([q for _, q in lines]), []
    for i, (n, L) in enumerate(lines):
        for s in np.arange(12, L.length - 32, 20):
            a, b = L.interpolate(s), L.interpolate(s + 20)
            bit = LineString([a, b])
            if bit.length < 19.6 or not PHOTO.has([[a.x, a.y], [b.x, b.y]]) or any(lines[k][1].distance(bit) < 9 for k in tree.query(bit.buffer(9)) if k != i):
                continue
            m, t = bit.interpolate(10), np.array([b.x - a.x, b.y - a.y]) / bit.length
            reach = []
            for sign in (1, -1):
                ray = LineString([m, (m.x - sign * t[1] * 15, m.y + sign * t[0] * 15)])
                on = [g for p in tar for g in getattr(ray.intersection(p), "geoms", [ray.intersection(p)]) if not g.is_empty and g.distance(m) < 0.05]
                reach.append(max((g.length for g in on), default=0))
            if min(reach) > 1 and max(reach) < 14:
                jobs.append((n, (a.x, a.y), (b.x, b.y), reach[0], reach[1]))
    rows, by = spread(road, jobs), {}
    for r in rows:
        by.setdefault(r["road"], []).append(r)
    out = []
    for n, part in by.items():
        verdict, say = street(n, part)
        out.append({"road": n, "at": part[len(part) // 2]["at"], "metres": 20 * len(part), "aside": say and say[0], "wider": say and say[1], "verdict": verdict})
    return out


def squares(town):
    """The saved tiles, for everything that is found by its colour."""
    return [(int(i), int(j)) for j, i in np.argwhere(PHOTO.saved)]


def around(i, j, m):
    """A tile with a margin of m pixels: the picture, its corner, and a test for points that belong to the tile itself."""
    u0, v0 = max(i * 256 - m, 0), max(j * 256 - m, 0)
    mine = lambda u, v: i * 256 <= u + u0 < i * 256 + 256 and j * 256 <= v + v0 < j * 256 + 256
    return PHOTO.rgb[v0:j * 256 + 256 + m, u0:i * 256 + 256 + m], u0, v0, mine


def blobs(mask, least):
    lab, n = ndi.label(mask)
    size = ndi.sum_labels(mask, lab, np.arange(1, n + 1)) / PHOTO.scale**2 if n else []
    return [(k + 1, s) for k, s in enumerate(size) if s >= least], lab


def basin(u, v):
    """The outline of a pool from its pixels: a right-angled one where it is nearly that, otherwise its rounded shape."""
    p = np.array([PHOTO.metres(float(a), float(b)) for a, b in zip(u[::3], v[::3], strict=True)])
    whole = MultiPoint(p).buffer(0.35).buffer(-0.2)
    box, hull = whole.minimum_rotated_rectangle, whole.convex_hull
    shape = box if whole.area > 0.8 * box.area else hull if whole.area > 0.85 * hull.area else whole.buffer(0.6).buffer(-0.6)
    shape = max(shape.geoms, key=lambda q: q.area) if hasattr(shape, "geoms") else shape
    return [[round(x, 2), round(y, 2)] for x, y in shape.simplify(0.15).exterior.coords[:-1]]


def pool_square(at):
    """Pool water is nearer to green than blue tarpaulins and shade sails are. Round every surely blue patch the whole basin is taken, with its shaded and pale parts."""
    rgb, u0, v0, mine = around(*at, 260)
    a = ndi.uniform_filter(rgb.astype(np.float32), (3, 3, 1))
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    water = (b - r > 24) & (g - r > 16) & (b > 55) & (g - r > 0.8 * (b - g))
    sure = ndi.binary_opening((b - r > 36) & (g - r > 1.2 * (b - g)) & (g - r > 24) & (b > 75), iterations=3)
    lab, _ = ndi.label(ndi.binary_opening(water, iterations=3))
    out = []
    for k in np.unique(lab[sure]):
        v, u = np.nonzero(lab == k)
        if not k or len(u) < 7 * PHOTO.scale**2 or len(u) > 420 * PHOTO.scale**2 or not mine(u.mean(), v.mean()):
            continue
        c = PHOTO.metres(u0 + u.mean(), v0 + v.mean())
        out.append({"at": [round(float(q), 1) for q in c], "area": round(len(u) / PHOTO.scale**2), "colour": [int(q) for q in rgb[v, u].mean(0)], "ring": basin(u0 + u, v0 + v)})
    return out


def pools(town):
    found = [p for q in spread(pool_square, squares(town)) for p in q]
    body = STRtree([Polygon(b["ring"]).buffer(0) for b in town["buildings"]])
    water = STRtree([Polygon(s[0]).buffer(2) for w in town["water"] for s in w])
    for p in found:
        q = Point(p["at"])
        p["verdict"] = "on a house" if len(body.query(q, "intersects")) else "in the map's list" if len(water.query(q, "intersects")) else "not in the map"
    return found


def tree_square(at):
    """Which trees of the map stand where the photo has leaves, and how much canopy has no tree near it."""
    rgb, u0, v0, mine = around(*at, 40)
    x0, y0 = PHOTO.metres(u0, v0 + rgb.shape[0])
    x1, y1 = PHOTO.metres(u0 + rgb.shape[1], v0)
    green = greens(rgb)
    light = ndi.gaussian_filter(rgb.mean(-1).astype(np.float32), 1)
    rough = np.sqrt(np.maximum(ndi.uniform_filter(light**2, 13) - ndi.uniform_filter(light, 13) ** 2, 0))
    leaves = ndi.binary_opening(ndi.uniform_filter((greens(rgb, 0.06) & (rough > 7) & (light < 125)).astype(np.float32), 9) > 0.5, iterations=5)
    share = ndi.uniform_filter(green.astype(np.float32), 25)
    near, here, bare = np.ones(leaves.shape, bool), 0, []
    for q in (q for q in TREES if x0 <= q[0] < x1 and y0 <= q[1] < y1):
        u, v = np.floor(PHOTO.px(q[:2]) - [u0, v0]).astype(int)
        if 0 <= u < leaves.shape[1] and 0 <= v < leaves.shape[0]:
            near[v, u] = False
            if mine(u, v):
                here += 1
                if share[v, u] < 0.08:
                    bare.append([round(q[0], 1), round(q[1], 1), q[3]])
    far = ndi.distance_transform_edt(near) > 4 * PHOTO.scale
    miss, (found, lab) = [], blobs(leaves & far, 10)
    for k, s in found:
        v, u = np.nonzero(lab == k)
        if mine(u.mean(), v.mean()):
            c = PHOTO.metres(u0 + u.mean(), v0 + v.mean())
            miss.append([round(float(c[0]), 1), round(float(c[1]), 1), round(float(s))])
    return {"trees": here, "bare": bare, "missing": miss, "canopy": round(float(leaves.mean()), 3)}


def trees(town):
    global TREES
    TREES = [t for t in town["trees"]] + [[*t[:3], 9] for k in ("palm_trunk", "ey_cypress") for t in town["places"][k]]
    return spread(tree_square, squares(town))


def new_square(at):
    """Roof-like places without a house: big, evenly coloured, straight-edged, not green, not road."""
    rgb, u0, v0, mine = around(*at, 200)
    high, wide = rgb.shape[:2]
    a = ndi.gaussian_filter(rgb.astype(np.float32), (2, 2, 0))
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    light = a.mean(-1)
    taken = Image.new("1", (rgb.shape[1], rgb.shape[0]))
    draw, (x0, y0), (x1, y1) = ImageDraw.Draw(taken), PHOTO.metres(u0, v0 + high), PHOTO.metres(u0 + wide, v0)
    for k in TAKEN[0].query(box(x0, y0, x1, y1)):
        for p in getattr(TAKEN[1][k], "geoms", [TAKEN[1][k]]):
            draw.polygon([tuple(q) for q in PHOTO.px(list(p.exterior.coords)) - [u0, v0]], fill=1)
    pale = (light > 165) & (r - b < 40) & (r - b > -40)  # red roofs look too much like red soil to be found by colour
    out = []
    for name, m in (("pale", pale),):
        m = ndi.binary_opening(m & ~np.asarray(taken), iterations=6)
        found, lab = blobs(m, 45)
        for k, s in found:
            v, u = np.nonzero(lab == k)
            rect = LineString(np.stack([u, v], -1)[::7]).convex_hull.minimum_rotated_rectangle
            if mine(u.mean(), v.mean()) and rect.geom_type == "Polygon" and s < 1500 and s * PHOTO.scale**2 / rect.area > 0.72:
                c = PHOTO.metres(u0 + rect.centroid.x, v0 + rect.centroid.y)
                out.append({"at": [round(float(q), 1) for q in c], "area": round(float(s)), "roof": name, "fill": round(s * PHOTO.scale**2 / rect.area, 2), "verdict": "look"})
    return out


def known(job):
    """A house GEY has and our map doesn't: does its outline lie on the edges of a roof?"""
    n, ring = job
    p = outline([ring])
    rgb, at = PHOTO.cut(p.bounds, REACH + 2)
    S, c = fit(PHOTO, p, (edges(rgb), at)), GX.shape[0] // 2
    dx, dy, peak, _ = best(S)
    clear = float(S[c, c]) >= CLEAR and math.hypot(dx, dy) < 0.8 and inside(PHOTO, p, greens) < 0.4
    return {"at": [round(p.centroid.x, 1), round(p.centroid.y, 1)], "gey": n, "area": round(p.area), "now": round(float(S[c, c]), 2), "roof": "gey", "verdict": "missing" if clear else "look"}


def new(town):
    global TAKEN
    ours = unary_union([Polygon(b["ring"]).buffer(0) for b in town["buildings"]])
    lack = [(b["id"], b["ring"]) for b in town["gey"] for p in [Polygon(b["ring"]).buffer(0)] if p.area > 25 and PHOTO.has(b["ring"]) and ours.intersection(p).area < 0.25 * p.area]
    shapes = [Polygon(b["ring"]).buffer(1.5) for b in town["buildings"]] + [Polygon(p[0], p[1:]).buffer(1) for p in town["asphalt"]]
    cells = []
    for s in shapes:  # the asphalt is one huge shape with holes: cut it up so that the holes stay open
        if s.interiors:
            x0, y0, x1, y1 = s.bounds
            cells += [c for x in np.arange(x0, x1, 40) for y in np.arange(y0, y1, 40) for c in [s.intersection(box(x, y, x + 40, y + 40))] if not c.is_empty]
        else:
            cells.append(s)
    flat = []
    for c in cells:
        todo = [q for q in getattr(c, "geoms", [c]) if q.geom_type == "Polygon"]
        while todo:
            q = todo.pop()
            if q.interiors:
                x0, y0, x1, y1 = q.bounds
                mid = q.interiors[0].centroid.x
                todo += [z for half in (box(x0, y0, mid, y1), box(mid, y0, x1, y1)) for z in getattr(q.intersection(half), "geoms", [q.intersection(half)]) if z.geom_type == "Polygon" and z.area > 0.1]
            else:
                flat.append(q)
    TAKEN = (STRtree(flat), flat)
    return spread(known, lack) + [p for q in spread(new_square, squares(town)) for p in q]


def spread(work, jobs):
    with get_context("fork").Pool() as pool:
        return pool.map(work, jobs, chunksize=max(1, min(20, len(jobs) // 16)))


def load():
    read = lambda p: json.loads((ROOT / p).read_text(encoding="utf-8")) if (ROOT / p).exists() else sys.exit(f"FAIL missing input: {p}")
    lay, first = read("out/map/2_layout.json"), read("out/map/1_import.json")
    return {"buildings": lay["buildings"], "asphalt": lay["asphalt"], "sidewalk": lay["sidewalk"], "trees": lay["trees"], "places": lay["places"], "report": lay["report"],
            "gey": first["gey"]["buildings"], "roads": first["wc"]["roads"], "water": read("data/in/wc/landuse.json")["water"]}


def seen(rows):
    """What was decided by eye wins over the script. Every house in that list must exist and be measured."""
    by = {r["id"]: r for r in rows}
    eye = json.loads(SEEN.read_text(encoding="utf-8"))["houses"]
    lost = [n for ids in eye.values() for n in ids if n not in by]
    if lost:
        sys.exit(f"FAIL {SEEN.name} names houses that were not measured: {lost[:20]}")
    for verdict, ids in eye.items():
        for n in ids:
            by[n]["verdict"], by[n]["eye"] = verdict, True
    return rows


def report(rows):
    """The proposal, small enough to read and to keep in git: what each wrong house should become."""
    of = lambda v: sorted((r for r in rows if r["verdict"] == v), key=lambda r: r["id"])
    part = {
        "counts": dict(Counter(r["verdict"] for r in rows).most_common()),
        "move": {str(r["id"]): r["move"] for r in of("move")},
        "shape": {str(r["id"]): r["gey"]["id"] for r in of("shape")},
        "gone": [r["id"] for r in of("gone")],
        "unclear": [r["id"] for r in of("unclear")],
    }
    body = ",\n".join(f" {json.dumps(k)}: {json.dumps(v)}" for k, v in part.items())
    REPORT.write_text("{\n" + body + "\n}\n", encoding="utf-8")


def shifted(points, dx, dy):
    return [[round(p[0] + dx, 2), round(p[1] + dy, 2), *p[2:]] for p in points]


def fixed(fixes, found, first, now):
    """The corrections with a proposal added. first, now: the corners White City gave each house, and the ones the map has.

    The build moves a house from its first place, the proposal counts from where it stands now. A house with an
    outline of its own, or one traced on the photo, has no first place: its corners move. trace: new corners drawn by eye."""
    out = {**fixes, **{k: dict(fixes.get(k, {})) for k in ("move", "outline", "add", "roof")}}
    for n, (dx, dy) in found["move"].items():
        if n in out["replace"]:
            sys.exit(f"FAIL house {n} has a record of its own: change that by hand")
        if n in out["add"]:
            a = out["add"][n]
            out["add"][n] = {**a, **{k: shifted(a[k], dx, dy) for k in ("ring", "wings") if k in a}}
        elif n in out["outline"]:
            out["outline"][n] = shifted(now[int(n)], dx, dy)
        else:
            a, b = first[int(n)][0], now[int(n)][0]
            out["move"][n] = [round(b[0] - a[0] + dx, 2), round(b[1] - a[1] + dy, 2)]
        if len(out["roof"].get(n, [])) > 2:
            code, colour, wings = out["roof"][n]
            out["roof"][n] = [code, colour, shifted(wings, dx, dy)]
    for n, g in found["shape"].items():
        if n in out["replace"] or g in {v for k, v in out["outline"].items() if k != n and isinstance(v, str)}:
            sys.exit(f"FAIL house {n}: its record is replaced by hand, or another house has outline {g}")
    for n, g in {**found["shape"], **found.get("trace", {})}.items():
        if n in out["replace"]:
            sys.exit(f"FAIL house {n} has a record of its own: change that by hand")
        if n in out["add"]:
            if isinstance(g, str):
                sys.exit(f"FAIL house {n} was traced on the photo: give it corners, not the outline {g}")
            out["add"][n] = {**out["add"][n], "ring": g}
        else:
            out["outline"][n] = g
            out["move"].pop(n, None)
    out["remove"] = sorted({*out["remove"], *found["gone"]})
    for key in ("move", "outline"):
        out[key] = dict(sorted(out[key].items(), key=lambda q: int(q[0])))
    return out


def lines(d):
    """JSON with one house a line; lists and the short tables stay on one."""
    each = lambda v: "{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(q, ensure_ascii=False)}" for k, q in v.items()) + "\n }"
    body = (f" {json.dumps(k)}: {each(v) if k in ('move', 'outline', 'replace', 'add') else json.dumps(v, ensure_ascii=False)}" for k, v in d.items())
    return "{\n" + ",\n".join(body) + "\n}\n"


def apply():
    read = lambda p: json.loads(p.read_text(encoding="utf-8"))
    found, corners = read(REPORT), lambda f, k: {b["id"]: b["ring"] for b in f(read(ROOT / "out" / "map" / k))}
    first, now = corners(lambda d: d["wc"]["buildings"], "1_import.json"), corners(lambda d: d["buildings"], "2_layout.json")
    FIXES.write_text(lines(fixed(read(FIXES), found, first, now)), encoding="utf-8")
    # what is in the map now is no longer a proposal
    eye = read(SEEN)
    eye["houses"] = {k: v for k, v in eye["houses"].items() if k not in ("move", "shape", "gone")}
    SEEN.write_text("{\n" + ",\n".join(f" {json.dumps(k)}: {json.dumps(v)}" for k, v in eye.items()) + "\n}\n", encoding="utf-8")
    print(f"PASS {len(found['move'])} houses moved, {len(found['shape']) + len(found.get('trace', {}))} outlines, {len(found['gone'])} removed: now build the map and run this again")


PARTS = {"houses": houses, "roads": roads, "trees": trees, "pools": pools, "new": new}


def run(only):
    town = load()
    OUT.mkdir(parents=True, exist_ok=True)
    for name in only or PARTS:
        t = time.time()
        rows = PARTS[name](town)
        if name == "houses":
            report(seen(rows))
        (OUT / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
        note = f"{sum(q['trees'] for q in rows)} trees, {sum(len(q['bare']) for q in rows)} with no green under them, {sum(len(q['missing']) for q in rows)} places with leaves and no tree" if name == "trees" else ", ".join(f"{v} {k}" for k, v in Counter(r["verdict"] for r in rows).most_common())
        print(f"PASS {name}: {len(rows)} measured: {note} ({time.time() - t:.0f} s)")


def picture(town, x, y, half, size, label, shift=None, own=()):
    c, k = PHOTO.px([x, y]), size / (2 * half * PHOTO.scale)
    a = c - half * PHOTO.scale
    im = Image.fromarray(PHOTO.rgb[max(int(a[1]), 0):int(a[1] + 2 * half * PHOTO.scale), max(int(a[0]), 0):int(a[0] + 2 * half * PHOTO.scale)]).resize((size, size))
    d = ImageDraw.Draw(im)
    near = lambda ring: abs(ring[0][0] - x) < half * 3 and abs(ring[0][1] - y) < half * 3
    line = lambda ring, colour, w=2: d.line([tuple((p - a) * k) for p in PHOTO.px(list(ring) + [ring[0]])], fill=colour, width=w)
    for q in town["asphalt"]:
        for ring in q:
            line(ring, "#ff9f1c", 1) if any(abs(p[0] - x) < 2 * half and abs(p[1] - y) < 2 * half for p in ring) else None
    for b in town["gey"]:
        if near(b["ring"]):
            line(b["ring"], "#00e5ff", 1)
    for b in town["buildings"]:
        if near(b["ring"]):
            mine = b.get("annexOf", b["id"]) in own
            line(b["ring"], "#ff2020" if mine else "#ffe600", 2 if mine else 1)
            if mine and shift:
                line([[p[0] + shift[0], p[1] + shift[1]] for p in b["ring"]], "#30ff30", 2)
    d.rectangle((0, 0, 7 * len(label) + 6, 14), fill="black")
    d.text((3, 1), label, fill="white")
    return im


def look(what, part, start, count, shuffle, columns):
    town, rows = load(), json.loads((OUT / f"{part}.json").read_text())
    if part == "trees":
        rows = [{"at": q[:2], "verdict": k, "area": q[2]} for r in rows for k in ("bare", "missing") for q in r[k]]
    rows = [r for r in rows if r["verdict"] in what or str(r.get("id")) in what]
    if shuffle:
        random.Random(shuffle).shuffle(rows)
    cells, size = [], 1800 // columns
    for r in rows[start:start + count]:
        text = {"houses": lambda: f"{r['id']} {r['verdict']} {r['peak']}/{r['lead']}", "roads": lambda: f"{r['road']} aside {r['aside']} wider {r['wider']}"}.get(part, lambda: f"{r['at'][0]:.0f},{r['at'][1]:.0f} {r.get('roof', '')}{r['area']}")()
        cells.append(picture(town, *r["at"], 17 if part != "trees" else 10, size, text, r.get("move"), {r.get("id")}))
    if not cells:
        sys.exit("FAIL nothing to show")
    sheet = Image.new("RGB", (columns * size, math.ceil(len(cells) / columns) * size))
    for n, c in enumerate(cells):
        sheet.paste(c, (n % columns * size, n // columns * size))
    sheet.save(OUT / "look.jpg", quality=88)
    print(f"PASS {len(cells)} pictures in {OUT / 'look.jpg'}. Red: our house. Green: where the photo has it. Blue: GEY. Yellow: our other houses. Orange: our asphalt.")


def main():
    global PHOTO
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("job", choices=["run", "look", "apply"])
    ap.add_argument("what", nargs="*")
    ap.add_argument("--only", nargs="*", choices=list(PARTS))
    ap.add_argument("--part", default="houses", choices=list(PARTS))
    ap.add_argument("--columns", type=int, default=5)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--count", type=int, default=20)
    ap.add_argument("--shuffle", type=int, default=0, help="a number: a random sample, the same one every time")
    ap.add_argument("--tiles", type=Path, default=TILES)
    a = ap.parse_args()
    if a.job == "apply":
        return apply()
    PHOTO = Photo(a.tiles)
    run(a.only) if a.job == "run" else look(set(a.what), a.part, a.start, a.count, a.shuffle, a.columns)


if __name__ == "__main__":
    main()
