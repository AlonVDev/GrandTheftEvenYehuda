"""Tile arithmetic for GovMap's aerial photo. Pure functions: no network, no files."""
import math
from dataclasses import dataclass
from functools import cache

TILE_PIXELS = 256
EARTH_CIRCUMFERENCE = 2 * math.pi * 6378137

Tile = tuple[int, int]


@dataclass(frozen=True)
class Area:
    south: float
    west: float
    north: float
    east: float

    def __post_init__(self):
        if not (self.south < self.north and self.west < self.east):
            raise ValueError("an area needs south < north and west < east")


def lonlat_to_tile(lon: float, lat: float, zoom: int) -> tuple[float, float]:
    """Fractional web-mercator tile position; y grows southwards."""
    count = 2**zoom
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2
    return (lon + 180) / 360 * count, y * count


def tile_to_lonlat(x: float, y: float, zoom: int) -> tuple[float, float]:
    count = 2**zoom
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / count))))
    return x / count * 360 - 180, lat


@cache
def _to_itm():
    # Only the download needs this library: the map build, which also runs when the game is published, does without.
    from pyproj import Transformer

    return Transformer.from_crs("EPSG:4326", "EPSG:2039", always_xy=True)


def tile_to_itm(x: float, y: float, zoom: int) -> tuple[float, float]:
    """Israeli grid position, which is what GovMap's API expects."""
    return _to_itm().transform(*tile_to_lonlat(x, y, zoom))


def tile_range(area: Area, zoom: int) -> tuple[int, int, int, int]:
    """First and last tile, inclusive: x0, y0, x1, y1."""
    x0, y0 = lonlat_to_tile(area.west, area.north, zoom)
    x1, y1 = lonlat_to_tile(area.east, area.south, zoom)
    return int(x0), int(y0), int(x1), int(y1)


def tiles_in(area: Area, zoom: int) -> list[Tile]:
    x0, y0, x1, y1 = tile_range(area, zoom)
    return [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]


def metres_per_pixel(lat: float, zoom: int) -> float:
    return EARTH_CIRCUMFERENCE * math.cos(math.radians(lat)) / (2**zoom * TILE_PIXELS)


def view_of(tile: Tile, size: int) -> Tile:
    """Top-left tile of the map view that shows this tile. Views never overlap."""
    return tile[0] - tile[0] % size, tile[1] - tile[1] % size


def by_priority(tiles: list[Tile], centre: Tile, view_size: int, group: dict[Tile, int]) -> list[Tile]:
    """Whole views, the lowest group first and in each group from the centre out. group: one number per view."""

    def key(tile: Tile):
        view = view_of(tile, view_size)
        middle = view_size / 2
        distance = math.hypot(view[0] + middle - centre[0], view[1] + middle - centre[1])
        return group[view], distance, view, tile

    return sorted(tiles, key=key)
