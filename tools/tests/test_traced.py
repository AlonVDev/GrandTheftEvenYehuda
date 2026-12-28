import importlib
import sys
from pathlib import Path

from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data" / "build"))


def test_a_traced_street_replaces_the_old_one_only_inside_its_area():
    layout = importlib.import_module("2_layout")
    street = {"area": [[0, -10], [20, -10], [20, 10], [0, 10]], "road": [[0, 0], [20, 0], [20, 6], [0, 6]]}
    asphalt, sidewalk = layout.traced(box(-20, -3, 20, 3), box(-20, 3, 20, 5), [street])
    assert asphalt.symmetric_difference(box(-20, -3, 0, 3).union(box(0, 0, 20, 6))).area < 0.1
    assert sidewalk.contains(box(1, -2.9, 19, -0.1)) and sidewalk.contains(box(1, 6.1, 19, 8))
    assert sidewalk.intersection(asphalt).area < 0.1
