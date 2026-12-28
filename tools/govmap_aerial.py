#!/usr/bin/env python3
"""Download GovMap's 2026 aerial photo of an area, slowly, and join it into one picture.

  python tools/govmap_aerial.py plan    council_street   what is missing (no network)
  python tools/govmap_aerial.py fetch   council_street   download what is missing
  python tools/govmap_aerial.py picture council_street   join the tiles into one JPEG

An area is a name from tools/govmap_areas.json or south,west,north,east in degrees.
Rules for GovMap: .claude/rules/sources.md. Credit: Survey of Israel.
"""
import argparse
import asyncio
import json
import sys
from pathlib import Path

from PIL import Image

from govmap_geo import TILE_PIXELS, Area, metres_per_pixel, tile_range, tile_to_lonlat, tiles_in
from govmap_store import Store
from photo_order import GROUPS, in_order

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_STORE = ROOT / "data" / "raw" / "govmap"
AREAS = Path(__file__).with_name("govmap_areas.json")
DAILY_LIMIT = 1500
SECONDS_PER_TILE = 2.5  # the pause, plus a usual answer
MAX_PICTURE_PIXELS = 400_000_000


def read_area(text: str) -> Area:
    areas = json.loads(AREAS.read_text())
    if text in areas:
        return Area(**areas[text])
    try:
        south, west, north, east = (float(part) for part in text.split(","))
        return Area(south, west, north, east)
    except (TypeError, ValueError) as error:
        raise argparse.ArgumentTypeError(
            f"'{text}' is not south,west,north,east or one of: {', '.join(areas)}"
        ) from error


def plan(store: Store, area: Area, zoom: int, layer: str) -> bool:
    tiles = tiles_in(area, zoom)
    _, group = in_order(tiles, zoom)
    left = [group[tile] for tile in tiles if not store.has_tile(layer, zoom, tile)]
    missing = len(left)
    room = max(0, DAILY_LIMIT - store.requests_today())
    print(f"{len(tiles)} tiles at {metres_per_pixel(area.south, zoom):.2f} m per pixel, {missing} missing")
    print("missing, in this order: " + ", ".join(f"{left.count(k)} {name}" for k, name in enumerate(GROUPS)))
    print(f"about {missing * SECONDS_PER_TILE / 60:.0f} minutes of download; {room} requests left today (UTC)")
    return True


def fetch(store: Store, area: Area, zoom: int, max_requests: int) -> bool:
    from govmap_browser import LAYER, fetch_tiles

    tiles, _ = in_order(tiles_in(area, zoom), zoom)
    if all(store.has_tile(LAYER, zoom, tile) for tile in tiles):
        print(f"PASS: all {len(tiles)} tiles are already here, nothing asked from GovMap")
        return True
    allowed = min(max_requests, DAILY_LIMIT - store.requests_today())
    if allowed <= 0:
        print(f"FAIL: today's limit of {DAILY_LIMIT} requests is used up; go on tomorrow (UTC)")
        return False

    def report(done, queue):
        print(f"{done} of {len(tiles)} tiles, {queue.sent} requests", flush=True)

    queue = asyncio.run(fetch_tiles(store, tiles, zoom, allowed, report))
    here = sum(store.has_tile(LAYER, zoom, tile) for tile in tiles)
    word = "FAIL" if queue.is_error else "PASS" if here == len(tiles) else "NOT FINISHED"
    print(f"{word}: {here} of {len(tiles)} tiles, {queue.sent} requests, {queue.stop_reason}")
    if word == "NOT FINISHED":
        print("run the same command again to go on")
    return not queue.is_error


def picture(store: Store, area: Area, zoom: int, layer: str, out: Path) -> bool:
    x0, y0, x1, y1 = tile_range(area, zoom)
    width, height = (x1 - x0 + 1) * TILE_PIXELS, (y1 - y0 + 1) * TILE_PIXELS
    missing = [t for t in tiles_in(area, zoom) if not store.has_tile(layer, zoom, t)]
    if missing:
        print(f"FAIL: {len(missing)} tiles are missing, run fetch first")
        return False
    # A JPEG side can't pass 65,535 pixels, and the whole picture is held in memory.
    if max(width, height) > 65_000 or width * height > MAX_PICTURE_PIXELS:
        print(f"FAIL: {width} x {height} pixels is too big for one picture, use a smaller area")
        return False
    joined = Image.new("RGB", (width, height))
    for x, y in tiles_in(area, zoom):
        with Image.open(store.tile_path(layer, zoom, (x, y))) as tile:
            joined.paste(tile, ((x - x0) * TILE_PIXELS, (y - y0) * TILE_PIXELS))
    out.parent.mkdir(parents=True, exist_ok=True)
    joined.save(out, quality=92)
    west, north = tile_to_lonlat(x0, y0, zoom)
    east, south = tile_to_lonlat(x1 + 1, y1 + 1, zoom)
    place = {
        "layer": layer, "zoom": zoom, "firstTile": [x0, y0], "projection": "EPSG:3857",
        "south": south, "west": west, "north": north, "east": east,
        "metresPerPixel": metres_per_pixel((south + north) / 2, zoom),
        "credit": "Survey of Israel / GovMap",
    }
    out.with_suffix(".json").write_text(json.dumps(place, indent=2) + "\n")
    print(f"PASS: {out} ({width} x {height}), position in {out.with_suffix('.json').name}")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["plan", "fetch", "picture"])
    parser.add_argument("area", type=read_area, help="a name, or south,west,north,east")
    parser.add_argument("--zoom", type=int, default=20, choices=[17, 18, 19, 20], help="20 is 0.13 m per pixel")
    parser.add_argument("--max-requests", type=int, default=DAILY_LIMIT, help="stop this run earlier")
    parser.add_argument("--out", type=Path, help="for picture; default <store>/pictures/area.jpg")
    parser.add_argument("--store", type=Path, default=DEFAULT_STORE, help="private folder that keeps every tile")
    options = parser.parse_args()

    from govmap_browser import LAYER

    store = Store(options.store)
    if options.command == "plan":
        passed = plan(store, options.area, options.zoom, LAYER)
    elif options.command == "fetch":
        passed = fetch(store, options.area, options.zoom, options.max_requests)
    else:
        out = options.out or options.store / "pictures" / "area.jpg"
        passed = picture(store, options.area, options.zoom, LAYER, out)
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
