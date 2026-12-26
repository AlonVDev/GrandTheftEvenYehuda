"""Loose furniture of the Karaso centre (chairs, parasols, plants, lights): python3 tools/export/furniture.py [raw folder]
public/landmarks/furniture.glb holds each piece once. furniture.json says where the copies stand: [x, y, height, nine numbers of the turn and size, r, g, b].
The files ending in _s are for phones: the simplest shapes, without the smallest pieces."""
import json
import re
import sys

import numpy as np

from glb import Glb, triangles, weld_soup

RAW = sys.argv[1] if len(sys.argv) > 1 else "out/export"
LIMIT_MB = {"": 0.6, "_s": 0.25}
# tiny pieces that cost more than they show on a phone
PHONE_SKIPS = re.compile(r"kar_(dot|wet|ice2?)$")
WORLD = (-1779.4, 5572.2)  # White City's world to ours
LOOK = {"k_bk": "metal", "k_fan": "metal", "k_leaf": "leaf", "k_shell": "shell", "k_weave": "weave", "k_bulb": "bulb", "k_dl": "led"}


def octahedron(g):
    """The simplest thing that still looks round: eight faces, as big as the given piece."""
    P = np.asarray(g["p"], float).reshape(-1, 3)
    mid, half = (P.min(0) + P.max(0)) / 2, (P.max(0) - P.min(0)) / 2
    N = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], float)
    faces = [0, 1, 2, 1, 3, 2, 3, 4, 2, 4, 0, 2, 1, 0, 5, 3, 1, 5, 4, 3, 5, 0, 4, 5]
    return {"p": (mid + N * half).reshape(-1).tolist(), "n": N.reshape(-1).tolist(), "i": faces}


def build(raw, phone):
    glb, places = Glb(), {}
    for name, s in raw["sets"].items():
        name = name.replace("set", "string_light").rstrip("_")
        if phone and PHONE_SKIPS.match(name):
            continue
        g = weld_soup(s["geos"][-1 if phone else 0])
        if phone and s["mat"] == "k_bulb":
            g = octahedron(g)
        if phone and name.startswith("kar_lf_"):
            # every other pair of triangles: half the leaves
            g = {**g, "i": [v for k in range(0, len(g["i"]), 12) for v in g["i"][k:k + 6]]}
        if g.get("u") and s["mat"] not in ("k_shell", "k_weave"):
            g.pop("u")
        glb.mesh(name, [(g, "m")])
        at = []
        for q in s["at"]:
            m, c = q[:16], q[16:19] or [1, 1, 1]
            place = [m[12] + WORLD[0], -(m[14] + WORLD[1]), m[13]]
            at.append([round(v, 2) for v in (*place, *m[0:3], *m[4:7], *m[8:11], *c)])
        places[name] = {"look": LOOK[s["mat"]], "at": at}
    # flag cloths: x, y, height of the pole side, direction
    return glb, {"pieces": places, "flags": [f[:4] for f in raw["flags"] if f[6] == "ey_flag"]}


def main():
    raw, ok = json.load(open(f"{RAW}/furniture_raw.json")), True
    for end, limit in LIMIT_MB.items():
        glb, places = build(raw, end == "_s")
        mb = glb.write(f"public/landmarks/furniture{end}.glb") / 1e6
        json.dump(places, open(f"public/landmarks/furniture{end}.json", "w"), separators=(",", ":"))
        ok &= mb <= limit
        print(f"{'PASS' if mb <= limit else 'FAIL'} furniture{end}.glb {mb:.2f} MB, {len(places['pieces'])} pieces, {sum(len(p['at']) for p in places['pieces'].values())} copies")
    sys.exit(0 if ok else 1)


main()
