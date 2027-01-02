"""The section "Images and data used" of the /map page: what the town map was made from. Called by map_page.py town.

Writes src/map/data/used.json (the lists) and src/map/data/used/<id>.json (the shapes of one data file, fetched
when somebody switches it on). The words shown for each id are in src/ui/text.used.ts."""
import base64
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FOUND = ROOT / "public" / "map" / "found"
LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)]+)\)")
CLASS_COLOURS = ["#00000000", "#5e9a4a", "#c9b26a", "#e4d3a2", "#6e5139", "#b9b4ab", "#2f6b3c", "#b5653c"]


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def middle(ring):
    return [sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)]


def flat(numbers):
    """x y x y ... as points."""
    return list(zip(numbers[::2], numbers[1::2]))


def picture(array, box):
    out = io.BytesIO()
    Image.fromarray(array).save(out, "PNG")
    return {"kind": "picture", "box": box, "items": "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()}


def heights(d):
    grid = np.frombuffer(base64.b64decode(d["cm"]), "<i2").reshape(d["ny"], d["nx"])[::-1].astype(float)
    low, high = np.percentile(grid, (2, 98))
    share = np.clip((grid - low) / (high - low), 0, 1)[..., None]
    colours = (np.array([38, 70, 110]) * (1 - share) + np.array([250, 226, 160]) * share).astype(np.uint8)
    half = d["step"] / 2
    return picture(colours, [d["x0"] - half, d["y0"] - half, d["x0"] + d["nx"] * d["step"] - half, d["y0"] + d["ny"] * d["step"] - half]), d["nx"] * d["ny"]


def classes(d):
    grid = np.zeros((d["h"], d["w"]), np.uint8)
    for j, row in enumerate(d["rows"].split("|")[: d["h"]]):
        i = 0
        for letter, run in re.findall(r"([A-H])([^A-H]*)", row):
            n = int(run, 36) if run else 1
            grid[j, i : i + n] = ord(letter) - 65
            i += n
    table = np.array([[int((c + "ff")[k : k + 2], 16) for k in (1, 3, 5, 7)] for c in CLASS_COLOURS], np.uint8)
    x, y = d["origin"]
    return picture(table[grid], [x, y - d["h"] * d["cell"], x + d["w"] * d["cell"], y]), d["w"] * d["h"]


def corrected_houses(d):
    rings = {str(b["id"]): b["ring"] for b in read("data/in/wc/buildings.json")["buildings"]}
    ids = {str(i) for i in [*d["move"], *d["outline"], *d["remove"], *d["replace"], *d["roof"], *d["floors"]]}
    return [[rings[i]] for i in sorted(ids) if i in rings] + [[b["ring"]] for b in d["add"].values()]


def garden_plants(d):
    p = d["plants"]
    table = np.frombuffer(base64.b64decode(p["data"]), "<u2").reshape(p["count"], -1)
    return [[d["x0"] + x * d["unit"], d["y0"] + y * d["unit"]] for x, y in table[:, :2].tolist()]


def facts_houses(d):
    return [[b["ring"]] for b in read("data/in/wc/buildings.json")["buildings"] if str(b["id"]) in d]


def furnished(d):
    return [[b["ring"]] for b in read("data/in/wc/buildings.json")["buildings"] if str(b["id"]) in d["houses"]]


def walls_of(d):
    return [[b[:2], b[2:4]] for b in d["bays"]]


def boxes(d):
    return [b for group in ("boxes", "each") for items in d.get(group, {}).values() for b in items]


def patches(d):
    return [[p["area"]] for p in d["streets"]] + [[ring] for ring in d["islands"]]


# id, whose, file, kind, shapes from its content. area: [outer ring, hole ...], line and dot: points.
FILES = [
    ("wc_buildings", "wc", "data/in/wc/buildings.json", "area", lambda d: [[b["ring"]] for b in d["buildings"]]),
    ("wc_houses", "wc", "data/in/wc/houses.json", "area", furnished),
    ("wc_house_facts", "wc", "data/in/wc/house_facts.json", "area", facts_houses),
    ("wc_streets", "wc", "data/in/wc/streets.json", "area", lambda d: d["asphalt"] + d["sidewalk"] + d["paths"] + d["dirt"]),
    ("wc_street_items", "wc", "data/in/wc/street_items.json", "area", lambda d: [[flat(r) for r in shape] for shapes in d["paint"].values() for shape in shapes]),
    ("wc_marks", "wc", "data/in/wc/marks.json", "dot", lambda d: d["crossings"]),
    ("wc_walls", "wc", "data/in/wc/walls.json", "line", walls_of),
    ("wc_trees", "wc", "data/in/wc/trees.json", "dot", lambda d: d["trees"]),
    ("wc_details", "wc", "data/in/wc/details.json", "dot", garden_plants),
    ("wc_places", "wc", "data/in/wc/places.json", "dot", lambda d: [p for items in d.values() for p in items]),
    ("wc_landuse", "wc", "data/in/wc/landuse.json", "area", lambda d: [s for a in d["areas"] for s in a["shapes"]] + [s for w in d["water"] for s in w]),
    ("wc_ground", "wc", "data/in/wc/ground.json", "picture", heights),
    ("wc_ground_classes", "wc", "data/in/wc/ground_classes.json", "picture", classes),
    ("wc_parks", "wc", "data/in/wc/parks.json", "area", lambda d: [[f["ring"]] for f in d["floors"]]),
    ("wc_campus", "wc", "data/in/wc/campus.json", "area", lambda d: [s for c in d["covers"] for s in c["shapes"]]),
    ("wc_mall", "wc", "data/in/wc/mall.json", "dot", boxes),
    ("wc_irus", "wc", "data/in/wc/irus.json", "dot", boxes),
    ("wc_boards", "wc", "data/in/wc/boards.json", "dot", lambda d: [[s["x"], s["y"]] for s in d["signs"]] + [f["at"] for f in d["flags"]]),
    ("wc_yard", "wc", "data/in/wc/yard.json", "dot", lambda d: [p for items in d["standing"].values() for p in items]),
    ("shops", "wc", "data/in/shops.json", "dot", lambda d: [[s["x"], s["y"]] for s in d["shops"]]),
    ("gey_buildings", "gey", "data/in/gey/buildings.json", "area", lambda d: [[b["ring"]] for b in d]),
    ("gey_plots", "gey", "data/in/gey/plots.json", "area", lambda d: [[p["ring"], *(p.get("holes") or [])] for p in d]),
    ("gey_roads", "gey", "data/in/gey/roads_graph.json", "line", lambda d: [e["pts"] for e in d["edges"]]),
    ("gey_crossings", "gey", "data/in/gey/crossings.json", "dot", lambda d: d),
    ("gey_bus_stops", "gey", "data/in/gey/bus_stops.json", "dot", lambda d: d),
    ("gey_playarea", "gey", "data/in/gey/playarea.json", "line", lambda d: [d["ring"] + d["ring"][:1]]),
    ("gey_hadassim", "gey", "data/in/gey/hadassim.json", "line", lambda d: [d["ring"] + d["ring"][:1]]),
    ("fix_buildings", "fix", "data/fixes/buildings.json", "area", corrected_houses),
    ("fix_streets", "fix", "data/fixes/streets.json", "area", patches),
    ("fix_crossings", "fix", "data/fixes/crossings.json", "dot", lambda d: d["seen"]),
    ("fix_plots", "fix", "data/fixes/plots.json", "area", lambda d: [[r] for r in d["ring"].values()]),
    ("fix_trees", "fix", "data/fixes/trees.json", "dot", lambda d: d["remove"] + d["add"]),
    ("fix_built", "fix", "data/fixes/built.json", "dot", lambda d: [s["at"] for s in d["shift"]]),
    ("fix_shops", "fix", "data/fixes/shops.json", None, lambda d: d["shops"]),
    ("hadassim", "fix", "data/facts/hadassim.json", "area", lambda d: [[f["ring"]] for f in d["floors"] if "ring" in f]),
    ("mall", "fix", "data/facts/mall.json", "area", lambda d: [[f["ring"]] for f in d["floors"]] + [[r] for r in d["cut"]]),
    ("mall_inside", "fix", "data/facts/mall_inside.json", "dot", lambda d: [[s["x"], s["y"]] for s in d["shops"]]),
    ("meyasdim", "fix", "data/facts/meyasdim.json", "area", lambda d: [[f["ring"]] for f in d["floors"]]),
    ("karaso", "fix", "data/facts/karaso.json", "area", lambda d: [[d["ring"], d["pit"]]]),
    ("addresses", "fix", "data/facts/addresses.json", "dot", lambda d: [q[1:] for rows in d["numbers"].values() for q in rows]),
    ("land", "fix", "data/facts/land.json", "dot", lambda d: d["points"]),
    ("gardens", "fix", "data/facts/gardens.json", "area", lambda d: [[r] for g in d["plots"].values() for r in g["paved"]]),
    ("pools", "fix", "data/facts/pools.json", "area", lambda d: [[q["ring"]] for q in d["pools"]]),
    ("plants", "fix", "data/facts/plants.json", None, lambda d: d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list))),
]
SPOTS = ("kartaview", "amit_walk", "amit_bus")
NOT_LISTED = {"data/in/wc/photo_spots.json", "data/facts/shoprooms.json", "data/facts/roofs.json", "data/facts/street_look.json"}  # shown under the images; made from the map and its photos, not a source of shapes


