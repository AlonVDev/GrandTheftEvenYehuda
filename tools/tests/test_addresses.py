import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "data" / "build"), str(ROOT / "tools")]

import addresses  # noqa: E402
from council_addresses import rename  # noqa: E402

FACTS = json.loads((ROOT / "data/facts/addresses.json").read_text(encoding="utf-8"))
TWIN = {"id": 1, "kind": "house", "base": 10, "ring": [[0, 0], [14, 0], [14, 8], [0, 8]], "openings": [[0, 10, 1.5, 1, 1.2, ""]], "door": [0, 3], "doorAt": [3, 0, 0, -1, 10]}
STREET = {"id": 5, "class": "residential", "name": "הגפן", "pts": [[-20, -10], [40, -10]]}


def test_a_twin_house_gets_a_sign_at_each_half():
    signs = addresses.Signs([{**TWIN, "numbers": [["6", "הגפן", 11, 4], ["8", "הגפן", 3, 4]]}], [STREET]).out
    assert [s["number"] for s in signs] == ["8", "6"]
    eight, six = signs
    assert abs(eight["x"] - 3) < 2 and six["x"] > 8
    assert all((s["nx"], s["ny"], s["y"]) == (0, -1, 0) for s in signs)
    assert not 9.2 < six["x"] < 10.8  # not across the window


def test_a_number_on_a_wing_goes_to_the_front_door(monkeypatch):
    main, wing = {**TWIN}, {**TWIN, "id": 2, "annexOf": 1, "ring": [[14, 0], [20, 0], [20, 8], [14, 8]]}
    monkeypatch.setattr(addresses, "read", lambda p: {"numbers": {"הגפן": [["149", 17, 4], ["151", 60, 4]]}})
    alone = addresses.give([main, wing])
    assert main["numbers"] == [["149", "הגפן", 17, 4]] and "numbers" not in wing
    assert alone == [["151", "הגפן", 60, 4]]


def test_a_street_takes_the_councils_name_only_with_proof():
    roads = [{**STREET, "name": "Gefen"}, {**STREET, "id": 6, "name": "הבנים", "pts": [[-20, 200], [40, 200]]}]
    out, kept = rename(roads, [["הגפן", "1", 0, 0]], [["הגפן", 60, 10, -10]])
    assert out == {5: "הגפן"} and kept == ["הבנים"]


def test_the_two_real_homes_and_hebrew_only():
    has = lambda street, number: any(q[0] == number for q in FACTS["numbers"][street])
    assert has("אירוס הארגמן", "8") and has("ההדרים", "149")
    roads = json.loads((ROOT / "data/in/wc/streets.json").read_text(encoding="utf-8"))["roads"]
    names = [FACTS["streets"].get(str(r["id"]), r["name"]) for r in roads]
    assert not [n for n in names if n and any("a" <= c.lower() <= "z" for c in n)]


def test_the_number_of_an_empty_plot_stays_off_the_neighbours_wall(monkeypatch):
    house = {**TWIN}
    monkeypatch.setattr(addresses, "read", lambda p: {"numbers": {"הגפן": [["8", 3, 4], ["10", 22, 4]]}})
    assert addresses.give([house]) == [["10", "הגפן", 22, 4]] and [q[0] for q in house["numbers"]] == ["8"]
    lone = {**TWIN}
    monkeypatch.setattr(addresses, "read", lambda p: {"numbers": {"הגפן": [["10", 22, 4]]}})
    assert addresses.give([lone]) == [] and lone["numbers"][0][0] == "10"
