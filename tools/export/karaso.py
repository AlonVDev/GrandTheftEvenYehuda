"""The Karaso centre and the row of shops beside it as two GLB files, for desktops and for phones:
python3 tools/export/karaso.py [raw folder]
Positions are metres from the centre's origin. Small loose parts (cups, screws, books) are left out."""
import json
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon

from glb import Glb, weld_soup

RAW = sys.argv[1] if len(sys.argv) > 1 else "out/export"
PANEL, BOARD = 2.5, 0.12  # metres
LIMIT = {"karaso": 3.6, "karaso_s": 1.2}
# White City material -> ours. "slab" is painted like "paint" but throws its shadow on phones too. Signs are left out: the game draws shop names itself.
MATERIAL = {"k_wh": "slab", "k_lid": "paint", "k_mt": "metal", "k_bk": "metal", "m_det": "paint", "k_marb": "paint", "k_plk": "paint", "k_wd": "wood", "k_slat": "slat",
            "k_ceil": "slat", "k_sg": "glass", "k_shop": "shop", "k_rm": "rooms", "k_bal": "glass", "k_rail": "glass", "k_det": "paint", "s_shut": "shutter"}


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


def joined(parts):
    """Several geometries as one; what only some of them have is left out."""
    keys = [k for k in "pncu" if all(q.get(k) for q in parts)]
    out, base = {k: [] for k in (*keys, "i")}, 0
    for q in parts:
        for k in keys:
            out[k] += q[k]
        out["i"] += [v + base for v in q["i"]]
        base += len(q["p"]) // 3
    return out


def prepare(part, g, small, near, large=1e9, tops=False):
    """One part ready to write: loose bits below `small` metres (or from `large` on) and everything outside the building dropped.
    tops: only the faces that look up."""
    g = weld_soup(g)
    tri, lo, hi = parts_of(g)
    size = np.linalg.norm(hi - lo, axis=1)
    d = hi - lo
    # stairs are many small blocks: their steps always stay
    thin, wide = np.minimum(d[:, 0], d[:, 2]), np.maximum(d[:, 0], d[:, 2])
    step = (thin > 0.25) & (thin < 0.45) & (wide > 1.4) & (wide < 3.2) & (d[:, 1] > 0.1) & (d[:, 1] < 4)
    keep = (((size > small) | step) & (size <= large) & np.array([near(m) for m in (lo + hi) / 2]))[tri]
    if tops:
        keep &= np.asarray(g["n"]).reshape(-1, 3)[np.asarray(g["i"]).reshape(-1, 3)[:, 0], 1] > 0.5
    q = pick(g, keep)
    if MATERIAL[part] in ("paint", "slab", "metal", "wood"):
        q.pop("u", None)
    return q


