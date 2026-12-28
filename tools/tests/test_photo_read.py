import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import photo_read as pr

SCALE = 7.9


def ground(period, width=0.5):
    """Asphalt with a 9 by 3 metre field of white stripes that follow one another to the east."""
    im = np.full((300, 300, 3), 100, np.uint8)
    x = np.arange(300) / SCALE
    im[138:162, 114:185][:, (x[114:185] % period) < period * width] = 200
    return im


def test_zebra_is_found_with_its_direction():
    strength, share, angle = pr.stripes(ground(1.0), SCALE)
    on = (strength > pr.STRONG) & (share > pr.SHARE)
    assert on[145:155, 130:170].all()
    assert not on[:100].any()
    assert abs(np.sin(angle[150, 150])) < 0.05


def test_parking_bays_and_plain_asphalt_are_no_zebra():
    for im in (ground(2.5, 0.05), np.full((300, 300, 3), 100, np.uint8)):
        strength, share, _ = pr.stripes(im, SCALE)
        assert ((strength > pr.STRONG) & (share > pr.SHARE)).sum() < pr.SPOT * SCALE**2
