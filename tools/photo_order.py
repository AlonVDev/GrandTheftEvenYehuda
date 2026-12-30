"""In which order the aerial photos are fetched: Hadassim (Alon, 2026-12-30), then houses, streets and open land. No network.

The map in data/in/ says what each photo shows. The download (govmap_aerial.py) and the /map page use this same list."""
import json
import math
from collections import Counter
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Polygon, box

from govmap_geo import Tile, by_priority, lonlat_to_tile, tile_to_lonlat, view_of

ROOT = Path(__file__).resolve().parent.parent
GROUPS = ("hadassim", "houses", "roads", "open", "outside")  # roads: streets, and views with only a few houses; outside: past the border of the play area
AROUND = 3.0  # metres round a house that belong in its photo
NEAR = 30.0  # metres round Hadassim that are fetched with it
MANY = 5  # photos with houses that make a map view one of the first: this brings most houses in the fewest nights
VIEW = 5  # photos in a row and in a column that GovMap loads for one map view
TOWN_CENTRE = (34.8890, 32.2697)  # longitude, latitude
# The map's frame, as in src/map/geo.ts: metres from the origin, x east, y north.
RAD, LAT, LON = math.pi / 180, 32.268, 34.88
_curve = 1 - 0.00669437999014 * math.sin(LAT * RAD) ** 2
NORTH, EAST = 6378137 * (1 - 0.00669437999014) / _curve**1.5, 6378137 / math.sqrt(_curve)


def metres(lon: float, lat: float) -> tuple[float, float]:
    a, b, c, t = (lon - LON) * RAD, (lat - LAT) * RAD, math.cos(LAT * RAD), math.tan(LAT * RAD)
    return EAST * c * a * (1 - t * b), NORTH * b + EAST * c * c * t * a * a / 2


def groups(tiles: list[Tile], zoom: int) -> dict[Tile, int]:
    """What each photo shows, as a place in GROUPS."""
    read = lambda name: json.loads((ROOT / "data" / "in" / name).read_text(encoding="utf-8"))
    border = Polygon(read("gey/playarea.json")["ring"])
    hadassim = Polygon(read("gey/hadassim.json")["ring"]).buffer(NEAR)
    houses = STRtree([Polygon(b["ring"]).buffer(AROUND) for b in read("wc/buildings.json")["buildings"] + read("gey/buildings.json")])
    streets = STRtree([Polygon(p[0], p[1:]).buffer(0) for p in read("wc/streets.json")["asphalt"]])
    out = {}
    for x, y in tiles:
        x0, y1 = metres(*tile_to_lonlat(x, y, zoom))
        x1, y0 = metres(*tile_to_lonlat(x + 1, y + 1, zoom))
        shown = box(x0, y0, x1, y1)
        out[x, y] = 0 if hadassim.intersects(shown) else 4 if not border.intersects(shown) else 1 if len(houses.query(shown, "intersects")) else 2 if len(streets.query(shown, "intersects")) else 3
    return out


def in_order(tiles: list[Tile], zoom: int) -> tuple[list[Tile], dict[Tile, int]]:
    """The same tiles, most useful first, and the group each one is fetched with, which its whole map view shares."""
    shows = groups(tiles, zoom)
    houses = Counter(view_of(tile, VIEW) for tile, group in shows.items() if group == 1)
    best: dict[Tile, int] = {}
    for tile, group in shows.items():
        view = view_of(tile, VIEW)
        if group and houses[view]:
            group = 1 if houses[view] >= MANY else 2
        best[view] = min(group, best.get(view, group))
    return by_priority(tiles, lonlat_to_tile(*TOWN_CENTRE, zoom), VIEW, best), {tile: best[view_of(tile, VIEW)] for tile in tiles}
