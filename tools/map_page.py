#!/usr/bin/env python3
"""Data files of the /map page, in src/map/data/. No network.

  python tools/map_page.py photos <govmap folder>   list the saved aerial tiles; copy them, and smaller
                                                    joined versions for zooming out, to public/map/photos/
                                                    (only for the /map page, never for the game)
  python tools/map_page.py town                     the game's finished map and the download order, packed for the
                                                    page, and what the map was made from (map_sources.py).
                                                    `npm run map` does this, so every published game has it

<govmap folder> holds ortho/<layer>/<zoom>/<x>/<y>.jpg: data/raw/govmap or its private backup.
"""
import argparse
import json
import math
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "map" / "data"
PICTURES = ROOT / "public" / "map" / "photos"
JPEG_END = b"\xff\xd9"
LAYER, ZOOM, WIDEST = "orto2026me", 20, 15
IN_THE_GROUND = ("manhole", "drain")
SAME_PLACE = 60  # metres
TREES = ("palm", "ey_cypress")


def save(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    (OUT / name).write_text(text, encoding="utf-8")
    return len(text.encode()) / 1e6


def tile_at(lon, lat):
    count = 2**ZOOM
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2
    return int((lon + 180) / 360 * count), int(y * count)


def photos(folder):
    """One text row per tile row, north to south: 1 = saved, 0 = missing."""
    town = json.loads((ROOT / "tools" / "govmap_areas.json").read_text())["town"]
    x0, y0 = tile_at(town["west"], town["north"])
    x1, y1 = tile_at(town["east"], town["south"])
    base = folder / "ortho" / LAYER / str(ZOOM)
    if not base.is_dir():
        sys.exit(f"FAIL no aerial tiles in {base}")
    saved, newest = set(), 0.0
    for x in range(x0, x1 + 1):
        column = base / str(x)
        if not column.is_dir():
            continue
        for entry in os.scandir(column):
            name, kind = os.path.splitext(entry.name)
            info = entry.stat()
            if kind == ".jpg" and name.isdigit() and y0 <= int(name) <= y1 and info.st_size:
                saved.add((x, int(name)))
                newest = max(newest, info.st_mtime)
    rows = ["".join("1" if (x, y) in saved else "0" for x in range(x0, x1 + 1)) for y in range(y0, y1 + 1)]
    day = datetime.fromtimestamp(newest, timezone.utc).date().isoformat() if saved else None
    before = OUT / "photos.json"
    if before.exists():
        old = sum(row.count("1") for row in json.loads(before.read_text())["rows"])
        if len(saved) < old:
            sys.exit(f"FAIL only {len(saved)} tiles here, the page already lists {old}: is this the full folder?")
    save("photos.json", {"zoom": ZOOM, "x0": x0, "y0": y0, "newest": day, "rows": rows})
    pictures(base, saved)
    print(f"PASS photos.json: {len(saved)} of {len(rows) * len(rows[0])} tiles, newest {day}")


def pictures(base, saved):
    """Copies what is new, then joins four pictures into one, again and again, up to the widest zoom."""
    from PIL import Image

    changed = set()
    for x, y in saved:
        source, copy = base / str(x) / f"{y}.jpg", PICTURES / str(ZOOM) / str(x) / f"{y}.jpg"
        if not copy.exists():
            picture = source.read_bytes()
            if not picture.endswith(JPEG_END):
                sys.exit(f"FAIL {source} is cut off: is the download still writing it?")
            copy.parent.mkdir(parents=True, exist_ok=True)
            copy.write_bytes(picture)
            changed.add((x, y))
    new = len(changed)
    for zoom in range(ZOOM - 1, WIDEST - 1, -1):
        kind = "jpg" if zoom + 1 == ZOOM else "webp"
        changed = {(x // 2, y // 2) for x, y in changed}
        for x, y in changed:
            joined = Image.new("RGBA", (512, 512))
            for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
                part = PICTURES / str(zoom + 1) / str(2 * x + i) / f"{2 * y + j}.{kind}"
                if part.exists():
                    with Image.open(part) as image:
                        joined.paste(image.convert("RGBA"), (256 * i, 256 * j))
            out = PICTURES / str(zoom) / str(x) / f"{y}.webp"
            out.parent.mkdir(parents=True, exist_ok=True)
            joined.resize((256, 256), Image.Resampling.BOX).save(out, quality=80)
    print(f"PASS public/map/photos: {new} new pictures")


def read(name):
    return json.loads((ROOT / "data" / "in" / name).read_text(encoding="utf-8"))


def inside(ring, x, y):
    hit = False
    for (ax, ay), (bx, by) in zip(ring, ring[-1:] + ring[:-1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def pack(points):
    """Whole decimetres, each point as the step from the one before."""
    out, px, py = [], 0, 0
    for p in points:
        x, y = round(p[0] * 10), round(p[1] * 10)
        out += [x - px, y - py]
        px, py = x, y
    return out


def queue():
    """The map views (5 by 5 photos) in the order they are downloaded, and what each one is fetched for, as a digit."""
    from govmap_geo import Area, tiles_in, view_of
    from photo_order import GROUPS, VIEW, in_order

    tiles, group = in_order(tiles_in(Area(**json.loads((ROOT / "tools" / "govmap_areas.json").read_text())["town"]), ZOOM), ZOOM)
    views = {view_of(t, VIEW): group[t] for t in tiles}
    steps = [n for (x, y), (px, py) in zip(views, [(0, 0), *views]) for n in ((x - px) // VIEW, (y - py) // VIEW)]
    return {"size": VIEW, "groups": GROUPS, "views": steps, "group": "".join(map(str, views.values()))}


def town():
    import map_sources
    from photo_rank import packed

    """Everything is read from the finished map build, so the page shows what the game shows."""
    built = ROOT / "out" / "map"
    if not (built / "5_street.json").exists() or not (ROOT / "public" / "world" / "index.json").exists():
        sys.exit("FAIL no finished map: run `npm run map`")
    layout, street = (json.loads((built / f"{name}.json").read_text(encoding="utf-8")) for name in ("2_layout", "5_street"))
    border = [tuple(p) for p in read("gey/playarea.json")["ring"]]
    near = lambda points: any(inside(border, p[0], p[1]) for p in points)
    trees, objects, homes, places = [], [], {}, []
    for f in sorted((ROOT / "public" / "world").glob("t_*.json")):
        tile = json.loads(f.read_text(encoding="utf-8"))
        trees += tile["trees"]
        for kind, items in tile["props"].items():
            if not kind.startswith(IN_THE_GROUND):
                (trees if kind.startswith(TREES) else objects).extend(items)
        for p in tile["plates"]:
            homes.setdefault(p["street"], []).append([p["number"], p["x"], p["y"]])
        for s in tile["shops"]:
            # A sign has two sides, and some are single letters.
            if len(s["name"]) > 1 and not any(q["name"] == s["name"] and math.dist((q["x"], q["y"]), (s["x"], s["y"])) < SAME_PLACE for q in places):
                places.append({k: s[k] for k in ("name", "sub", "category", "x", "y")})
    # Street areas are few and long, so they are all kept: the page cuts them at the border.
    areas = lambda polygons: [[pack(ring) for ring in p] for p in polygons]
    rings = lambda items: [[pack(i["ring"])] for i in items if near(i["ring"])]
    dots = lambda points: pack(sorted((p for p in points if near([p])), key=lambda p: (p[0] // 50, p[1])))
    layers = {
        "plots": ("area", [[pack(r) for r in p["rings"]] for p in layout["plots"] if near(p["rings"][0])]),
        "sidewalks": ("area", areas(layout["sidewalk"] + street["paths"])),
        "streets": ("area", areas(layout["asphalt"])),
        "buildings": ("area", rings(layout["buildings"])),
        "measured": ("area", rings(read("gey/buildings.json"))),
        "walls": ("line", [pack(f["pts"]) for f in street["fences"] if near(f["pts"])]),
        "trees": ("dot", dots(trees)),
        "crossings": ("dot", dots(street["crossings"])),
        "objects": ("dot", dots(objects)),
    }
    size = save("town.json", {"border": pack(border), "queue": queue(), "rank": packed(), "layers": [{"id": k, "kind": kind, "items": items} for k, (kind, items) in layers.items()]})
    counts = ", ".join(f"{len(items) // (2 if kind == 'dot' else 1)} {k}" for k, (kind, items) in layers.items())
    print(f"PASS town.json {size:.1f} MB: {counts}")
    save("find.json", {"homes": homes, "places": places})
    print(f"PASS find.json: {sum(map(len, homes.values()))} house numbers in {len(homes)} streets, {len(places)} places")
    map_sources.write(OUT, pack)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    jobs = parser.add_subparsers(dest="job", required=True)
    jobs.add_parser("photos").add_argument("folder", type=Path)
    jobs.add_parser("town")
    args = parser.parse_args()
    photos(args.folder) if args.job == "photos" else town()
