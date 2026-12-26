"""The Karaso centre as two GLB files, for desktops and for phones: python3 tools/export/karaso.py [raw folder]
Positions are metres from the building's origin. Small loose parts (cups, screws, books) are left out."""
import json
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import Point, Polygon

from glb import Glb, weld_soup

RAW = sys.argv[1] if len(sys.argv) > 1 else "out/export"
LIMIT = {"karaso": 3.6, "karaso_s": 1.2}
# White City material -> ours. Signs are left out: the game draws shop names itself.
MATERIAL = {"k_wh": "paint", "k_lid": "paint", "k_mt": "metal", "k_bk": "metal", "m_det": "paint", "k_marb": "paint", "k_plk": "paint", "k_wd": "wood", "k_slat": "slat",
            "k_ceil": "slat", "k_sg": "glass", "k_shop": "shop", "k_rm": "rooms", "k_bal": "glass", "k_rail": "glass"}


def parts_of(g):
    """Which connected piece every triangle belongs to, and the size of each piece."""
    P = np.round(np.asarray(g["p"], float).reshape(-1, 3), 3)
    _, same = np.unique(P, axis=0, return_inverse=True)
    same = same.reshape(-1)
    T = same[np.asarray(g["i"])].reshape(-1, 3)
    n = same.max() + 1
    e = np.concatenate([T[:, :2], T[:, 1:]])
    _, label = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    lab = label[same]
    k = lab.max() + 1
    lo, hi = np.full((k, 3), 1e9), np.full((k, 3), -1e9)
    np.minimum.at(lo, lab, P)
    np.maximum.at(hi, lab, P)
    return lab[np.asarray(g["i"])].reshape(-1, 3)[:, 0], lo, hi


def pick(g, keep):
    """The geometry with only the chosen triangles, unused points dropped."""
    T = np.asarray(g["i"]).reshape(-1, 3)[keep]
    used, new = np.unique(T, return_inverse=True)
    n = len(g["p"]) // 3
    out = {"i": new.reshape(-1).tolist()}
    for k in "pncu":
        if g.get(k):
            out[k] = np.asarray(g[k]).reshape(n, -1)[used].reshape(-1).tolist()
    return out


def main():
    raw = json.load(open(f"{RAW}/karaso_raw.json"))
    ox, _, oy = raw["origin"]
    ring = Polygon(raw["ring"]).buffer(3.2)
    ok = True
    for name, small in (("karaso", 0.3), ("karaso_s", 2.0)):
        out, count = {}, 0
        for part, g in raw["parts"].items():
            if part not in MATERIAL:
                continue
            g = weld_soup(g)
            tri, lo, hi = parts_of(g)
            size = np.linalg.norm(hi - lo, axis=1)
            mid = (lo + hi) / 2
            near = np.array([ring.contains(Point(m[0] + ox, -m[2] + oy)) for m in mid])
            keep = (size > small) & near
            if part == "k_lid" and name == "karaso_s":
                keep &= size > 1.5
            q = pick(g, keep[tri])
            if not q["i"]:
                continue
            if q.get("u"):
                q["u"] = [1 - v if k % 2 else v for k, v in enumerate(q["u"])]
            if MATERIAL[part] in ("paint", "metal", "wood"):
                q.pop("u", None)
            count += len(q["i"]) // 3
            out.setdefault(MATERIAL[part], []).append(q)
        glb = Glb()
        for mat, list_ in out.items():
            for k, q in enumerate(list_):
                glb.mesh(f"{mat}~{k}", [(q, mat)])
        mb = glb.write(f"public/landmarks/{name}.glb") / 1e6
        good = mb <= LIMIT[name]
        ok &= good
        print(f"{'PASS' if good else 'FAIL'} landmarks/{name}.glb {mb:.2f} MB, {count} triangles")
    sys.exit(0 if ok else 1)


main()
