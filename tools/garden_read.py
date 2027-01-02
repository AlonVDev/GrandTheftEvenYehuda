"""Reads gardens from the aerial photo: what stands along each plot's edge, where the ground is paved, and where bushes grow.

    python3 tools/garden_read.py read all                       after `npm run map`; writes data/facts/gardens.json
    python3 tools/garden_read.py read <street in Hebrew> ...   only these streets
    python3 tools/garden_read.py look <street in Hebrew>       a sheet in out/gardens/: the photo with what was read
    python3 tools/garden_read.py look 24 [seed]                a sheet of that many gardens of the town, picked at random

In the whole town a garden is read where White City built no walls or hardly any plants; the rest keeps White City's, which was looked at from the street.

The photo shows from above where a wall, a hedge or a driveway is. It doesn't show how high a wall is or what it is made of: those are guesses ("walls" in the file)."""
import json
import math
import random
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
sys.path += [str(ROOT / "tools"), str(ROOT / "data/build")]
import photo_check as photo  # noqa: E402
from common import poly  # noqa: E402
from walls import one_kind, straight_runs  # noqa: E402

FILE, OUT = ROOT / "data/facts/gardens.json", ROOT / "out/gardens"
CELL = 0.2       # metres per cell of the reading
BAY = 1.5        # metres of edge judged at a time
DARK, PALE = 75, 105  # brightness: below is shadow, where nothing can be told; paving is above
LEAF = 0.45      # share of leaves over an edge that makes it a hedge
DRIVE = 2.4      # metres of paving across the edge that let a car in
SEEN = 7         # brightness a wall differs from the ground beside it, at least; less is no sign of a wall
SHORT = 3.0      # metres; a shorter stretch takes the type of its neighbour
BUILT = 12       # metres to a wall White City built that our build borrows from
THIN = 1.5       # bushes per 100 square metres; fewer is a garden White City left empty
FIELD = 2600     # square metres; a larger plot is a farm or a field, whose edge need not have a wall
SLAB = 4.0       # square metres of paving worth drawing
ROWS = [0, 2, 4, 5, 6, 7, 8, 9, 11, 12, 21, 58]  # bushes of plants.json common in the town's other gardens: which one is a guess
WALLS = {  # a guess: the types White City built most along gardens of this kind, in the pale colour of the copings in the photo
    "front": {"h": 1.1, "wall": "plaster"}, "fronthedge": {"h": 0.8, "wall": "plaster", "hedge": 1.35},
    "side": {"h": 1.6, "wall": "plaster"}, "sidehedge": {"h": 0.95, "wall": "stone", "hedge": 1.35},
}


def load():
    lay = json.loads((ROOT / "out/map/2_layout.json").read_text())
    numbers = json.loads((ROOT / "data/facts/addresses.json").read_text())["numbers"]
    return lay, numbers


def plots_of(lay, points):
    """The plots whose house carries one of these numbers, each with its outline."""
    at, out = [Point(q[1], q[2]) for q in points], []
    for p in lay["plots"]:
        if p["home"] and p["buildings"] and any(Polygon(p["rings"][0]).contains(q) for q in at):
            out.append((p["id"], Polygon(p["rings"][0]).buffer(0)))
    return out


def shapes_near(lay, key, zone):
    return unary_union([q for q in (Polygon(r[0], r[1:]).buffer(0) for r in lay[key]) if q.intersects(zone)])


