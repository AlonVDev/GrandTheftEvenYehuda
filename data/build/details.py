"""White City's garden plants, parts on house walls, power poles and road cracks (data/in/wc/details.json), fitted to our streets and houses."""
import base64
import json
import math
import os
import struct

import numpy as np
from common import ROOT, poly, read
from scipy.spatial import cKDTree
from shapely import contains_xy, distance, get_coordinates, line_interpolate_point, line_locate_point, points
from shapely.geometry import LineString
from shapely.strtree import STRtree

NEAR = 1.7  # metres from a wall within which a plant belongs to the house
SMALL = 49  # plants from this row on are modelled ones, not bushes
ASIDE, LEAST = 0.5, 0.6  # a plant whose leaves reach through a garden wall moves this many metres at most, then it is cut down to this share at least
WALL = 0.16  # half a garden wall with its coping
CABLE_REACH, CABLES = 26, 2
SPAN = 62  # metres: a line is not drawn longer than this when a pole between is gone


def table(t, x0=None, y0=None, unit=None):
    """Rows of a packed table as floats; x, y and turn in metres and radians."""
    a = np.frombuffer(base64.b64decode(t["data"]), np.uint16).reshape(-1, len(t["columns"])).astype(float)
    if x0 is not None:
        a[:, 0], a[:, 1], a[:, 2] = a[:, 0] * unit + x0, a[:, 1] * unit + y0, a[:, 2] / 65535 * 2 * math.pi
    return a


def load(inside, town):
    """Everything inside the map; plants and wall parts only inside the border."""
    d = read("data/in/wc/details.json")
    P, C = (table(d[k], d["x0"], d["y0"], d["unit"]) for k in ("plants", "cracks"))
    W = table(d["walls"])
    parts = {}
    for b, e, t, up, h, k in W:
        parts.setdefault(int(b), []).append([int(e), round(t / 100, 2), round((up - 500) / 100, 2), d["walls"]["kinds"][int(k)]])
    keep = [i for i, p in enumerate(d["poles"]) if inside(p[0], p[1])]
    new = {i: k for k, i in enumerate(keep)}
    return {
        "plants": P[contains_xy(town, P[:, 0], P[:, 1])].round(3).tolist(),
        "cracks": [c for c in C.round(3).tolist() if inside(c[0], c[1])],
        "parts": parts, "poles": [d["poles"][i] for i in keep], "spans": [[new[a], new[b]] for a, b in d["spans"] if a in new and b in new],
    }


def fit_plants(plants, before, moved, taken):
    """Plants at the foot of a house go where the house went; those that then stand on a road, a path or in a house are left out.

    before: White City's outlines, moved: how far each went, taken: the shape nothing may grow on (Cells)."""
    A = np.array(plants)
    tree, at = STRtree(before), points(A[:, :2])
    near = tree.query_nearest(at, max_distance=NEAR, all_matches=False)
    M = np.array(moved)
    A[near[0], :2] += M[near[1]]
    return with_room(A, taken)


def with_room(plants, taken):
    """The plants whose stems and most of whose leaves are clear of a shape, and how many are not."""
    A = np.array(plants)
    # low beds and pots may stand close
    R = np.where(A[:, 5] >= SMALL, 0.25, 0.5) * A[:, 3] / 100
    out = np.ones(len(A), bool)
    out[taken.tree.query(points(A[:, :2]), predicate="dwithin", distance=R)[0]] = False
    return A[out].round(3).tolist(), int((~out).sum())


def leaf_reach():
    """Per row of plants.json: metres from the stem to the farthest leaf of the model at size one."""
    with open(os.path.join(ROOT, "public/props/extra.glb"), "rb") as f:
        raw = f.read()
    g, reach = json.loads(raw[20:20 + struct.unpack("<I", raw[12:16])[0]]), {}
    for n in g["nodes"]:
        kind, name = n["name"].split("~")[0].partition("_")[::2] if "mesh" in n else ("", "")
        if kind not in ("coat", "plant"):
            continue
        for p in g["meshes"][n["mesh"]]["primitives"]:
            a = g["accessors"][p["attributes"]["POSITION"]]
            unit = {5120: 127, 5122: 32767}[a["componentType"]] if a.get("normalized") else 1
            s, t = n.get("scale", (1, 1, 1)), n.get("translation", (0, 0, 0))
            reach[name] = max([reach.get(name, 0)] + [abs(a[k][i] / unit * s[i] + t[i]) for k in ("min", "max") for i in (0, 2)])
    return np.array([reach[r["kind"]] for r in read("data/facts/plants.json")])


