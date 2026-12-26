import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from govmap_browser import is_govmap
from govmap_geo import Area, best_view, lonlat_to_tile, tile_to_itm, tile_to_lonlat, tiles_in
from govmap_store import Store, copy_new_files, hide_token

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


def test_views_cover_every_tile_without_asking_twice():
    missing = set(tiles_in(Area(32.26841, 34.88743, 32.27111, 34.89061), 20))
    moves = 0
    while missing:
        first = min(missing)
        left, top = best_view(missing, first, 5)
        shown = {(left + dx, top + dy) for dx in range(5) for dy in range(5)}
        assert first in shown
        missing -= shown
        moves += 1
    assert moves <= 9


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


def test_backup_brings_tiles_and_the_longer_log_to_a_new_machine(tmp_path):
    old, new = Store(tmp_path / "old"), Store(tmp_path / "new")
    old.write(TILE, JPEG, "image/jpeg")
    old.log(TILE, 200)
    old.log(TILE, 200)
    new.log(TILE, 200)
    assert copy_new_files(old.root, new.root) == 2
    assert new.read(TILE) and new.requests_today() == 2
    assert copy_new_files(old.root, new.root) == 0