class Reading:
    """The photo around one plot on a grid of CELL metres: leaves, grass, paving, or nothing to tell."""

    def __init__(self, zone):
        x0, y0, x1, y1 = zone.bounds
        self.x, self.y = np.arange(x0, x1, CELL) + CELL / 2, np.arange(y0, y1, CELL) + CELL / 2
        X, Y = np.meshgrid(self.x, self.y)
        self.X, self.Y = X, Y
        rgb = photo.PHOTO.sample(np.stack([X, Y], -1))
        v = ndi.uniform_filter(rgb.astype(float), (2, 2, 1))
        light = v.mean(-1)
        rough = np.sqrt(np.maximum(ndi.uniform_filter(light**2, 5) - ndi.uniform_filter(light, 5) ** 2, 0))
        green = photo.greens(v, 0.03)
        self.light, self.at = light, (x0, y0)
        self.leaf = green & ((rough > 9) | (light < 85))
        self.lawn = green & ~self.leaf
        self.paved = ~green & (light > PALE)
        self.known = green | (light > DARK)

    def line(self, a, b):
        """How much a strip along an edge differs from the ground on both sides of it: the coping of a wall, or its shadow."""
        d = math.hypot(b.x - a.x, b.y - a.y) or 1
        s, o = np.linspace(0, 1, max(3, int(d / CELL)))[:, None], np.arange(-1.6, 1.61, CELL)[None]
        x, y = a.x + (b.x - a.x) * s - (b.y - a.y) / d * o, a.y + (b.y - a.y) * s + (b.x - a.x) / d * o
        i, j = ((x - self.at[0]) / CELL).astype(int).clip(0, len(self.x) - 1), ((y - self.at[1]) / CELL).astype(int).clip(0, len(self.y) - 1)
        p = np.median(self.light[j, i], 0)
        k = np.arange(3, len(p) - 3)
        return float(np.abs(p[k] - (p[k - 3] + p[k + 3]) / 2).max())

    def share(self, mask, shape):
        x0, y0, x1, y1 = shape.bounds
        i, j = np.searchsorted(self.x, [x0 - CELL, x1 + CELL]), np.searchsorted(self.y, [y0 - CELL, y1 + CELL])
        part = (slice(*j), slice(*i))
        inside = contains_xy(shape, self.X[part], self.Y[part])
        return float(mask[part][inside].mean()) if inside.any() else 0.0


def drives(R, line, road):
    """Stretches of a street edge where paving runs across it, as [x, y, width]."""
    n, out, run = max(1, int(line.length / 0.3)), [], []
    for k in range(n + 1):
        s = min(k * 0.3, line.length)
        a, b = line.interpolate(max(s - 0.3, 0)), line.interpolate(min(s + 0.3, line.length))
        d = math.hypot(b.x - a.x, b.y - a.y) or 1
        nx, ny, p = -(b.y - a.y) / d, (b.x - a.x) / d, line.interpolate(s)
        inward = -1 if road.distance(Point(p.x + nx, p.y + ny)) < road.distance(Point(p.x - nx, p.y - ny)) else 1
        across = LineString([(p.x - nx * inward * 0.8, p.y - ny * inward * 0.8), (p.x + nx * inward * 3, p.y + ny * inward * 3)]).buffer(0.25)
        if R.share(R.paved | ~R.known, across) > 0.85 and R.share(R.paved, across) > 0.5:
            run.append(s)
        if run and (k == n or run[-1] != s):
            if run[-1] - run[0] >= DRIVE:
                p = line.interpolate((run[0] + run[-1]) / 2)
                out.append([round(p.x, 2), round(p.y, 2), round(min(run[-1] - run[0], 5.5), 1)])
            run = []
    return out


def outline(mask, R, least):
    """A mask as polygons with calm edges."""
    lab, n = ndi.label(mask)
    out = []
    for k, part in enumerate(ndi.find_objects(lab), 1):
        cells = [box(R.x[part[1].start + a[0]] - CELL / 2, R.y[part[0].start + j] - CELL / 2, R.x[part[1].start + a[-1]] + CELL / 2, R.y[part[0].start + j] + CELL / 2)
                 for j, row in enumerate(lab[part] == k) for a in np.split(np.flatnonzero(row), np.flatnonzero(np.diff(np.flatnonzero(row)) > 1) + 1) if len(a)]
        q = unary_union(cells).buffer(0.4).buffer(-0.8).buffer(0.4).simplify(0.2)
        out += [g for g in getattr(q, "geoms", [q]) if g.area > least]
    return out


def bushes(R, free, crowns, seed):
    """Places for bushes where the photo shows leaves that no tree of ours covers, the thickest first."""
    mask = R.leaf & contains_xy(free, R.X, R.Y) & ~contains_xy(crowns, R.X, R.Y)
    deep, out = ndi.distance_transform_edt(mask) * CELL, []
    while len(out) < 40:
        j, i = np.unravel_index(deep.argmax(), deep.shape)
        r = float(deep[j, i])
        if r < 0.45:
            break
        r, x, y = min(r, 0.95), float(R.x[i]), float(R.y[j])
        k = (seed + len(out) * 7 + int(abs(x) * 3)) % len(ROWS)
        out.append([round(x, 2), round(y, 2), round(r * 100), round(70 + 55 * r), ROWS[k]])
        deep[np.hypot(R.X - x, R.Y - y) < r * 1.9] = 0
    return out


