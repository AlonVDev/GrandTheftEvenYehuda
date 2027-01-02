import json
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image
from shapely.affinity import translate

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import photo_check as pc

CORNER = (625888, 425555)  # the tile in the picture's top left


@pytest.fixture
def photo(tmp_path):
    """Four tiles of dark ground with one pale roof of 14 by 10 metres, standing 2 m east and 1 m south of our house."""
    im = np.full((512, 512, 3), 70, np.uint8)
    im[180:260, 200:311] = 200
    for i in (0, 1):
        (tmp_path / str(CORNER[0] + i)).mkdir()
        for j in (0, 1):
            Image.fromarray(im[j * 256:j * 256 + 256, i * 256:i * 256 + 256]).save(tmp_path / str(CORNER[0] + i) / f"{CORNER[1] + j}.jpg", quality=95)
    pc.PHOTO = pc.Photo(tmp_path)
    return pc.PHOTO


def roof(photo):
    return pc.Polygon([photo.metres(u, v) for u, v in ((200, 180), (311, 180), (311, 260), (200, 260))])


def test_metres_and_pixels_agree(photo):
    assert photo.px(photo.metres(123, 456)) == pytest.approx([123, 456], abs=0.01)


def test_a_shifted_house_is_found_at_its_real_place(photo):
    ours = translate(roof(photo), -2, 1)
    r = pc.house((7, [list(ours.exterior.coords)], None))
    assert r["verdict"] == "move"
    assert r["move"] == pytest.approx([2, -1], abs=0.3)


def test_a_house_in_its_place_stays(photo):
    assert pc.house((7, [list(roof(photo).exterior.coords)], None))["verdict"] == "ok"


def test_gey_wins_when_its_outline_is_the_roof(photo):
    p = roof(photo)
    x0, y0, x1, y1 = p.bounds
    ours = pc.box(x0 + 4, y0 - 6, x1 + 5, y1 - 3)
    r = pc.house((7, [list(ours.exterior.coords)], ("w1", list(p.exterior.coords))))
    assert r["verdict"] == "shape"


def test_a_decision_by_eye_wins_and_unknown_houses_fail(tmp_path, monkeypatch):
    monkeypatch.setattr(pc, "SEEN", tmp_path / "seen.json")
    pc.SEEN.write_text(json.dumps({"houses": {"gone": [1]}}))
    assert pc.seen([{"id": 1, "verdict": "ok"}])[0]["verdict"] == "gone"
    with pytest.raises(SystemExit):
        pc.seen([{"id": 2, "verdict": "ok"}])


def test_apply_counts_a_move_from_the_first_place():
    fixes = {"move": {"7": [1, 1]}, "outline": {}, "remove": [3], "replace": {}}
    found = {"move": {"5": [1, 0]}, "shape": {"7": "w1"}, "gone": [9]}
    out = pc.fixed(fixes, found, {5: [[10, 10]]}, {5: [[12, 10.5]]})
    assert out["move"] == {"5": [3, 0.5]} and out["outline"] == {"7": "w1"} and out["remove"] == [3, 9]
    assert pc.json.loads(pc.lines(out)) == out


def test_apply_moves_the_corners_of_a_house_with_its_own_outline():
    fixes = {"move": {"4": [1, 1]}, "outline": {"2": "w1"}, "remove": [], "replace": {}, "add": {"210001": {"ring": [[0, 0], [4, 0], [4, 4]]}},
             "roof": {"2": [5, None, [[1, 1, 6, 4, 0, 0, 0.4]]]}}
    found = {"move": {"2": [1, 2], "210001": [-1, 0]}, "shape": {}, "trace": {"4": [[0, 0], [5, 0], [5, 5]]}, "gone": []}
    out = pc.fixed(fixes, found, {}, {2: [[0, 0], [3, 0], [3, 3]]})
    assert out["outline"] == {"2": [[1, 2], [4, 2], [4, 5]], "4": [[0, 0], [5, 0], [5, 5]]} and out["move"] == {}
    assert out["add"]["210001"]["ring"][0] == [-1, 0] and out["roof"]["2"][2] == [[2, 3, 6, 4, 0, 0, 0.4]]


def test_two_houses_never_share_an_outline():
    with pytest.raises(SystemExit):
        pc.fixed({"move": {}, "outline": {"1": "w1"}, "remove": [], "replace": {}}, {"move": {}, "shape": {"2": "w1"}, "gone": []}, {}, {})


def test_a_new_outline_keeps_windows_and_door_on_the_walls():
    sys.path.insert(0, str(pc.ROOT / "data" / "build"))
    import outline

    old = {"id": 1, "floors": 1, "base": 0, "top": 3.4, "roof": 5, "ring": [[0, 0], [10, 0], [10, 8], [0, 8]], "wings": [[5, 4, 10, 8, 0, 0, 0.56]], "pits": [],
           "door": [5, -0.1], "doorEdge": 0, "openings": [[0, 2, 1.6, 1.2, 1.2, 0], [1, 4, 1.6, 1.2, 1.2, 0], [2, 5, 1.6, 1.2, 1.2, 0]]}
    b = outline.fit(old, [[1, 1], [1, 11], [7, 11], [7, 9], [12, 9], [12, 1]])
    W = outline.walls(b["ring"])
    assert outline.poly([b["ring"]]).exterior.is_ccw
    assert W[b["doorEdge"]][5] < -0.99
    assert len(b["openings"]) >= 3 and all(q[3] / 2 < q[1] < W[q[0]][6] - q[3] / 2 for q in b["openings"])
    assert outline.union([outline.wing_shape(w) for w in b.get("wings", [])]).difference(outline.poly([b["ring"]]).buffer(0.3)).area < 5