def railings(g, near):
    """The thin upright bars of the railings as flat strips that carry a picture of bars, for phones. u counts bars."""
    g = weld_soup(g)
    tri, lo, hi = parts_of(g)
    d, first = hi - lo, np.zeros(len(lo), int)
    first[tri] = np.asarray(g["i"])[::3]
    dark = np.asarray(g["c"]).reshape(len(g["p"]) // 3, -1)[first].max(1) < 0.12
    bars = [k for k in np.flatnonzero(dark & (d[:, 1] > 0.74) & (d[:, 1] < 1.16) & (np.hypot(d[:, 0], d[:, 2]) < 0.06)) if near((lo[k] + hi[k]) / 2)]
    at = np.array([[(lo[k][0] + hi[k][0]) / 2, lo[k][1], (lo[k][2] + hi[k][2]) / 2, hi[k][1]] for k in bars])
    close, out, links = cKDTree(at[:, :3]), {"p": [], "n": [], "c": [], "u": [], "i": []}, [set() for _ in at]
    for a, b in close.query_pairs(0.2):
        # only direct neighbours: nothing stands between the two
        mid, gap = (at[a][:3] + at[b][:3]) / 2, np.linalg.norm(at[b][:3] - at[a][:3])
        if gap > 0.04 and not close.query_ball_point(mid, gap * 0.4):
            links[a].add(b)
            links[b].add(a)
    way = lambda a, b: (at[b][:3] - at[a][:3]) / np.linalg.norm(at[b][:3] - at[a][:3])
    for start in sorted(range(len(at)), key=lambda k: len(links[k])):
        while links[start]:
            # follow the row as long as it stays straight, then close the strip
            a = b = start
            first, count = None, 0
            while True:
                c = next((c for c in links[b] if first is None or np.dot(way(b, c), first) > 0.997), None)
                if c is None:
                    break
                first = way(b, c) if first is None else first
                links[b].discard(c)
                links[c].discard(b)
                b, count = c, count + 1
            p, q, base = at[a], at[b], len(out["p"]) // 3
            n = np.array([first[2], 0, -first[0]])
            for v, y, u, w in ((p, p[1], 0, 0), (q, q[1], count, 0), (q, q[3], count, 1), (p, p[3], 0, 1)):
                out["p"] += [v[0], y, v[2]]
                out["n"] += n.tolist()
                out["c"] += [0.02, 0.02, 0.022]
                out["u"] += [u, w]
            out["i"] += [base, base + 1, base + 2, base, base + 2, base + 3]
    return out


def pillars(g, near):
    """The dark cores of the wood-clad pillars, coloured like the boards that phones do without. v counts pairs of boards."""
    g = weld_soup(g)
    tri, lo, hi = parts_of(g)
    d, first = hi - lo, np.zeros(len(lo), int)
    first[tri] = np.asarray(g["i"])[::3]
    c = np.asarray(g["c"]).reshape(len(g["p"]) // 3, -1)[first]
    core = (d[:, 1] > 2.9) & (np.abs(c - [0.012, 0.008, 0.004]).max(1) < 0.003)
    # out to where the boards' faces are
    owner = np.zeros(len(g["p"]) // 3, int)
    owner[np.asarray(g["i"]).reshape(-1, 3)] = tri[:, None]
    P = np.asarray(g["p"], float).reshape(-1, 3)
    P += np.sign(P - ((lo + hi) / 2)[owner]) * [0.06, 0, 0.06]
    q = pick({**g, "p": P.reshape(-1).tolist()}, (core & np.array([near(m) for m in (lo + hi) / 2]))[tri])
    P = np.asarray(q["p"]).reshape(-1, 3)
    q["u"] = [v for p in P for v in (0.5, p[1] / (2 * BOARD))]
    q["c"] = [0.56, 0.25, 0.12] * len(P)
    return q


def ramps(facts, ox, oh, oy):
    """Slopes that are walked on but not drawn, where White City's stairs stop short of the pavement."""
    out = {"p": [], "n": [], "c": [], "i": []}
    for r in facts["ramps"]:
        base = len(out["p"]) // 3
        for (x, y), h in ((r["from"][0], r["low"]), (r["from"][1], r["low"]), (r["to"][1], r["high"]), (r["to"][0], r["high"])):
            out["p"] += [x - ox, h - oh, -(y - oy)]
            out["n"] += [0, 1, 0]
            out["c"] += [1, 1, 1]
        out["i"] += [base, base + 1, base + 2, base, base + 2, base + 3]
    return out


def main():
    raw, row = (json.load(open(f"{RAW}/{n}_raw.json")) for n in ("karaso", "strip"))
    ox, oh, oy = raw["origin"]
    facts = json.load(open("data/facts/karaso.json"))
    # the courtyard is a bite out of the outline, closed here so the railing along the street comes too
    ring = Polygon(raw["ring"]).buffer(3.2).union(Polygon(facts["pit"]).buffer(3.2))
    # the row of shops, moved to the centre's origin so both share their meshes
    dx, dh, dy = row["origin"][0] - ox, row["origin"][1] - oh, -(row["origin"][2] - oy)
    for g in row["parts"].values():
        g["p"] = [v + (dx, dh, dy)[k % 3] for k, v in enumerate(g["p"])]
    ok = True
    for name, small in (("karaso", 0.3), ("karaso_s", 3.2)):
        out, count = {}, 0
        todo = [(p, g, 1.5 if p == "k_lid" and small > 1 else small, lambda m: ring.contains(Point(m[0] + ox, -m[2] + oy))) for p, g in raw["parts"].items()]
        todo += [(p, g, 0.0 if small < 1 else 0.7, lambda m: True) for p, g in row["parts"].items()]
        for part, g, least, near in todo:
            if part not in MATERIAL or not g["p"]:
                continue
            # the flat roof itself, and the solar panels on it, of which phones get the top only
            split = [("slab", PANEL, 1e9, False), ("paint", least, PANEL, small > 1)] if part == "k_lid" else [(MATERIAL[part], least, 1e9, False)]
            for look, lo, hi, tops in split:
                q = prepare(part, g, lo, near, hi, tops)
                if q["i"]:
                    count += len(q["i"]) // 3
                    out.setdefault(look, []).append(q)
        if small > 1:
            within = todo[0][3]
            out["bars"], out["boards"] = [railings(raw["parts"]["m_det"], within)], [pillars(raw["parts"]["m_det"], within)]
        glb = Glb()
        for mat, list_ in out.items():
            glb.mesh(f"{mat}~0", [(joined(list_), mat)])
        glb.mesh("ramp~0", [(ramps(facts, ox, oh, oy), "paint")])
        mb = glb.write(f"public/landmarks/{name}.glb") / 1e6
        good = mb <= LIMIT[name]
        ok &= good
        print(f"{'PASS' if good else 'FAIL'} landmarks/{name}.glb {mb:.2f} MB, {count} triangles")
    sys.exit(0 if ok else 1)


main()