def read(lay, where, plot, walls=True):
    zone = plot.buffer(4)
    R = Reading(zone)
    road = unary_union([shapes_near(lay, "asphalt", zone), shapes_near(lay, "sidewalk", zone)])
    house = unary_union([q for q in (Polygon(b["ring"]).buffer(0) for b in lay["buildings"]) if q.intersects(zone)])
    bays, gaps = [], []
    for run in straight_runs([list(p) for p in plot.exterior.coords[:-1]]) if walls else []:
        line = LineString(run)
        n, look = max(1, round(line.length / BAY)), []
        at = [line.interpolate(k / n, normalized=True) for k in range(n + 1)]
        for a, b in zip(at, at[1:]):
            bay = LineString([a, b])
            leaf = R.share(R.leaf, bay.buffer(0.7, cap_style=2)) > LEAF
            kind = "hedge" if leaf else "" if R.line(a, b) > SEEN or R.share(R.known, bay.buffer(0.7, cap_style=2)) < 0.3 else "none"
            look.append(kind if kind == "none" else ("front" if road.distance(bay.centroid) < 0.8 else "side") + kind)
        one_kind(look, math.ceil(SHORT / BAY))
        k = 0
        while k < n:
            e = k + 1
            while e < n and look[e] == look[k]:
                e += 1
            bays.append([*(round(v, 2) for p in (at[k], at[e]) for v in (p.x, p.y)), look[k]])
            k = e
        if sum(q.startswith("front") for q in look) > n / 2:
            gaps += drives(R, line, road)
    yard = plot.buffer(-0.3).difference(house.buffer(0.15))
    slab = ndi.binary_opening(R.paved & contains_xy(yard, R.X, R.Y), iterations=2)
    paved = [g.intersection(yard) for g in outline(slab, R, SLAB)]
    slabs = [[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]] for g in paved for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > SLAB]
    crowns = unary_union([Point(t[0], t[1]).buffer(0.9) for t in lay["trees"] if zone.contains(Point(t[0], t[1]))])
    free = plot.buffer(-0.5).difference(house.buffer(0.5)).difference(unary_union([Polygon(r).buffer(0) for r in slabs]))
    return {"bays": bays, "open": gaps, "paved": slabs, "plants": bushes(R, free, crowns, int(where[-4:]) if where[-4:].isdigit() else 5)}


class Town:
    """The gardens to read, and what White City has there."""

    def __init__(self):
        self.lay, self.numbers = load()
        d = json.loads((ROOT / "data/in/wc/walls.json").read_text())
        self.walls = STRtree([LineString([b[:2], b[2:4]]) for b in d["bays"]])
        self.plants = STRtree([Point(p[:2]) for p in self.lay["plants"]])
        self.houses = {b["id"]: poly([b["ring"]]) for b in self.lay["buildings"]}

    def missing(self, p, shape):
        """Whether the walls and whether the plants of a plot are missing in White City."""
        edge, green = shape.exterior, shape.area - sum(self.houses[i].area for i in p["buildings"] if i in self.houses)
        at = [edge.interpolate(k / 24, normalized=True) for k in range(24)]
        built = sum(len(self.walls.query(q, predicate="dwithin", distance=BUILT)) > 0 for q in at) / 24
        return built < 0.5 and shape.area < FIELD, len(self.plants.query(shape, predicate="contains")) < THIN * green / 100 and shape.area < FIELD

    def all(self):
        out = []
        for p in self.lay["plots"]:
            shape = Polygon(p["rings"][0]).buffer(0)
            if p["home"] and p["buildings"] and shape.geom_type == "Polygon":
                walls, plants = self.missing(p, shape)
                out += [(p["id"], shape, walls)] if walls or plants else []
        return out


def one(job):
    where, shape, walls = job
    return where, read(TOWN.lay, where, shape, walls)


def start():
    global TOWN
    TOWN = Town()
    photo.PHOTO = photo.Photo(ROOT / "public/map/photos/20")


