import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import photo_order
from govmap_browser import VIEW_TILES, is_govmap
from govmap_geo import Area, by_priority, lonlat_to_tile, tile_to_itm, tile_to_lonlat, tiles_in, view_of
from govmap_store import Store, hide_token

TILE = "https://basemaps.govmap.gov.il/tms/orto2026me/20/625888/425555.jpg"
JPEG = b"\xff\xd8rest"


def test_tile_position_survives_the_round_trip():
    x, y = lonlat_to_tile(34.888, 32.27, 20)
    assert tile_to_lonlat(x, y, 20) == pytest.approx((34.888, 32.27))


def test_israeli_grid_matches_a_point_gey_measured():
    # The town's old map origin, 32.268 N 34.88 E, is about 188,700 / 686,200 on the grid.
    x, y = tile_to_itm(*lonlat_to_tile(34.88, 32.268, 20), 20)
    assert x == pytest.approx(188_700, abs=300)
    assert y == pytest.approx(686_200, abs=300)


def test_an_upside_down_area_is_refused():
    with pytest.raises(ValueError):
        Area(south=32.3, west=34.8, north=32.2, east=34.9)


def test_tiles_come_in_whole_views_from_the_centre_out():
    tiles = [(x, y) for x in range(20) for y in range(20)]
    ordered = by_priority(tiles, (12, 7), 5, {view_of(tile, 5): 0 for tile in tiles})
    assert sorted(ordered) == tiles
    assert {view_of(tile, 5) for tile in ordered[:25]} == {(10, 5)}
    views = [view_of(tile, 5) for tile in ordered]
    assert sum(a != b for a, b in zip(views, views[1:])) == 15


def test_hadassim_and_houses_come_first_and_none_is_lost():
    area = json.loads((photo_order.ROOT / "tools" / "govmap_areas.json").read_text())["town"]
    tiles = tiles_in(Area(**area), 20)
    ordered, group = photo_order.in_order(tiles, 20)
    assert photo_order.VIEW == VIEW_TILES and len(tiles) == 10_998 and sorted(ordered) == sorted(tiles)
    assert [group[tile] for tile in ordered] == sorted(group.values()) and set(group.values()) == {0, 1, 2, 3, 4}
    assert group[tuple(map(int, lonlat_to_tile(34.8851, 32.2865, 20)))] == 0  # in the middle of Hadassim
    views = [view_of(tile, 5) for tile in ordered]
    assert sum(a != b for a, b in zip(views, views[1:])) == len(set(views)) - 1


def test_only_govmap_counts_as_govmap():
    assert is_govmap(TILE)
    assert not is_govmap("https://govmap.gov.il.example.com/a.jpg")
    assert not is_govmap("https://notgovmap.gov.il/a.jpg")


def test_the_token_is_hidden_and_never_kept(tmp_path):
    address = "https://www.govmap.gov.il/map.js?a=1&token=SECRET&b=2"
    assert "SECRET" not in hide_token(address) and "b=2" in hide_token(address)
    store = Store(tmp_path)
    assert not store.write(address, b"x", "text/javascript")
    store.log(address, 200)
    assert "SECRET" not in store.log_path.read_text()
    assert store.requests_today() == 1


def test_a_tile_is_kept_once_and_an_error_page_is_not(tmp_path):
    store = Store(tmp_path)
    assert not store.write(TILE, b"<html>", "text/html")
    assert not store.has_tile("orto2026me", 20, (625888, 425555))
    assert store.write(TILE, JPEG, "image/jpeg")
    assert store.has_tile("orto2026me", 20, (625888, 425555))
    assert store.read(TILE) == (JPEG, "image/jpeg")


def test_live_answers_are_not_kept(tmp_path):
    assert Store(tmp_path).path_for("https://www.govmap.gov.il/api/layers") is None


def test_a_new_run_knows_the_tiles_and_requests_of_earlier_ones(tmp_path):
    earlier = Store(tmp_path)
    earlier.write(TILE, JPEG, "image/jpeg")
    earlier.log(TILE, 200)
    later = Store(tmp_path)
    assert later.has_tile("orto2026me", 20, (625888, 425555))
    assert later.requests_today() == 1
