"""Step 1: read both old maps. Houses and plots only inside the border; streets, trees and land also around it."""
import math

import addresses
import details
from common import border, read, step_out
from shapely import prepare
from shapely.geometry import Point, Polygon, box

MARGIN = 60
KARASO = read("data/facts/karaso.json")


def shops():
    """Shop list with the corrections of data/fixes/shops.json on top."""
    out = read("data/in/shops.json")["shops"]
    for fix in read("data/fixes/shops.json")["shops"]:
        hits = [s for s in out if fix["match"] in s["name"] and ("at" not in fix or math.dist(fix["at"], (s["x"], s["y"])) < 1)]
        if not hits:
            raise SystemExit(f"data/fixes/shops.json: nothing is called {fix['match']}")
        if fix.get("drop"):
            out = [s for s in out if s not in hits]
            continue
        for s in hits:
            s.update(fix["set"])
    for s in out:
        fit_karaso(s)
    return out


def fit_karaso(s):
    """White City's Karaso centre was too big: its signs go where the walls of the real size are."""
    (a, b), (c, d) = KARASO["fit"]["x"], KARASO["fit"]["y"]
    x, y = a * s["x"] + b, c * s["y"] + d
    if Polygon(KARASO["ring"]).distance(Point(x, y)) < 3:
        s.update(x=round(x, 2), y=round(y, 2), w=round(s["w"] * (abs(s["ny"]) * a + abs(s["nx"]) * c), 2))


def main():
    a = read("data/config/area.json")
    area = box(a["x0"] - MARGIN, a["y0"] - MARGIN, a["x1"] + MARGIN, a["y1"] + MARGIN)
    x0, y0, x1, y1 = area.bounds
    inside = lambda x, y: x0 <= x <= x1 and y0 <= y <= y1
    mid = lambda ring: (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
    touches = lambda pts: any(inside(*p[:2]) for p in pts) or (min(p[0] for p in pts) < x1 and max(p[0] for p in pts) > x0 and min(p[1] for p in pts) < y1 and max(p[1] for p in pts) > y0)
    st, places, trees = read("data/in/wc/streets.json"), read("data/in/wc/places.json"), read("data/in/wc/trees.json")
    town, items = border(), read("data/in/wc/street_items.json")
    st["roads"], items["nameSigns"] = addresses.rename(st["roads"], items["nameSigns"])
    first = lambda q: q[0] if isinstance(q[0], list) else q
    prepare(town)
    here = lambda ring: town.contains(Point(mid(ring)))
    out = {
        "area": a,
        "wc": {
            "buildings": [{**b, "ring": KARASO["ring"]} if b["id"] == KARASO["id"] else b for b in read("data/in/wc/buildings.json")["buildings"] if here(b["ring"])],
            "roads": [r for r in st["roads"] if touches(r["pts"])],
            "asphalt": [p for p in st["asphalt"] if touches(p[0])],
            "sidewalk": [p for p in st["sidewalk"] if touches(p[0])],
            "dirt": [p for p in st["dirt"] if touches(p[0])],
            "paths": [p for p in st["paths"] if touches(p[0])],
            "crossings": [c for c in read("data/in/wc/marks.json")["crossings"] if inside(c[0], c[1])],
            "items": {**{k: [q for q in v if inside(*first(q)[:2])] for k, v in items.items() if k not in ("note", "paint")}, "paint": {k: [q for q in v if inside(*q[0][:2])] for k, v in items["paint"].items()}},
            "places": {k: [p for p in v if inside(p[0], p[1])] for k, v in places.items() if k != "power_pole"},
            "details": details.load(inside, town),
            "trees": [t for t in trees["trees"] if inside(t[0], t[1])],
            "treeKinds": [*trees["kinds"], "plum", "bare", "autumn"],
        },
        "gey": {
            "buildings": [b for b in read("data/in/gey/buildings.json") if here(b["ring"])],
            "plots": [p for p in read("data/in/gey/plots.json") if here(p["ring"])],
        },
        "shops": shops(),
    }
    step_out("1_import", out)
    return f"{len(out['wc']['buildings'])} buildings, {len(out['wc']['roads'])} roads, {len(out['gey']['plots'])} plots"
