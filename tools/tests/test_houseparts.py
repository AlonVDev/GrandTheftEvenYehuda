import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data" / "build"))

from houseparts import motion  # noqa: E402

HOUSE = [[0, 0], [10, 0], [10, 6], [4, 6], [4, 8], [0, 8]]


def test_what_stands_beside_a_house_moves_and_turns_with_it():
    c, s = math.cos(0.2), math.sin(0.2)
    there = lambda x, y: (x * c - y * s + 30, x * s + y * c - 5)
    to, turn, same = motion(HOUSE, [list(there(x, y)) for x, y in HOUSE])
    assert same and abs(turn - 0.2) < 1e-6
    assert math.dist(to(12, 3), there(12, 3)) < 1e-6


def test_a_house_with_a_new_outline_only_shifts_its_things():
    to, turn, same = motion(HOUSE, [[20, 0], [30, 0], [30, 8], [20, 8]])
    assert not same and turn == 0