def behind_walls(plants, fences, houses):
    """Plants whose leaves would show on the other side of a garden wall move away from it, and are cut smaller when that is not enough.

    Returns the plants, how many moved or were cut, and how many had no room at all."""
    A, reach = np.array(plants), leaf_reach()
    lines = np.array([LineString([p[:2] for p in f["pts"]]) for f in fences if len(f["pts"]) > 1])
    tree, inside = STRtree(lines), STRtree(houses)
    R, start = reach[A[:, 5].astype(int)] * A[:, 3] / 100 + WALL, A[:, :2].copy()

    def nearest(k):
        at = points(A[k, :2])
        i, j = tree.query_nearest(at, all_matches=False)
        assert len(i) == len(k)
        foot = get_coordinates(line_interpolate_point(lines[j], line_locate_point(lines[j], at)))
        return distance(at, lines[j]), foot

    k = np.arange(len(A))
    for _ in range(4):
        d, foot = nearest(k)
        k, d, foot = k[d < R[k]], d[d < R[k]], foot[d < R[k]]
        way = (A[k, :2] - foot) / np.maximum(d, 0.01)[:, None]
        to = A[k, :2] + way * np.minimum(R[k] - d, 0.25)[:, None]
        off = to - start[k]
        far = np.maximum(np.hypot(*off.T) / ASIDE, 1)[:, None]
        to = start[k] + off / far
        free = np.ones(len(k), bool)
        free[inside.query(points(to), predicate="dwithin", distance=0.3)[0]] = False
        A[k[free], :2] = to[free]
    d, _ = nearest(np.arange(len(A)))
    share = np.minimum(1, (d - WALL) / (R - WALL))
    A[:, 3], A[:, 4] = A[:, 3] * share, A[:, 4] * np.sqrt(np.maximum(share, 0))
    keep, changed = share >= LEAST, (share < 1) | (A[:, :2] != start).any(1)
    return A[keep].round(3).tolist(), int((changed & keep).sum()), int((~keep).sum())


def fit_poles(spans, standing):
    """A pole that found no room beside a moved house is gone, and its line joins its neighbours.

    standing: the poles that are left, each with its old number at the end."""
    at, new, gone = [p[:-1] for p in standing], {p[-1]: k for k, p in enumerate(standing)}, {}
    for a, b in spans:
        for i, other in ((a, b), (b, a)):
            if i not in new:
                gone.setdefault(i, []).append(other)
    pairs = {tuple(sorted((new[a], new[b]))) for a, b in spans if a in new and b in new}
    pairs |= {tuple(sorted((new[n[0]], new[n[1]]))) for n in gone.values() if len(n) == 2 and n[0] in new and n[1] in new and math.dist(at[new[n[0]]][:2], at[new[n[1]]][:2]) < SPAN}
    return at, sorted(pairs)