def sources():
    """The table "The town map" of docs/sources.md: every cell as text, with its links."""
    text = (ROOT / "docs" / "sources.md").read_text(encoding="utf-8")
    if "## The town map" not in text:
        sys.exit('FAIL docs/sources.md has no table under "## The town map"')
    rows = [line.strip().strip("|").split(" | ") for line in text.split("## The town map")[1].split("\n## ")[0].splitlines() if line.startswith("| ")][1:]
    bad = [r[0] for r in rows if len(r) != 5]
    if bad:
        sys.exit(f"FAIL docs/sources.md: these rows don't have 5 columns: {bad}")
    out = []
    for name, link, licence, date, _ in rows:
        address, more = re.search(r"https?://[^\s,]+", link), LINK.search(licence)
        out.append({"name": name.replace("`", "").strip(), "link": address and address[0], "licence": LINK.sub(r"\1", licence).replace("`", "").strip(), "licenceLink": more and more[2], "date": date.strip()})
    return out


def found():
    path = ROOT / "data" / "photos.json"
    photos = json.loads(path.read_text(encoding="utf-8"))["photos"] if path.exists() else []
    lost = [p["copy"] for p in photos if p.get("copy") and not (FOUND / p["copy"]).is_file()]
    if lost:
        sys.exit(f"FAIL data/photos.json names pictures that are not in public/map/found/: {lost[:20]}")
    return photos


