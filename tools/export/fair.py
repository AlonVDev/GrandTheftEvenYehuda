"""The paint of a car without bumps: the directions of its points follow one even curve over each panel, so that the sky runs smoothly over it. Real creases stay."""
import json
import os
import sys

import numpy as np
from scipy.spatial import cKDTree

from lift import places

# How far a point looks round itself (metres), and how much two directions may differ to be one surface (degrees), turn by turn.
REACH, TURNS = 0.09, (24, 16, 12)
NEAR = 90
# The slats in the bonnet of this one are bodywork too: it only looks a little way.
CLOSE = {"milano": 0.015}
# Materials that are bodywork: bare paint, the racing cars, and the ambulance.
PAINTS = ("paint", "skin", "txT_Bodywork")


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def spots(x, n, tri, step=0.012):
    """Points evenly over the faces, with their directions between those of the corners, and the corners and shares they come from."""
    a, b, c = (x[tri[:, k]] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    many = np.clip(np.ceil(area / step**2), 1, 400).astype(int)
    face = np.repeat(np.arange(len(tri)), many)
    # A fixed spread, so that a second run gives the same file.
    k = np.arange(len(face)) - np.repeat(np.cumsum(many) - many, many)
    u, v = (k + 0.5) / many[face], (k * 0.6180339887 + 0.5) % 1
    s = np.sqrt(u)
    return face, np.c_[1 - s, s * (1 - v), s * v], area[face] / many[face]


def even(x, n, tri, reach=REACH):
    face, share, area = spots(x, n, tri)
    at = np.einsum("pk,pkd->pd", share, x[tri[face]])
    tree = cKDTree(at)
    used = np.unique(tri)
    far, who = tree.query(x[used], NEAR, distance_upper_bound=reach)
    here = np.isfinite(far)
    who = np.where(here, who, 0)
    for limit in TURNS:
        way = unit(np.einsum("pk,pkd->pd", share, n[tri[face]]))
        mine = n[used]
        d = at[who] - x[used][:, None]
        angle = np.degrees(np.arccos(np.clip(np.einsum("vkd,vd->vk", way[who], mine), -1, 1)))
        w = here * area[who] * np.exp(-((far / (reach * 0.5)) ** 2).clip(0, 50)) * np.exp(-((angle / limit) ** 2))
        # Not through to another sheet that happens to lie behind this one.
        w *= np.abs(np.einsum("vkd,vd->vk", d, mine)) < 0.015 + 0.35 * np.where(here, far, 0)
        side = unit(np.cross(mine, np.where(np.abs(mine[:, :1]) < 0.7, [[1.0, 0, 0]], [[0, 1.0, 0]])))
        up = np.cross(mine, side)
        # A straight line through the directions around, read at the point itself: the edge of a panel does not go flat.
        A = np.stack([np.ones_like(far), np.einsum("vkd,vd->vk", d, side) / reach, np.einsum("vkd,vd->vk", d, up) / reach], 2)
        total = w.sum(1)
        M = np.einsum("vki,vk,vkj->vij", A, w, A) + np.einsum("v,ij->vij", total * 0.02 + 1e-12, np.diag([0, 1, 1]))+ np.eye(3) * 1e-12
        new = np.linalg.solve(M, np.einsum("vki,vk,vkd->vid", A, w, way[who]))[:, 0]
        good = (total > 0) & (np.einsum("vd,vd->v", unit(new), mine) > 0.8)
        n = n.copy()
        n[used[good]] = unit(new[good])
    return n


def fair(path):
    """Change a model file in place. Returns by how many degrees the directions turned, at the middle and at the ninetieth of a hundred."""
    b, j, rows = places(path)
    done, turned = set(), []
    for node in j["nodes"]:
        name = node.get("name", "").removeprefix("far_")
        if "mesh" not in node or name.startswith("wheel_"):
            continue
        for p in j["meshes"][node["mesh"]]["primitives"]:
            if not name.startswith("body_paint") and not j["materials"][p.get("material", 0)].get("name", "").startswith(PAINTS):
                continue
            i = p["attributes"]["NORMAL"]
            if i in done:
                continue
            done.add(i)
            nor, t = rows(i)
            x, tri = rows(p["attributes"]["POSITION"])[0].astype(float) * node.get("scale", [1, 1, 1]), rows(p["indices"])[0].reshape(-1, 3).astype(int)
            old = unit(nor[:, :3].astype(float))
            new = even(x, old, tri, CLOSE.get(os.path.basename(path).split(".")[0].removesuffix("_s"), REACH))
            turned.append(np.degrees(np.arccos(np.clip((old * new).sum(1), -1, 1))))
            full = {"i1": 127, "i2": 32767}.get(t.str[1:])
            nor[:, :3] = np.round(new * full) if full else new
    if not turned:
        raise SystemExit(f"FAIL fair {path}: no paint")
    open(path, "wb").write(b)
    return np.percentile(np.concatenate(turned), [50, 90]).round(1)


def fair_fleet(path):
    """The same for the light models of all cars in one file (fleet.mjs writes it)."""
    index, b, turned = json.load(open(path.replace(".bin", ".json"))), bytearray(open(path, "rb").read()), []
    for kind, e in index.items():
        n = e["points"]
        pos = np.ndarray((n, 4), "<i2", b, e["pos"])[:, :3] * 1.0
        nor, col = np.ndarray((n, 4), "i1", b, e["nrm"]), np.ndarray((n, 4), "u1", b, e["col"])
        tri = np.ndarray((e["faces"], 3), "<u2", b, e["idx"]).astype(int)
        # Only bare paint, which takes the colour of the car.
        tri = tri[(col[:, 3][tri] > 230).all(1)]
        if not len(tri):
            continue
        old = unit(nor[:, :3].astype(float))
        new = even(pos / 32767 * 8, old, tri, CLOSE.get(kind, REACH))
        nor[:, :3] = np.round(new * 127)
        turned.append(np.degrees(np.arccos(np.clip((old * new).sum(1), -1, 1)))[np.unique(tri)])
    open(path, "wb").write(b)
    return np.percentile(np.concatenate(turned), [50, 90]).round(1)


if __name__ == "__main__":
    for path in sys.argv[1:]:
        print("PASS", path, "turned by", *(fair_fleet if path.endswith(".bin") else fair)(path), "degrees (middle, 90 of 100)")
