"""Finds the plot of a house that no source has a plot for: the walls around it in the aerial photo.

    python3 tools/garden_plots.py find        after `npm run map`; proposals and sheets of 16 in out/gardens/
    python3 tools/garden_plots.py apply       puts them in data/fixes/plots.json, without those listed there under "wrong"

From each side of the house it looks outwards for the line that stands out most from the ground beside it: the coping of a wall, or its shadow.
Look at every sheet before `apply`, and list the wrong ones by number under "wrong"."""
import json
import math
import sys

import numpy as np
from garden_read import CELL, OUT, ROOT, photo
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely import contains_xy
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, str(ROOT / "data/build"))
from common import border, poly  # noqa: E402

FILE = ROOT / "data/fixes/plots.json"
NEAR, FAR = 0.8, 14.0  # metres from the house to its wall
CLEAR = 9              # brightness a wall differs from the ground on both sides
OPEN = 3.0             # metres of garden given where no wall is seen; the reading then leaves the wall out
SIDES = 2              # sides on which the photo must show a wall
LEAST = 45             # square metres; a smaller building is a hut
KINDS = {"house", "apartments"}


def groups(houses):
    """Houses that touch share one wall around them."""
    whole = unary_union([h.buffer(0.6, join_style=2) for h in houses.values()])
    return [(q, sorted(k for k, h in houses.items() if q.contains(h.centroid))) for q in getattr(whole, "geoms", [whole])]


def find(house, built, road, plots):
    """The rectangle of walls round a house, and for how many of its sides the photo shows a line."""
    r = list(house.buffer(-0.6, join_style=2).minimum_rotated_rectangle.exterior.coords)[:4]
    (ax, ay), (bx, by) = r[0], r[1]
    d = math.hypot(bx - ax, by - ay)
    u, c = np.array([(bx - ax) / d, (by - ay) / d]), np.mean(r, 0)
    v = np.array([-u[1], u[0]])
    half = [max(abs(np.dot(np.array(p) - c, w)) for p in r) for w in (u, v)]
    off = [half[0], half[1], half[0], half[1]]  # to u, v, -u, -v
    offs, seen = list(off), [False] * 4
    stop = unary_union([built, road, plots])
    for turn in range(2):
        for k, w in enumerate((u, v, -u, -v)):
            a = np.array([-w[1], w[0]])  # along the side: a points to side k + 1
            lo, hi = (-off[(k + 3) % 4], off[(k + 1) % 4]) if turn == 0 else (-offs[(k + 3) % 4], offs[(k + 1) % 4])
            s, o = np.arange(lo + 0.4, hi - 0.4, CELL), np.arange(off[k] + 0.2, off[k] + FAR + 0.8, CELL)
            X, Y = (c[i] + w[i] * o[None] + a[i] * s[:, None] for i in (0, 1))
            free = ~contains_xy(stop, X, Y)
            share = free.mean(0)
            end = int(np.argmax(share < 0.6)) if (share < 0.6).any() else len(o)
            light = ndi.uniform_filter(photo.PHOTO.sample(np.stack([X, Y], -1)).astype(float).mean(-1), (3, 1))
            light[~free] = np.nan
            p = np.nanmedian(light, 0) if end > 6 else np.zeros(len(o))
            last = min(end, len(o) - 3)
            j = np.arange(max(3, int(NEAR / CELL)), max(last, 4))
            if end <= 6 or not len(j):
                offs[k], seen[k] = off[k] + max(end * CELL - 0.3, 0.3), False
                continue
            line = p[j] - (p[j - 3] + p[np.minimum(j + 3, len(p) - 1)]) / 2
            score = np.nan_to_num(np.where(line > 0, line * 1.4, -line))
            best = int(score.argmax())
            seen[k] = bool(score[best] > CLEAR)
            offs[k] = o[j[best]] if seen[k] else off[k] + min(end * CELL - 0.3, OPEN)
    e = [c + u * offs[0] + v * offs[1], c - u * offs[2] + v * offs[1], c - u * offs[2] - v * offs[3], c + u * offs[0] - v * offs[3]]
    shape = Polygon(e).difference(unary_union([road, plots]))
    shape = max(getattr(shape, "geoms", [shape]), key=lambda q: q.area).buffer(-0.3, join_style=2).buffer(0.3, join_style=2)
    shape = max(getattr(shape, "geoms", [shape]), key=lambda q: q.area)
    return [[round(x, 2), round(y, 2)] for x, y in shape.simplify(0.15).exterior.coords[:-1]], sum(seen)