def write(out, pack):
    """out: folder of the page's data. pack: points to steps, as in map_page.py."""
    listed = {f[2] for f in FILES} | NOT_LISTED
    here = {p.relative_to(ROOT).as_posix() for folder in ("in", "fixes", "facts") for p in (ROOT / "data" / folder).rglob("*.json")}
    if here != listed:
        sys.exit(f"FAIL tools/map_sources.py and the data folders differ: {sorted(here ^ listed)}")
    folder = out / "used"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.json"):
        old.unlink()
    save = lambda name, data: (folder / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    dots = lambda points: {"kind": "dot", "items": pack(sorted(points, key=lambda p: (p[0] // 50, p[1])))}
    files = []
    for name, whose, path, kind, shapes in FILES:
        got = shapes(read(path))
        if kind == "picture":
            shape, count = got
            save(name, shape)
        else:
            count = len(got)
            if kind == "dot":
                save(name, dots(got))
            elif kind:
                save(name, {"kind": kind, "items": [[pack(r) for r in item] if kind == "area" else pack(item) for item in got]})
        files.append({"id": name, "whose": whose, "path": path, "count": count, "drawn": bool(kind)})
    spots, photos = read("data/in/wc/photo_spots.json"), found()
    for name in SPOTS:
        save(name, dots(spots[name]))
    text = json.dumps({"files": files, "spots": [{"id": n, "count": len(spots[n])} for n in SPOTS], "photos": photos, "sources": sources()}, ensure_ascii=False, separators=(",", ":"))
    (out / "used.json").write_text(text, encoding="utf-8")
    size = sum(f.stat().st_size for f in folder.iterdir()) / 1e6
    print(f"PASS used.json: {len(files)} data files, {len(photos)} photos of places, {size:.1f} MB of shapes")