def cables(poles, spans, buildings, asphalt, T):
    """Overhead lines as [x, y, z, x, y, z, sag, thick]: between the poles, to the nearest houses, and the stay at the end of a line."""
    out, foot = [], [T.at(p[0], p[1]) for p in poles]
    end = [0] * len(poles)

    def line(a, b, sag, thick=0):
        out.append([round(v, 2) for v in (*a, *b)] + [round(sag, 2), thick])

    def on_arm(i, side, up):
        x, y, h = poles[i][:3]
        return x + math.cos(h) * side, y + math.sin(h) * side, foot[i] + up

    solid = [poly([b["ring"]]) for b in buildings]
    every, tops = STRtree(solid), [b["top"] + (1.2 if b.get("roof") else 0.5) for b in buildings]

    def blocked(a, b, sag, but=None):
        """Does a cable pass through a house or its roof?"""
        way = LineString([a[:2], b[:2]])
        for k in every.query(way):
            cut = way.intersection(solid[k])
            if k == but or cut.length < 0.3:
                continue
            for q in (way.project(points(c)) / way.length for g in getattr(cut, "geoms", [cut]) if g.length for c in (*g.coords, g.interpolate(0.5, normalized=True).coords[0])):
                if a[2] + (b[2] - a[2]) * q - sag * 4 * q * (1 - q) < tops[k]:
                    return True
        return False

    spans = [(a, b) for a, b in spans if not blocked(on_arm(a, 0, 7.39 if poles[a][4] else 8.45), on_arm(b, 0, 7.39 if poles[b][4] else 8.45), math.dist(poles[a][:2], poles[b][:2]) * 0.016)]
    for a, b in spans:
        end[a] += 1
        end[b] += 1
        L, twisted = math.dist(poles[a][:2], poles[b][:2]), (poles[a][4], poles[b][4])
        if all(twisted):
            line(on_arm(a, 0, 7.39), on_arm(b, 0, 7.39), L * 0.016, 1)
        elif any(twisted):
            line(on_arm(a, 0, 7.39 if twisted[0] else 8.0), on_arm(b, 0, 7.39 if twisted[1] else 8.0), L * 0.014, 1)
        else:
            # both arms may be counted from opposite ends
            same = 1 if math.cos(poles[a][2] - poles[b][2]) >= 0 else -1
            for s in (-0.76, -0.34, 0.34, 0.76):
                line(on_arm(a, s, 8.45), on_arm(b, s * same, 8.45), L * 0.012)
    homes = [b for b in buildings if b["kind"] != "shed" and not b.get("annex")]
    shapes, number = [poly([b["ring"]]) for b in homes], {b["id"]: k for k, b in enumerate(buildings)}
    tree, done = STRtree(shapes), set()
    for i, p in enumerate(poles):
        at = points(p[0], p[1])
        close = sorted((shapes[k].distance(at), int(k)) for k in tree.query(at.buffer(CABLE_REACH)) if int(k) not in done)
        n = 0
        for d, k in close:
            if n == CABLES or d > CABLE_REACH:
                break
            b, e = homes[k], shapes[k].exterior.interpolate(shapes[k].exterior.project(at))
            h = min(b["top"] - 0.35, b["base"] + 5.6)
            way = LineString([(p[0], p[1]), (e.x, e.y)])
            # never through another house
            if d < 3 or h < b["base"] + 2.2 or any(int(j) != k and shapes[j].intersects(way) for j in tree.query(way)):
                continue
            top = (p[0], p[1], foot[i] + (7.3 if p[4] else 7.75))
            if blocked(top, (e.x, e.y, h), d * 0.02, number[b["id"]]):
                continue
            line(top, (e.x, e.y, h), d * 0.02)
            done.add(k)
            n += 1
    for a, b in spans:
        for i, j in ((a, b), (b, a)):
            if end[i] != 1:
                continue
            L = math.dist(poles[i][:2], poles[j][:2]) or 1
            x, y = (poles[i][k] + (poles[i][k] - poles[j][k]) / L * 2.6 for k in (0, 1))
            if not asphalt.has(x, y) and not len(tree.query(points(x, y), predicate="dwithin", distance=0.3)):
                line((poles[i][0], poles[i][1], foot[i] + 7.2), (x, y, T.at(x, y)), 0)
    return out


def stand_apart(cracks, asphalt, crossings):
    """Cracks lie whole on the asphalt and never under a crossing."""
    near = cKDTree(crossings) if crossings else None
    out = []
    for c in cracks:
        x, y, a, w, l = c[0], c[1], c[2], c[3] / 100, c[4] / 100
        dx, dy = math.cos(a), math.sin(a)
        if near and near.query((x, y))[0] < 3 + l / 2:
            continue
        spots = [(0, l * 0.46), (0, -l * 0.46), (w * 0.3, 0), (-w * 0.3, 0)]
        if all(asphalt.has(x + dx * u - dy * v, y + dy * u + dx * v) for v, u in spots):
            out.append(c)
    return out
