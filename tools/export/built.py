"""What White City builds from boxes, faces and floors, from out/export/built_raw.json (see wc_built.js) to data/in/wc/:
python3 tools/export/built.py
Heights are kept above White City's own ground, so that everything can stand on ours."""
import json
import os
import sys

from shapely.geometry import Polygon
from shapely.ops import unary_union

RAW, OUT = "out/export/built_raw.json", "data/in/wc"
LIMIT_MB = 3.0
X, Z = lambda x: round(x - 1779.4, 3), lambda z: round(-(z + 5572.2), 3)
WATER = "?"
SURFACE = {"det": "paint", "courtS": "paint", "gwP": "plaster", "sail": "cloth"}  # batch in White City -> surface here
ELSEWHERE = {"park_bin", "tombstone", "orchard_tree", "trash_bag", "recycling_point", "pylon_hv", "kit_gas", "kit_gset", "bin_240", "bin_walk"}


def css(linear):
    """White City's colours are recorded as linear light; ours are written as usual web colours."""
    v = [int(linear[i : i + 2], 16) / 255 for i in (0, 2, 4)] if isinstance(linear, str) else [min(1, max(0, c)) for c in linear]
    return "#" + "".join(f"{round(255 * (c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)):02x}" for c in v)


def boxes(d, tags):
    """By surface: x, y, height of the foot, height of White City's ground there, length, width, height, direction of the length, colour, colour of the top."""
    out = {}
    for (tag, batch, x, y, z, w, h, dep, ry, col, top), land in zip(d["box"], d["under"]["box"]):
        if tags(tag):
            out.setdefault(SURFACE[batch], []).append([X(x), Z(z), round(y, 3), round(land, 2), w, dep, h, round(ry, 3), css(col)] + ([css(top)] if top and top != col else []))
    return out


def shells(d, tags, skip=()):
    """Loose triangles, grouped into what hangs together: {land, v: [[x, y, z]], parts: [[surface, colour, corner numbers]]}; z is above the sea and land is the ground below in White City."""
    tris = []
    for (tag, batch, a, b, c, col), land in zip(d["tri"], d["under"]["tri"]):
        if tags(tag) and batch not in skip:
            tris.append((SURFACE[batch], css(col), land, [a, b, c]))
    for (tag, batch, a, b, c, e, n, col), land in zip(d["face"], d["under"]["face"]):
        if tags(tag) and batch not in skip:
            tris += [(SURFACE[batch], css(col), land, [a, b, c]), (SURFACE[batch], css(col), land, [a, c, e])]
    key, up = lambda p: tuple(round(v * 50) for v in p), {}

    def root(k):
        while up.setdefault(k, k) != k:
            up[k] = up[up[k]]
            k = up[k]
        return k

    for _, _, _, t in tris:
        for p in t[1:]:
            up[root(key(p))] = root(key(t[0]))
    groups = {}
    for s, col, land, t in tris:
        groups.setdefault(root(key(t[0])), []).append(((s, col), land, t))
    out = []
    for g in groups.values():
        land, by = sum(q[1] for q in g) / len(g), {}
        for col, _, t in g:
            by.setdefault(col, []).append(t)
        v, seen, parts = [], {}, []
        for col, ts in by.items():
            idx = []
            for t in ts:
                # the same corner order as White City; its z runs the other way, and so does ours
                for p in t:
                    k = key(p)
                    if k not in seen:
                        seen[k] = len(v)
                        v.append([X(p[0]), Z(p[2]), round(p[1], 2)])
                    idx.append(seen[k])
            parts.append([*col, idx])
        out.append({"land": round(land, 2), "v": v, "parts": parts})
    return out


def floors(d, tags):
    """Flat ground cover in the order it was laid: colour, height over the ground, outline."""
    out = []
    for tag, batch, ring, col, y, land in d["floor"]:
        if tags(tag):
            out.append({"kind": "water" if batch == WATER else "floor", "color": css(col), "lift": round(y - land, 3), "ring": [[X(x), Z(z)] for x, z in ring]})
    return out


def court_lines(d):
    """Painted lines lie on the courts as many short strips; joined they are a few shapes."""
    by = {}
    for tag, batch, a, b, c, e, n, col in d["face"]:
        if tag == "park" and batch == "courtS":
            by.setdefault(col, []).append(Polygon([(X(p[0]), Z(p[2])) for p in (a, b, c, e)]).buffer(0.012, join_style=2))
    return by


def write(name, data):
    p = f"{OUT}/{name}.json"
    with open(p, "w") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    mb = os.path.getsize(p) / 1e6
    print(f"{'PASS' if mb <= LIMIT_MB else 'FAIL'} {name}.json {mb:.2f} MB: " + ", ".join(f"{len(v)} {k}" for k, v in data.items() if hasattr(v, "__len__") and k != "note"))
    return mb <= LIMIT_MB


def parks(d):
    tags, lines = lambda t: t == "park", court_lines(d)
    white = max(lines, key=lambda k: len(lines[k]))
    paint = [[[[round(x, 3), round(y, 3)] for x, y in r.coords] for r in [p.exterior, *p.interiors]] for p in unary_union(lines[white]).simplify(0.01).geoms]
    rest = {**d, "face": [f if not (f[1] == "courtS" and f[7] == white) else ["-", *f[1:]] for f in d["face"]]}
    return {"note": "White City's playgrounds, courts and special places, by tools/export/built.py", "floors": floors(d, tags), "lines": paint, "boxes": boxes(d, tags), "shells": shells(rest, tags),
            "props": {k: v for k, v in d["places"].items() if k not in ELSEWHERE and v and not k.startswith("swing_s")}, "swings": d["swings"], "boards": [[n, X(x), Z(z), round(y, 2), nx, -nz] for n, x, y, z, nx, nz in d["sign"]]}


def main():
    d = json.load(open(RAW))
    ok = write("parks", parks(d))
    sys.exit(0 if ok else 1)


main()
