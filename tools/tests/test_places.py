"""The places filmed on foot (data/build/hadassim.py): cutting a corner out of a building, and the parts of a front."""
import sys
from pathlib import Path

import numpy as np
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).parents[2] / "data" / "build"))
from frontparts import arc, prism  # noqa: E402
from hadassim import outside  # noqa: E402
from yardparts import Kit  # noqa: E402


def area(tris):
    return sum(np.linalg.norm(np.cross(np.subtract(b, a), np.subtract(c, a))) / 2 for a, b, c in tris)


def test_a_cut_keeps_only_what_is_outside_the_ring():
    ring = [(1, 1), (3, 1), (3, 3), (1, 3)]
    sides = [(np.array(p, float), np.array([q[1] - p[1], p[0] - q[0]], float)) for p, q in zip(ring, ring[1:] + ring[:1])]
    square = [((0, 0, 5), (4, 0, 5), (4, 4, 5)), ((0, 0, 5), (4, 4, 5), (0, 4, 5))]
    left = [t for q in square for t in outside(np.array(q, float), sides)]
    assert abs(area(left) - 12) < 1e-6
    hole = Polygon(ring).buffer(-1e-6)
    assert not any(Polygon([p[:2] for p in t]).intersection(hole).area > 1e-6 for t in left)


def test_a_curve_goes_through_its_three_points():
    pts = arc((0, 0), (1, 1), (2, 0), 10)
    assert np.allclose(pts[0], (0, 0)) and np.allclose(pts[5], (1, 1)) and np.allclose(pts[-1], (2, 0))


def test_a_canopy_with_a_hole_is_open_there_and_closed_on_its_sides():
    kit = Kit(lambda x, y: 0)
    prism(kit, [(0, 0), (4, 0), (4, 4), (0, 4)], 2, 3, "#ffffff", hole=[(1, 1), (3, 1), (3, 3), (1, 3)])
    sides, top, under = (area(t) for _, _, t in kit.shapes)
    assert abs(sides - (16 + 8)) < 1e-6 and abs(top - 12) < 1e-6 and abs(under - 12) < 1e-6