def main(what):
    have = json.loads(FILE.read_text())
    if what == "apply":
        found, wrong = json.loads((OUT / "plots.json").read_text()), {f"h{n}" for n in have.get("wrong", [])}
        have["ring"] = {**{k: r for k, r in have["ring"].items() if not k.startswith("h")}, **{k: q["ring"] for k, q in found.items() if k not in wrong and q["sides"] >= SIDES}}
        rows = ",\n".join(f"  {json.dumps(k)}: {json.dumps(r)}" for k, r in have["ring"].items())
        FILE.write_text(f'{{\n "note": {json.dumps(have["note"])},\n "wrong": {json.dumps(have.get("wrong", []))},\n "ring": {{\n{rows}\n }}\n}}\n')
        return print(f"PASS {len(have['ring'])} plots in {FILE.name}, {len(wrong)} left out")
    lay = json.loads((ROOT / "out/map/2_layout.json").read_text())
    photo.PHOTO = photo.Photo(ROOT / "public/map/photos/20")
    town, old = border(), [Polygon(p["rings"][0]).buffer(0) for p in lay["plots"] if not p["id"].startswith("h")]
    tree = STRtree(old)
    all_ = {b["id"]: poly([b["ring"]]) for b in lay["buildings"]}
    bare = {b["id"]: all_[b["id"]] for b in lay["buildings"] if b["kind"] in KINDS and "annexOf" not in b and all_[b["id"]].area > LEAST and town.contains(all_[b["id"]].centroid)
            and not len(tree.query(all_[b["id"]].centroid, predicate="within"))}
    walls = json.loads((ROOT / "data/in/wc/walls.json").read_text())["bays"]
    built = STRtree([LineString([b[:2], b[2:4]]) for b in walls])
    roads = [poly(p) for k in ("asphalt", "sidewalk") for p in lay[k]]
    rt, bt, keys = STRtree(roads), STRtree(list(all_.values())), list(all_)
    out = {}
    for shape, ids in groups(bare):
        zone = shape.buffer(FAR + 1)
        ring = shape.buffer(4).exterior
        # White City's own walls stand here already
        if sum(len(built.query(ring.interpolate(k / 16, normalized=True), predicate="dwithin", distance=5)) > 0 for k in range(16)) > 7:
            continue
        others = unary_union([all_[keys[i]].buffer(0.4) for i in bt.query(zone) if keys[i] not in ids and not all_[keys[i]].intersects(shape)])
        ring, sides = find(shape, others, unary_union([roads[i].intersection(zone) for i in rt.query(zone)]), unary_union([old[i] for i in tree.query(zone)]))
        out[f"h{ids[0]}"] = {"ring": ring, "sides": sides, "houses": ids}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "plots.json").write_text(json.dumps(out))
    names, size = list(out), 460
    for page in range(0, len(names), 16):
        whole = Image.new("RGB", (4 * size, 4 * size))
        for n, name in enumerate(names[page:page + 16]):
            q = Polygon(out[name]["ring"])
            x0, y0, x1, y1 = q.bounds
            x, y, m = (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0) / 2 + 6
            rgb, at = photo.PHOTO.cut((x - m, y - m, x + m, y + m), 0)
            k = size / rgb.shape[1]
            im = Image.fromarray(rgb).resize((size, size))
            d = ImageDraw.Draw(im)
            to = lambda ring: [tuple((p - at) * k) for p in photo.PHOTO.px([*ring, ring[0]])]
            d.line(to(out[name]["ring"]), fill="#ffe600", width=3)
            for i in out[name]["houses"]:
                d.line(to([list(p) for p in all_[i].exterior.coords[:-1]]), fill="#ff2020", width=1)
            d.text((4, 4), f"{name[1:]} {out[name]['sides']} sides", fill="white")
            whole.paste(im, (n % 4 * size, n // 4 * size))
        whole.save(OUT / f"plots_{page // 16}.jpg", quality=85)
    print(f"PASS {len(out)} plots for {sum(len(q['houses']) for q in out.values())} houses; sides with a wall in the photo: " + ", ".join(f"{n}: {sum(q['sides'] == n for q in out.values())}" for n in range(5)))


if __name__ == "__main__":
    if sys.argv[1:] not in (["find"], ["apply"]):
        sys.exit(__doc__)
    main(sys.argv[1])
