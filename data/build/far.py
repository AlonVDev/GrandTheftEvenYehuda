"""The distant copy of the whole town: one small file with every house, tree and the land's shape, and a picture of the ground."""
import json
import os

import numpy as np
from common import path, read, write
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from shapely.geometry import LineString

STEP = 16  # metres between ground heights
# What the ground looks like from far away, per ground class of the map: nothing known, lawn, dry grass, sand, dark soil, paving, garden trees, red soil
CLASS = ["#867c62", "#626b3c", "#8b7f60", "#a08d6e", "#6e5f4c", "#8c867a", "#5f633f", "#7f6448"]
ASPHALT, SIDEWALK, PATH, PLOT = "#696866", "#94857a", "#97907f", "#8c857a"
LOW = 10000  # tree heights are counted from 100 m below the sea, so none is negative
HEDGE = "#3f4c2a"
BIG = 0.9  # square metres: smaller windows can't be seen from this far


def rgb(css):
    return tuple(int(css[k : k + 2], 16) for k in (1, 3, 5))


def houses(town):
    out = {}
    for (kind, ix, iy), items in town.by.items():
        if kind != "buildings":
            continue
        out[f"{ix},{iy}"] = [{
            "ring": [[round(x, 1), round(y, 1)] for x, y in b["ring"]], "low": b["low"], "top": b["top"], "roof": b["roof"], "wall": b["wall"], "roofColor": b["roofColor"],
            **{k: b[k] for k in ("rect", "wings", "pits") if b.get(k)},
            **({"stone": True} if b["material"] == "stone" else {}),
            "holes": [v for o in b["openings"] if o[3] * o[4] > BIG for v in (o[0], *(round(n * 10) for n in (o[1], b["base"] + o[2] - b["low"], o[3], o[4])))],
        } for b in items]
    return out


def walls(town):
    """Garden walls and hedges by tile, as straight bands: x, y of both ends in 0.1 m from the south west corner, foot and top heights, colour."""
    a, colors, out = town.area, [], {}

    def color(c):
        if c not in colors:
            colors.append(c)
        return colors.index(c)

    for f in town.st["fences"]:
        P = f["pts"]
        bands = [(0, f["h"], f["color"])] if f.get("wall") and f["h"] > 0 else []
        top = f["h"] if bands else 0
        if f.get("panel") == "slat":
            bands.append((top, top + f["ph"], f["tint"]))
        if f.get("hedge"):
            bands.append((top, f["hedge"], HEDGE))
        line = list(LineString(P).simplify(0.3).coords)
        mid = P[len(P) // 2]
        rows = out.setdefault(f"{int(mid[0] // town.size)},{int(mid[1] // town.size)}", [])
        for (lo, hi, c) in (b for b in bands if b[1] - b[0] > 0.25):
            for p, q in zip(line, line[1:]):
                rows.append([round((p[0] - a["x0"]) * 10), round((p[1] - a["y0"]) * 10), round((q[0] - a["x0"]) * 10), round((q[1] - a["y0"]) * 10), *(round(v * 20) + LOW for v in (p[2] + lo, q[2] + lo)), round((hi - lo) * 20), color(c)])
    return out, colors


def ground(town):
    """A picture of the land from above, one pixel per metre, north up."""
    a, g, st = town.area, town.g, town.st
    w, h = a["x1"] - a["x0"], a["y1"] - a["y0"]
    colors = np.array([rgb(c) for c in CLASS], np.uint8)[np.array(g["cover"], np.uint8)]
    im = Image.fromarray(colors[::-1].copy()).resize((w, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.5))
    d = ImageDraw.Draw(im)
    at = lambda ring: [(x - a["x0"], a["y1"] - y) for x, y in ring]
    for cells, color in ((town.garden, PATH), (town.sidewalk, SIDEWALK), (town.asphalt, ASPHALT)):
        for p in cells.parts:
            d.polygon(at(p.exterior.coords), fill=rgb(color))
    for b in town.buildings:
        d.polygon(at(b["ring"]), fill=rgb(PLOT))
    grain = np.random.default_rng(1).normal(0, 1, (h, w)).astype(np.float32)
    soft = gaussian_filter(grain, 3)
    grain = grain * 4 + soft / soft.std() * 5
    im = Image.fromarray(np.clip(np.asarray(im, np.float32) + grain[..., None], 0, 255).astype(np.uint8))
    im.save(path("public/world/land.webp"), quality=70)
    im.resize((w // 2, h // 2), Image.LANCZOS).save(path("public/world/land_s.webp"), quality=60)


def pack(a):
    """A table of 16 bit numbers so that it compresses well: every row as its step from the row before, small numbers for small steps either way, column by column, all low bytes before all high bytes."""
    a = np.asarray(a, np.int64)
    d = (np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)) + 32768) % 65536 - 32768
    z = np.where(d < 0, -2 * d - 1, 2 * d).T.ravel()
    return np.concatenate([z & 255, z >> 8]).astype(np.uint8)


def make(town, encode):
    a, T = town.area, town.T
    nx, ny = (a["x1"] - a["x0"]) // STEP + 1, (a["y1"] - a["y0"]) // STEP + 1
    cm = np.array([[round(T.at(a["x0"] + i * STEP, a["y0"] + j * STEP) * 100) for i in range(nx)] for j in range(ny)], np.int16)
    trees = np.array([[round((t[0] - a["x0"]) * 10), round((t[1] - a["y0"]) * 10), round((T.at(t[0], t[1]) + town.lift(t[0], t[1])) * 20) + LOW // 5, t[3], round(t[4] * 100), round(t[5] * 100)] for t in town.trees])
    trees = trees[np.lexsort((trees[:, 0], trees[:, 1] // 300, trees[:, 3]))]  # neighbours of one kind follow each other
    bands, colors = walls(town)
    data = {"step": STEP, "nx": nx, "ny": ny, "cm": encode(pack(cm)), "trees": encode(pack(trees)), "tiles": houses(town), "walls": {k: encode(pack(v)) for k, v in bands.items() if v}, "wallColors": colors}
    write("public/world/far.json", data)
    ground(town)
    return os.path.getsize(path("public/world/far.json"))
