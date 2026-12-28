"""What lies and stands on White City's streets, from out/export/street_items_raw.json (see wc_street.js) to data/in/wc/street_items.json:
python3 tools/export/street_items.py
Painted lines are joined into whole strips; pictures (arrows, words, tar) become plain shapes."""
import json
import math
import sys

from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

RAW, OUT = "out/export/street_items_raw.json", "data/in/wc/street_items.json"
COLOR = {"d5d3c5": "white", "ffffff": "white", "b05f03": "yellow"}
LIMIT_MB = 1.6


def strokes(*lines, w):
    return unary_union([LineString(q).buffer(w / 2, cap_style=2, join_style=2) for q in lines])


def arrow(ahead, right, left):
    """In a square of side 1, pointing up."""
    parts = [box(-0.04, -0.49, 0.04, 0.2 if ahead else 0.02)]
    if ahead:
        parts.append(Polygon([(0, 0.47), (0.12, 0.18), (-0.12, 0.18)]))
    for s, on in ((1, right), (-1, left)):
        if on:
            parts += [Polygon([(-0.04 * s, -0.09), (0.18 * s, 0.07), (0.18 * s, -0.02), (0.03 * s, -0.15)]), Polygon([(0.14 * s, 0.17), (0.41 * s, 0.12), (0.23 * s, -0.09)])]
    return unary_union(parts)


def stop_word():
    """The word "stop" in Hebrew block letters, read from left to right on the ground."""
    w, h = 0.05, 0.42
    resh = strokes([(-0.44, h - w / 2), (-0.29, h - w / 2), (-0.265, h - 0.09), (-0.265, -h)], w=w)
    vav = strokes([(-0.17, h - w / 2), (-0.115, h - w / 2), (-0.115, -h)], w=w)
    tsadi = strokes([(0.0, h), (0.0, 0.2), (0.16, -h + w / 2), (-0.02, -h + w / 2)], [(0.17, h), (0.17, 0.12), (0.09, -0.08)], w=w)
    ayin = strokes([(0.27, h), (0.27, 0.0), (0.36, -h + 0.12)], [(0.43, h), (0.43, -0.12), (0.36, -h + 0.12), (0.25, -h)], w=w)
    return unary_union([resh, vav, tsadi, ayin])


def shape(cell):
    """Picture cell of White City's road items -> (paint, shape in a unit square, pointing up)."""
    tri = Polygon([(-0.4, 0.4), (0.4, 0.4), (0, -0.42)])
    return {0: ("tar", Point(0, 0).buffer(0.46, 6)), 1: ("tar", box(-0.47, -0.47, 0.47, 0.47)), 2: ("tar", box(-0.49, -0.41, 0.49, 0.41)), 3: ("tar", Polygon([(-0.47, 0.45), (0.46, 0.47), (0.47, -0.44), (-0.45, -0.46)])),
            6: ("white", stop_word()), 7: ("white", tri.difference(tri.buffer(-0.075, join_style=2))), 8: ("white", arrow(True, False, False)), 9: ("white", arrow(False, True, False)),
            10: ("white", arrow(True, True, False)), 11: ("white", arrow(False, False, True))}.get(cell)


def main():
    d = json.load(open(RAW))
    paint = {"white": [], "yellow": [], "tar": []}
    for m in d["marks"]:
        paint[COLOR[m["color"]]].append(Polygon(m["ring"]).buffer(0.012, join_style=2))
    # neighbouring pieces overlap by the 1.2 cm added above; taking it off again leaves whole strips
    out = {k: [p for p in (q.simplify(0.02) for q in getattr(unary_union(v).buffer(-0.012, join_style=2), "geoms", [])) if p.area > 0.02] for k, v in paint.items()}
    for cell, x, y, dx, dy, w, l in d["items"]:
        s = shape(cell)
        if s:
            q = affinity.scale(s[1], w, l, origin=(0, 0))
            out[s[0]].append(affinity.translate(affinity.rotate(q, math.degrees(math.atan2(dy, dx)) - 90, origin=(0, 0)), x, y))
    ring = lambda r: [round(v, 2) for p in list(r.coords)[:-1] for v in p]
    flat = lambda p: [ring(p.exterior)] + [ring(h) for h in p.interiors]
    data = {"note": "White City v191. Metres, x east, y north. paint: shapes as [outer, hole, ...], each ring x y x y ... tar is a dark repair under a cover or in the road.",
            "paint": {k: [flat(p) for q in v for p in getattr(q, "geoms", [q])] for k, v in out.items()}, **{k: v for k, v in d.items() if k not in ("marks", "items", "stairs")}}
    s = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    open(OUT, "w").write(s)
    mb = len(s.encode()) / 1e6
    print("PASS" if mb < LIMIT_MB else "FAIL", OUT, f"{mb:.2f} MB,", ", ".join(f"{len(v)} {k}" for k, v in data["paint"].items()), ", ".join(f"{len(v)} {k}" for k, v in d.items() if k != "marks"))
    sys.exit(mb >= LIMIT_MB)


main()
