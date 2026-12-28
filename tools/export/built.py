"""What White City builds from boxes, faces and floors, from out/export/built_raw.json (see wc_built.js) to data/in/wc/:
python3 tools/export/built.py
Heights are kept above White City's own ground, so that everything can stand on ours."""
import json
import os
import sys

import boards
import campus
import houses
from campus import X, Z, css
from shapely.geometry import Polygon
from shapely.ops import unary_union

RAW, OUT = "out/export/built_raw.json", "data/in/wc"
LIMIT_MB = 3.0
WATER = "?"
# batch in White City -> surface here ("2": seen from both sides), and the colour its material adds
SURFACE = {"det": "paint", "courtS": "paint", "gwP": "plaster", "sail": "cloth", "gpath": "path", "roofF": "paint", "k_shop": "glass", "fence": "paint",
           "m_cr": "paint", "m_det": "paint", "m_tb": "paint", "m_dl": "paint", "m_pk": "paint", "m_fl": "paint", "m_gl": "glass", "m_rl": "glass2", "m_brick": "brick"}
TINT = {"k_shop": "0a0c0f", "m_gl": "03050d", "m_rl": "36444a", "m_dl": "ffd98a"}
ELSEWHERE = {"park_bin", "tombstone", "orchard_tree", "trash_bag", "recycling_point", "pylon_hv", "kit_gas", "kit_gset", "bin_240", "bin_walk"}


def tint(batch, col):
    return css(TINT[batch] if batch in TINT and col == "ffffff" else col)


def boxes(d, tags):
    """By surface: x, y, height of the foot, height of White City's ground there, length, width, height, direction of the length, colour, colour of the top."""
    out = {}
    for (tag, batch, x, y, z, w, h, dep, ry, col, top), land in zip(d["box"], d["under"]["box"]):
        if tags(tag):
            out.setdefault(SURFACE[batch], []).append([X(x), Z(z), round(y, 3), round(land, 2), w, dep, h, round(ry, 3), tint(batch, col)] + ([css(top)] if top and top != col else []))
    return out


def facing(a, b, c, n):
    """The corners in the order in which the triangle is seen from the side White City says is its front."""
    u, v = [b[i] - a[i] for i in range(3)], [c[i] - a[i] for i in range(3)]
    k = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]
    return [a, b, c] if k >= 0 else [a, c, b]


def shells(d, tags, skip=()):
    """Loose triangles, grouped into what hangs together: {land, v: [[x, y, z]], parts: [[surface, colour, corner numbers]]}; z is above the sea and land is the ground below in White City."""
    tris = []
    for (tag, batch, a, b, c, col), land in zip(d["tri"], d["under"]["tri"]):
        if tags(tag) and batch not in skip:
            tris.append((SURFACE[batch], css(col), land, [a, b, c]))
    for (tag, batch, a, b, c, e, n, col), land in zip(d["face"], d["under"]["face"]):
        if tags(tag) and batch not in skip:
            tris += [(SURFACE[batch], tint(batch, col), land, q) for q in (facing(a, b, c, n), facing(a, c, e, n))]
    return hang(tris)


def hang(tris):
    """Groups of [surface, colour, height of the ground, three corners] that hang together."""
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


def sign(name, sub, bg, fg, x, y, z, nx, nz, w, h):
    return {"name": name, "sub": sub, "category": "sign", "bg": bg, "fg": fg, "x": X(x), "y": Z(z), "z": round(y, 2), "nx": round(nx, 4), "ny": round(-nz, 4), "w": w, "h": h, "major": False, "source": "white-city v191"}


def mall_signs(d):
    """Loose letters along the curved canopy (no board behind them), the cinema's board and the name over the door."""
    on = [q for q in d["letters"] if 2740 < q[1] < 2820 and -5740 < q[3] < -5660]
    word = {"ה": ("#3d7bff", 1.37), "ד": ("#3d7bff", 1.37), "ר": ("#3d7bff", 1.37), "י": ("#3d7bff", 1.37), "ם": ("#3d7bff", 1.37), **{c: ("#22e08e", 1.16) for c in "city"}}
    out = [sign(t, "", "", word[t][0], x, y, z, nx, nz, word[t][1], round(word[t][1] * 1.3, 2)) for t, x, y, z, nx, nz in on if t in word]
    t, x, y, z, nx, nz = next(q for q in on if q[0] == "לב")
    out.append(sign("לב", "אבן יהודה", "#d8231d", "#ffffff", x, y - 0.21, z, nx, nz, 2.7, 1.9))
    (name,), w, h, x, y, z, ry, bg, fg = next(b for b in d["board"] if b[0] == ["קניון ההדרים"])
    return out + [sign(name, "", bg, fg, x, y, z, 0, -1, w, h)]


def mall(d):
    """The mall stands on its own terrace, so it keeps White City's heights. Pools of light for the night are left out."""
    tags, street = lambda t: t == "mall", lambda t: t == "mallstreet"
    return {"note": "The outside of the mall (building 1267), by tools/export/built.py", "replaces": [1267], "rigid": True, "boxes": {k: v + boxes(d, street).get(k, []) for k, v in boxes(d, tags).items()}, "shells": shells(d, tags, {"?"}), "signs": mall_signs(d)}


def main():
    d = json.load(open(RAW))
    standing = {k: d["places"][k] for k in ("tombstone", "trash_bag", "bin_240", "bin_walk", "pylon_hv")}
    graves = unary_union([Polygon([(x - 7, y - 7), (x + 7, y - 7), (x + 7, y + 7), (x - 7, y + 7)]) for x, y, *_ in standing["tombstone"]]).buffer(4).buffer(-6)
    lawn = [campus.ring(p) for p in getattr(graves, "geoms", [graves])]
    ok = all([write("yard", {"covers": [{"kind": "lawn", "shapes": lawn}], "note": "Gravestones, bins and power pylons from White City, by tools/export/built.py", "standing": standing}), write("parks", parks(d)), write("mall", mall(d)), write("campus", campus.campus(d, hang, sign)), write("irus", campus.irus(d, boxes, hang)), write("houses", houses.houses(d)), write("boards", boards.boards(d, sign))])
    sys.exit(0 if ok else 1)


main()
