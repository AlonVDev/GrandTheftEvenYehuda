"""Step 3: ground heights and what covers the ground, one grid for the whole area."""
import numpy as np
import hadassim
from common import BED, land, poly, read, step_in, step_out, union
from shapely import contains_xy, prepare
from shapely.geometry import Point

STEP = 4     # metres between heights
COVER = 2    # metres per cover cell
LAWN, PAVED = 1, 5
RUN = "ABCDEFGH"
BANK = 0.2   # metres: a pond's bank over its water
SHORE = 0.2  # how steep a pond's shore is
LAND_END = 1856  # east of this White City has sea; the land goes on as a mirror image instead


def cover_grid(src):
    """The old run-length rows as one array of classes (0 none, 1 lawn, 2 dry grass, 3 sand, 4 dark soil, 5 paving, 6 garden trees, 7 red soil)."""
    out = np.zeros((src["h"], src["w"]), np.uint8)
    for j, row in enumerate(src["rows"].split("|")[: src["h"]]):
        i = 0
        k = 0
        while k < len(row) and i < src["w"]:
            cls = RUN.index(row[k])
            k += 1
            n = ""
            while k < len(row) and row[k] not in RUN:
                n += row[k]
                k += 1
            run = int(n, 36) if n else 1
            out[j, i : i + run] = cls
            i += run
    return out


def dig(cm, a, ponds):
    """A pond lies level: its bed is dug out, and where the ground beside it is lower than the water, the bank is raised.
    Close to the shore the ground slopes evenly through the water's level, so the shore follows the traced line."""
    for q in ponds:
        shore, island = poly([q["ring"]]), poly([q["island"]])
        water, line = shore.difference(island), union([shore.exterior, island.exterior])
        level = min(cm[round((y - a["y0"]) / STEP)][round((x - a["x0"]) / STEP)] for x, y in q["ring"]) - BANK * 100
        x0, y0, x1, y1 = shore.buffer(2 * STEP).bounds
        for j in range(int((y0 - a["y0"]) / STEP), int((y1 - a["y0"]) / STEP) + 2):
            for i in range(int((x0 - a["x0"]) / STEP), int((x1 - a["x0"]) / STEP) + 2):
                p = Point(a["x0"] + i * STEP, a["y0"] + j * STEP)
                off = line.distance(p)
                if water.covers(p):
                    cm[j][i] = round(level - 100 * min(off * SHORE, BED))
                elif off < 1.5 * STEP or island.covers(p):
                    cm[j][i] = round(level + 100 * off * SHORE)
                elif off < 3 * STEP:
                    cm[j][i] = max(cm[j][i], round(level + BANK * 100))


def main():
    a = read("data/config/area.json")
    g = land()
    nx, ny = (a["x1"] - a["x0"]) // STEP + 1, (a["y1"] - a["y0"]) // STEP + 1
    east = lambda x: min(x, 2 * LAND_END - x)
    cm = [[round(g.at(east(a["x0"] + i * STEP), a["y0"] + j * STEP) * 100) for i in range(nx)] for j in range(ny)]
    hadassim.reshape(cm, a["x0"], a["y0"], STEP)
    dig(cm, a, read("data/fixes/built.json")["ponds"])
    src = read("data/in/wc/ground_classes.json")
    C, (ox, oy), s = cover_grid(src), src["origin"], src["cell"]
    cw, ch = (a["x1"] - a["x0"]) // COVER, (a["y1"] - a["y0"]) // COVER
    cover = []
    for j in range(ch):
        y = a["y0"] + (j + 0.5) * COVER
        r = min(max(int((oy - y) / s), 0), src["h"] - 1)
        cover.append([int(C[r, min(max(int((a["x0"] + (i + 0.5) * COVER - ox) / s), 0), src["w"] - 1)]) for i in range(cw)])
    beds = union([poly(p) for i in step_in("2_layout")["islands"] for p in i.get("bed", [])]).buffer(COVER)
    prepare(beds)
    X, Y = np.meshgrid(a["x0"] + (np.arange(cw) + 0.5) * COVER, a["y0"] + (np.arange(ch) + 0.5) * COVER)
    cover = np.where(contains_xy(beds, X, Y), LAWN, cover)
    # where a garden was read from the photo, its paving is drawn exactly and the ground between is grass
    read_ = set(read("data/facts/gardens.json")["plots"])
    yards = union([poly(p["rings"]) for p in step_in("2_layout")["plots"] if p["id"] in read_])
    prepare(yards)
    cover = np.where(contains_xy(yards, X, Y) & np.isin(cover, (0, PAVED)), LAWN, cover).tolist()
    step_out("3_ground", {"step": STEP, "nx": nx, "ny": ny, "cm": cm, "coverStep": COVER, "cover": cover, "houses": len(step_in("2_layout")["buildings"])})
    lo, hi = min(map(min, cm)) / 100, max(map(max, cm)) / 100
    return f"{nx}x{ny} heights, {lo:.1f} to {hi:.1f} m"
