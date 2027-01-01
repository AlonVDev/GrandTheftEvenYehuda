"""The council's house numbers and street names, from the raw GovMap answers to data/facts/addresses.json.

    python3 tools/council_addresses.py <folder with the raw answers>

It asks GovMap for nothing. GovMap gives a point for a number, and for a street only the middle of each piece. So a road of ours takes
the council's name when such a middle lies on it and the lengths agree, or when the houses along it have that address."""
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "facts" / "addresses.json"
NUMBERS, STREETS = "layer_220342", "layer_220344"
DRIVE = {"primary", "secondary", "tertiary", "residential", "living_street", "unclassified", "trunk"}
ON = 6           # metres: the middle of a council street lies on our road
ALONG = 60       # metres from a house number to its street
ALIKE = (0.6, 1.6)  # length of our road by the council's
# The two layers do not always spell a street alike. The fuller spelling of the street layer goes on the signs.
SPELLING = {"הורד": "הוורד", "זויתן": "זוויתן", "המיסדים": "המייסדים", "האיזמרגד": "האזמרגד", "אילת השחר": "איילת השחר", "סמטת הגומא": "סמטת גומא", "קבוץ גלויות": "קיבוץ גלויות", "הורדים": "סמטת הוורדים"}
OURS = {"סמטת הוורדים"}  # the council writes it in one layer only, and shorter


def metres(x, y):
    """Web mercator to the game's metres (src/map/geo.ts)."""
    rad, lat0, lon0 = math.pi / 180, 32.268, 34.88
    a, e2 = 6378137, 0.00669437999014
    s2, c, t = math.sin(lat0 * rad) ** 2, math.cos(lat0 * rad), math.tan(lat0 * rad)
    m, n = a * (1 - e2) / (1 - e2 * s2) ** 1.5, a / math.sqrt(1 - e2 * s2)
    u, v = x / a - lon0 * rad, 2 * math.atan(math.exp(y / a)) - math.pi / 2 - lat0 * rad
    return n * c * u * (1 - t * v), m * v + n * c * c * t * u * u / 2


def entries(folder):
    """Every number [street, number, x, y] and street piece [name, length, x, y], each once."""
    found = {NUMBERS: {}, STREETS: {}}
    for f in sorted(Path(folder).glob("*.json")):
        for layer in json.loads(f.read_text(encoding="utf-8")).get("ok", {}).get("data", []):
            for e in layer["entities"]:
                found[layer["name"]][e["objectId"]] = [q["fieldValue"] for q in e["fields"]], metres(*e["centroid"])
    say = lambda s: SPELLING.get(s.strip(), s.strip()) if s else None
    return [[say(v[0]), str(v[1]).strip(), *p] for v, p in found[NUMBERS].values() if v[0] and v[1]], [[say(v[0]), float(v[2]), *p] for v, p in found[STREETS].values() if v[0]]


def rename(roads, numbers, streets):
    """Road id -> the council's name, for every road whose name differs."""
    lines = [LineString(r["pts"]) for r in roads]
    tree, middle, houses = STRtree(lines), defaultdict(Counter), defaultdict(Counter)
    for name, length, x, y in streets:
        k = int(tree.nearest(Point(x, y)))
        if lines[k].distance(Point(x, y)) < ON:
            middle[k][name] += length
    for street, _, x, y in numbers:
        near = [k for k in tree.query(Point(x, y).buffer(ALONG)) if roads[k]["class"] in DRIVE or roads[k]["name"]]
        if near:
            houses[min(near, key=lambda k: (lines[k].distance(Point(x, y)), k))][street] += 1
    council, out, kept = {s for s, *_ in streets} | OURS, {}, []
    # first a whole street whose name the council does not have
    for name in sorted({r["name"] for r in roads if r["name"]} - council):
        mine = [k for k, r in enumerate(roads) if r["name"] == name]
        votes = sum((Counter({s: v / 10 for s, v in middle[k].items()}) + houses[k] for k in mine), Counter())
        best, n = max(votes.items(), key=lambda q: (q[1], q[0]), default=(None, 0))
        if n * 60 >= sum(lines[k].length for k in mine) and n > sum(votes.values()) / 2:
            out.update({roads[k]["id"]: best for k in mine})
        else:
            kept.append(name)
    # then single pieces
    for k, r in enumerate(roads):
        now = out.get(r["id"], r["name"])
        if not now and r["class"] not in DRIVE | {"service", "pedestrian"}:
            continue
        fits = [s for s, v in middle[k].items() if s != now and ALIKE[0] < lines[k].length / v < ALIKE[1]]
        best = max(fits, key=lambda s: (houses[k][s], middle[k][s], s), default=None)
        if best is None and not now and houses[k]:
            s, n = max(houses[k].items(), key=lambda q: (q[1], q[0]))
            best = s if n >= 4 and n > sum(houses[k].values()) * 0.6 else None
        if best and now not in middle[k] and (not now or houses[k][best] > houses[k][now] or (houses[k][best] == houses[k][now] and lines[k].length > 20)):
            out[r["id"]] = best
    return {i: s for i, s in out.items() if s != next(r["name"] for r in roads if r["id"] == i)}, kept


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    numbers, streets = entries(sys.argv[1])
    if not numbers or not streets:
        sys.exit(f"FAIL no answers in {sys.argv[1]}")
    roads = [r for r in json.loads((ROOT / "data/in/wc/streets.json").read_text(encoding="utf-8"))["roads"] if len(r["pts"]) > 1]
    names, kept = rename(roads, numbers, streets)
    by = defaultdict(list)
    for s, n, x, y in numbers:
        by[s].append([n, round(x, 1), round(y, 1)])
    first = lambda q: (int("".join(c for c in q[0] if c.isdigit()) or 0), q)
    out = {"source": "GovMap layers 220342 (house numbers) and 220344 (streets), Survey of Israel and Even Yehuda council", "read": "2027-01-01",
           "note": "Made by tools/council_addresses.py. numbers: street -> [number, x, y] in game metres. streets: our road id -> the council's name where ours differed",
           "numbers": {s: sorted(by[s], key=first) for s in sorted(by)}, "streets": {str(i): names[i] for i in sorted(names)}}
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace('"numbers":{', '"numbers":{\n').replace("]],", "]],\n").replace('"streets":{', '\n"streets":{')
    OUT.write_text(text + "\n", encoding="utf-8")
    print(f"PASS {len(numbers)} house numbers in {len(by)} streets, {len(names)} roads get another name; the council does not have: {', '.join(kept)[:600]}")


if __name__ == "__main__":
    main()
