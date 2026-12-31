import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data" / "build"))

from frontdoor import CORNER, Fronts, swap  # noqa: E402
from shapely.geometry import LineString, box  # noqa: E402


class Flat:
    def at(self, x, y):
        return 10.0


def house(k, x, openings=()):
    return {"id": k, "ring": [[x, 0], [x + 10, 0], [x + 10, 8], [x, 8]], "base": 10.2, "openings": list(openings)}


STREET = {"class": "residential", "pts": [[-40, -12], [60, -12]]}
PLOT = {"rings": [[[-3, -7], [13, -7], [13, 12], [-3, 12]]], "buildings": [1]}


def fronts(houses, roads=(STREET,), plots=(PLOT,), trees=((500, 500),)):
    return Fronts(houses, list(plots), box(-40, -17, 60, -7), list(roads), Flat(), list(trees))


def test_the_door_looks_at_the_street_and_keeps_off_the_corners():
    h = house(1, 0)
    got = fronts([h]).best(h, {})
    e, t = got["door"]
    assert e == 0 and CORNER <= t <= 10 - CORNER
    assert got["doorAt"][2:4] == [0, -1]


def test_a_path_behind_the_house_does_not_count_as_its_street():
    h = house(1, 0)
    path = {"class": "footway", "pts": [[-40, 13], [60, 13]]}
    assert fronts([h], [STREET, path]).best(h, {})["door"][0] == 0
    assert fronts([h], [STREET, path], plots=[]).best(h, {})["door"][0] == 0


def test_the_door_keeps_off_windows_trees_and_garden_walls():
    h = house(1, 0, [[0, 5, 1.6, 3, 1.4, "house", 0]])
    t = fronts([h]).best(h, {})["door"][1]
    assert abs(t - 5) > 1.5 + 0.5
    trees = [(x, -2.5) for x in (0, 1, 2, 3)]
    assert next(fronts([h], trees=trees).places(h))[2] > 6
    wall = LineString([(0, -1.5), (6, -1.5)])
    assert next(fronts([house(1, 0)]).places(house(1, 0), [wall]))[2] > 5


def test_a_window_in_the_way_goes_to_the_place_of_the_old_door():
    window, shop = [0, 5, 1.6, 1.3, 1.4, "house", 0], [0, 5, 1.45, 6, 2.7, "shop", 0]
    assert swap(house(1, 0, [window]), 0, 5, [1, 4]) == [[1, 4, *window[2:]]]
    assert swap(house(1, 0, [window]), 2, 5, [1, 4]) == [window]
    narrow = swap(house(1, 0, [shop]), 0, 5, [1, 4])
    assert len(narrow) == 1 and narrow[0][3] < 3