def main(what, names):
    start()
    have = json.loads(FILE.read_text()) if FILE.exists() else {"plots": {}, "fixed": {}}
    if what == "look":
        return look(have, names)
    unknown = [n for n in names if n not in TOWN.numbers and n != "all"]
    if unknown:
        sys.exit(f"FAIL no such street in data/facts/addresses.json: {', '.join(unknown)}")
    jobs = TOWN.all() if "all" in names else [(k, s, True) for n in names for k, s in plots_of(TOWN.lay, TOWN.numbers[n])]
    if "all" in names:  # what was read by street stays whole
        whole = {k for k, g in have["plots"].items() if g["bays"]}
        jobs = [(k, s, w or k in whole) for k, s, w in jobs]
        known = {p["id"] for p in TOWN.lay["plots"]}
        have["plots"] = {k: g for k, g in have["plots"].items() if k in known}
    with Pool() as pool:  # forked: every worker shares the one photo in memory
        have["plots"].update(pool.imap_unordered(one, jobs, 8))
    have = {"source": "GovMap aerial photo, Survey of Israel", "note": "Made by tools/garden_read.py. bays: x, y, x, y, type of a stretch of the plot's edge; none: no sign of a wall there. open: x, y, width of a driveway. plants: x, y, width, height in cm and row of plants.json. "
            "Places come from the photo. Heights and materials of walls and the kinds of bushes are guesses. fixed: corrections by eye, which win; to: where the driveway with the same number ends.", "walls": WALLS, "fixed": have["fixed"], "plots": dict(sorted(have["plots"].items()))}
    rows = lambda o: ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in o.items())
    head = json.dumps({k: v for k, v in have.items() if k not in ("fixed", "plots")}, ensure_ascii=False, indent=1)
    FILE.write_text(f'{head[:-2]},\n "fixed": {{\n{rows(have["fixed"])}\n }},\n "plots": {{\n{rows(have["plots"])}\n }}\n}}\n')
    G = [have["plots"][j[0]] for j in jobs]
    metres = {}
    for b in (b for g in G for b in g["bays"]):
        kind = b[4].removeprefix("front").removeprefix("side") or "wall"
        metres[kind] = metres.get(kind, 0) + math.dist(b[:2], b[2:4])
    print(f"PASS {len(G)} gardens, {sum(bool(g['bays']) for g in G)} of them with walls: {', '.join(f'{v / 1000:.1f} km {k}' for k, v in sorted(metres.items()))}, "
          f"{sum(len(g['open']) for g in G)} driveways, {sum(len(g['paved']) for g in G)} paved places, {sum(len(g['plants']) for g in G)} bushes; {FILE.stat().st_size / 1e6:.1f} MB")


def sheet(have, shapes, zone, width):
    rgb, at = photo.PHOTO.cut(zone.bounds, 0)
    k = width / rgb.shape[1]
    im = Image.fromarray(rgb).resize((width, int(rgb.shape[0] * k)), Image.LANCZOS)
    d = ImageDraw.Draw(im, "RGBA")
    to = lambda pts: [tuple((p - at) * k) for p in photo.PHOTO.px([q[:2] for q in pts])]
    for where in shapes:
        g = {**have["plots"][where], **have["fixed"].get(where, {})}
        for r in g["paved"]:
            d.polygon(to(r), fill=(80, 160, 255, 70), outline=(80, 160, 255, 255))
        for b in g["bays"]:
            d.line(to([b[:2], b[2:4]]), fill=(255, 255, 255, 90) if b[4] == "none" else (40, 255, 60) if b[4].endswith("hedge") else (255, 240, 0), width=3)
        for x, y, w, color in [(x, y, w / 2, (255, 30, 30)) for x, y, w in g["open"]] + [(q[0], q[1], q[2] / 100, (255, 120, 255)) for q in g["plants"]]:
            u = to([[x - w, y + w], [x + w, y - w]])
            d.ellipse((*u[0], *u[1]), outline=color, width=2)
    return im


def look(have, names):
    OUT.mkdir(parents=True, exist_ok=True)
    shapes = {p["id"]: Polygon(p["rings"][0]).buffer(0) for p in TOWN.lay["plots"]}
    if names[0].isdigit():
        picked = random.Random(int(names[1]) if len(names) > 1 else 1).sample(sorted(k for k, g in have["plots"].items() if g["bays"]), int(names[0]))
        cells = []
        for k in picked:
            c = shapes[k].centroid
            im = sheet(have, [k], box(c.x - 24, c.y - 24, c.x + 24, c.y + 24), 460).resize((460, 460))
            ImageDraw.Draw(im).text((4, 4), k, fill="white")
            cells.append(im)
        whole = Image.new("RGB", (4 * 460, math.ceil(len(cells) / 4) * 460))
        for n, c in enumerate(cells):
            whole.paste(c, (n % 4 * 460, n // 4 * 460))
        whole.save(OUT / "look.jpg", quality=88)
    else:
        mine = [k for n in names for k, _ in plots_of(TOWN.lay, TOWN.numbers[n])]
        sheet(have, mine, unary_union([shapes[k] for k in mine]).buffer(5), 2400).save(OUT / "look.jpg", quality=88)
    print(f"PASS {OUT / 'look.jpg'}. Yellow: wall. Green: hedge. White: no sign of a wall. Red: driveway. Blue: paving. Pink: bush.")


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("read", "look"):
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2:])
