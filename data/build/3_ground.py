"""Step 3: ground heights and what covers the ground, one grid for the whole area."""
import numpy as np
import hadassim
from common import Ground, poly, read, step_in, step_out, union
from shapely import contains_xy, prepare

STEP = 4     # metres between heights
COVER = 2    # metres per cover cell
LAWN = 1
RUN = "ABCDEFGH"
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


def main():
    a = read("data/config/area.json")
    g = Ground(read("data/in/wc/ground.json"))
    nx, ny = (a["x1"] - a["x0"]) // STEP + 1, (a["y1"] - a["y0"]) // STEP + 1
    east = lambda x: min(x, 2 * LAND_END - x)
    cm = [[round(g.at(east(a["x0"] + i * STEP), a["y0"] + j * STEP) * 100) for i in range(nx)] for j in range(ny)]
    hadassim.reshape(cm, a["x0"], a["y0"], STEP)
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
    cover = np.where(contains_xy(beds, X, Y), LAWN, cover).tolist()
    step_out("3_ground", {"step": STEP, "nx": nx, "ny": ny, "cm": cm, "coverStep": COVER, "cover": cover, "houses": len(step_in("2_layout")["buildings"])})
    lo, hi = min(map(min, cm)) / 100, max(map(max, cm)) / 100
    return f"{nx}x{ny} heights, {lo:.1f} to {hi:.1f} m"
