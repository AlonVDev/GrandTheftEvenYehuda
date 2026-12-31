"""The town as a drawn map, for the mini-map and the big map: one small file, the lines and outlines only, and nothing outside the border."""
import os

from common import border, lines, path, pieces, poly, read, step_in, write
from shapely.geometry import LineString, Point

UNIT = 0.2  # metres per whole number in the file
MAIN = {"primary", "secondary"}
WIDE = 10  # metres: a street that is this wide for a good part of its length is drawn as a main street, whatever its class
SHORT = 60  # metres: a nameless piece must be longer than this to count, or every widened junction would
FOOT = {"path", "track", "footway", "cycleway", "pedestrian", "steps"}
AREAS = {"park": "park", "garden": "park", "forest": "wood", "wood": "wood", "playground": "play", "pitch": "pitch", "school": "school", "farmland": "field", "orchard": "field", "meadow": "grass", "grass": "grass", "cemetery": "cemetery"}
ORDER = ["field", "grass", "school", "park", "wood", "cemetery", "play", "pitch"]  # small places are drawn over the big ones they lie in


def flat(points):
    """x, y in whole units: the first point from the frame's zero, every other one from the point before it."""
    out, px, py = [], 0, 0
    for x, y in points:
        x, y = round(x / UNIT), round(y / UNIT)
        if out and (x, y) == (px, py):
            continue
        out += [x - px, y - py]
        px, py = x, y
    return out


def wide_streets(roads):
    """Names of the streets that are wide for a good part of their length."""
    total, wide = {}, {}
    for r in roads:
        if r["class"] not in FOOT and r["name"]:
            n = LineString(r["pts"]).length
            total[r["name"]] = total.get(r["name"], 0) + n
            wide[r["name"]] = wide.get(r["name"], 0) + (n if r["w"] >= WIDE else 0)
    return {k for k, n in total.items() if wide[k] > n * 0.3}


def kind(r, wide):
    if r["class"] in FOOT:
        return "foot"
    if r["class"] == "trunk":
        return "highway"
    big = r["name"] in wide if r["name"] else r["w"] >= WIDE and LineString(r["pts"]).length > SHORT
    return "main" if r["class"] in MAIN or big else "street"


def make(town):
    wc, land = read("data/in/wc/landuse.json"), border()
    shapes = lambda polygons: [[flat(p.exterior.coords[:-1]), *(flat(h.coords[:-1]) for h in p.interiors)] for p in polygons]
    areas = [{"kind": k, "shapes": shapes(pieces(land.intersection(poly(s)).simplify(0.4), 4))} for k in ORDER for q in wc["areas"] if AREAS[q["kind"]] == k for s in q["shapes"]]
    ponds = [[q["ring"], q["island"]] for q in read("data/fixes/built.json")["ponds"]]
    lakes = ponds + [s for w in wc["water"] for s in w if not any(poly(s).intersects(poly(p)) for p in ponds)]
    water = [{"kind": "water", "shapes": shapes(pieces(land.intersection(poly(s)).simplify(0.2), 4))} for s in lakes]
    roads, streets = [], step_in("1_import")["wc"]["roads"]
    wide = wide_streets(streets)
    for r in streets:
        for line in lines(LineString(r["pts"]).simplify(0.3).intersection(land), 2):
            roads.append({"kind": kind(r, wide), "w": r["w"], "line": flat(line), **({"name": r["name"]} if r["name"] else {})})
    houses = [flat(b["ring"]) for b in town.buildings] + [flat(town.karaso["ring"])]
    marks = {}
    for s in town.shops:
        if s["major"] and land.contains(Point(s["x"], s["y"])):
            marks.setdefault(s["name"], {"name": s["name"], "kind": s["category"], "x": round(s["x"]), "y": round(s["y"])})
    write("public/world/plan.json", {"unit": UNIT, "border": flat(land.exterior.coords[:-1]), "areas": [q for q in areas + water if q["shapes"]], "roads": roads, "houses": houses, "marks": list(marks.values())})
    return os.path.getsize(path("public/world/plan.json"))
