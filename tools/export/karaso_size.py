"""The Karaso centre at its real size: python3 tools/export/karaso_size.py
White City built it a third too big. This takes the full-size files that karaso.py and furniture.py leave in out/export/full
and writes public/landmarks/. `fit` in data/facts/karaso.json says how: x = a * x + b and y = c * y + d, heights as they are.
The row of shops next door shares the file and stays as it is. Tables keep their size and their chairs; one with no room left goes."""
import json
import struct

import numpy as np
from scipy.spatial import cKDTree

from glb import Glb

FULL, OUT = "out/export/full", "public/landmarks"
STRIP_FROM = 874.5  # metres east: loose things from here on belong to the shops next door
TABLE = ("kar_table", "kar_bart")
SEAT = ("kar_chair", "kar_chairL", "kar_rattan", "kar_rattanL", "kar_grey", "kar_greyL", "kar_stool", "kar_menu")
APART = 1.9  # metres between two tables
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def arrays(file):
    """Every mesh of one of our GLB files as (name, material, its arrays)."""
    raw = open(file, "rb").read()
    n = struct.unpack("<I", raw[12:16])[0]
    doc, data = json.loads(raw[20:20 + n]), raw[28 + n:]

    def get(k):
        a = doc["accessors"][k]
        v, kind = doc["bufferViews"][a["bufferView"]], KIND[a["componentType"]]
        q = np.frombuffer(data[v["byteOffset"]:v["byteOffset"] + v["byteLength"]], kind).reshape(a["count"], -1)[:, :WIDTH[a["type"]]]
        return q / np.iinfo(kind).max if a.get("normalized") else q

    for mesh, node in zip(doc["meshes"], doc["nodes"]):
        for p in mesh["primitives"]:
            g = {k: get(p["attributes"][name]) for k, name in (("p", "POSITION"), ("n", "NORMAL"), ("c", "COLOR_0"), ("u", "TEXCOORD_0")) if name in p["attributes"]}
            g["p"] = g["p"] * node["scale"][0] + node["translation"]
            yield mesh["name"], doc["materials"][p["material"]]["name"], {**g, "i": get(p["indices"])[:, 0]}


def model(name, facts, strip):
    (a, b), (c, d), (ox, oy, oh) = facts["fit"]["x"], facts["fit"]["y"], facts["origin"]
    glb = Glb()
    for mesh, look, g in arrays(f"{FULL}/{name}.glb"):
        own = strip.query(g["p"])[0] > 0.004
        P, N = g["p"], g["n"]
        P[own, 0] = a * (P[own, 0] + ox) + b - ox
        P[own, 2] = oy - (c * (oy - P[own, 2]) + d)
        N[own] /= [a, 1, c]
        glb.mesh(mesh, [({k: v.reshape(-1).tolist() for k, v in g.items()}, look)])
    glb.mesh("ramp~0", [(ramps(facts, ox, oh, oy), "paint")])
    return glb.write(f"{OUT}/{name}.glb") / 1e6


def ramps(facts, ox, oh, oy):
    """Slopes that are walked on but not drawn, where the courtyard's stairs stop short of the pavement."""
    out = {"p": [], "n": [], "c": [], "i": []}
    for r in facts["ramps"]:
        base = len(out["p"]) // 3
        for (x, y), h in ((r["from"][0], r["low"]), (r["from"][1], r["low"]), (r["to"][1], r["high"]), (r["to"][0], r["high"])):
            out["p"] += [x - ox, h - oh, -(y - oy)]
            out["n"] += [0, 1, 0]
            out["c"] += [1, 1, 1]
        out["i"] += [base, base + 1, base + 2, base, base + 2, base + 3]
    return out


def loose(name, fit):
    """The furniture and the flags. Returns how many tables had no room."""
    (a, b), (c, d) = fit["x"], fit["y"]
    f = json.load(open(f"{FULL}/{name}.json"))
    to = lambda q: (a * q[0] + b, c * q[1] + d)
    old = [q for n in TABLE for q in f["pieces"][n]["at"]]
    keep = []
    for q in old:
        if all(abs(q[2] - r[2]) > 1 or np.hypot(*np.subtract(to(q), to(r))) >= APART for r in keep):
            keep.append(q)
    gone = len(old) - len(keep)
    for n, piece in f["pieces"].items():
        at = []
        for q in piece["at"]:
            if q[0] < STRIP_FROM:
                x, y = to(q)
                if n in TABLE and q not in keep:
                    continue
                if n in SEAT:
                    t = min((t for t in old if abs(t[2] - q[2]) < 1), key=lambda t: np.hypot(t[0] - q[0], t[1] - q[1]))
                    if t not in keep:
                        continue
                    x, y = to(t)[0] + q[0] - t[0], to(t)[1] + q[1] - t[1]
                q = [round(x, 2), round(y, 2), *q[2:]]
            at.append(q)
        piece["at"] = at
    f["flags"] = [[*(round(v, 3) for v in to(q)), *q[2:]] for q in f["flags"]]
    json.dump(f, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
    return gone


def main():
    facts = json.load(open("data/facts/karaso.json"))
    row = json.load(open("out/export/strip_raw.json"))
    ox, oy, oh = facts["origin"]
    move = np.array([row["origin"][0] - ox, row["origin"][1] - oh, oy - row["origin"][2]])
    strip = cKDTree(np.concatenate([np.asarray(g["p"], float).reshape(-1, 3) for g in row["parts"].values() if g["p"]]) + move)
    for end in ("", "_s"):
        mb = model(f"karaso{end}", facts, strip)
        gone = loose(f"furniture{end}", facts["fit"])
        print(f"PASS karaso{end}.glb {mb:.2f} MB, {gone} tables without room")


main()
