"""Measures the detailed cars that others are shaped from: python3 tools/export/carbase.py
Writes data/config/carbase.json: where nose, tail, windscreen, roof and rear window lie on the middle line, and how high the car is along it."""
import json
import struct

import numpy as np

KINDS = "a2 c3 leon micra mini etron patrol pat0 gt jeep mkz tesla crown charger prius impala tt ccc coupe mustang dcab cyber sprinter t2 boxer".split()
TYPE = {5121: np.uint8, 5123: np.uint16, 5126: np.float32, 5120: np.int8, 5122: np.int16, 5125: np.uint32}
STEP = 0.05
AERIAL = 0.03


def load(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), b[28 + n :]


def numbers(j, data, i):
    a = j["accessors"][i]
    v, d, c = j["bufferViews"][a["bufferView"]], np.dtype(TYPE[a["componentType"]]), {"SCALAR": 1, "VEC3": 3}[a["type"]]
    out = np.ndarray((a["count"], c), d, data, v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", d.itemsize * c), d.itemsize)).astype(float)
    return out / np.iinfo(d).max if a.get("normalized") else out


def spread(t, gap=0.03):
    """Points all over the triangles."""
    n = np.clip(np.ceil(np.linalg.norm(t - np.roll(t, 1, 1), axis=2).max(1) / gap), 1, 40).astype(int)
    out = []
    for k in np.unique(n):
        q = t[n == k]
        for a in range(k + 1):
            for b in range(k + 1 - a):
                out.append(q[:, 0] * (a / k) + q[:, 1] * (b / k) + q[:, 2] * ((k - a - b) / k))
    return np.concatenate(out)


def measure(kind):
    j, data = load(f"public/cars/{kind}.glb")
    e = j.get("extras") or j["asset"]["extras"]
    body, glass = [], []
    for n in j["nodes"]:
        name = n.get("name", "")
        if "mesh" not in n or not name.startswith(("body_", "glass_win")) or name.startswith("body_caliper"):
            continue
        for p in j["meshes"][n["mesh"]]["primitives"]:
            x = numbers(j, data, p["attributes"]["POSITION"]) * n.get("scale", [1, 1, 1]) + n.get("translation", [0, 0, 0])
            (glass if name.startswith("glass_win") else body).append(x[numbers(j, data, p["indices"]).astype(int).reshape(-1, 3)])
    glass = np.concatenate(glass)
    pts = spread(np.concatenate([*body, glass]))
    # An aerial is thin and stands alone: only what is there on both sides of the middle counts as roof.
    mid = pts[(np.abs(pts[:, 0]) < 0.12) & (np.abs(pts[:, 0]) > AERIAL)]
    z0, z1 = np.percentile(pts[:, 2], [0.02, 99.98])
    zs = np.arange(z0, z1 + STEP, STEP)
    top = [float(mid[np.abs(mid[:, 2] - z) < 0.045, 1].max(initial=0)) for z in zs]
    # Panes on the middle line: the one in front and the one behind.
    # What sits lower than half the car is the cover of a lamp, no window.
    glass = glass[glass[:, :, 1].min(1) > max(top) * 0.5]
    n = np.cross(glass[:, 1] - glass[:, 0], glass[:, 2] - glass[:, 0])
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    c = glass.mean(1)
    slope = (np.abs(n[:, 0]) < 0.5) & (np.abs(n[:, 1]) < 0.965)
    g = spread(glass[slope])
    g = g[np.abs(g[:, 0]) < 0.25]
    eye = e["eye"][2]
    f, r = g[g[:, 2] > eye], g[g[:, 2] < eye - 0.9]
    side = spread(glass[np.abs(n[:, 0]) > 0.62])
    ends = lambda q: [q[q[:, 1].argmin()][[2, 1]].round(3).tolist(), q[q[:, 1].argmax()][[2, 1]].round(3).tolist()] if len(q) else None
    low = pts[pts[:, 1] < max(top) * 0.55]
    w = e["wheels"]
    return dict(
        z=[round(float(z0), 3), round(float(z1), 3)], wide=round(float(np.percentile(np.abs(low[:, 0]), 99.7)) * 2, 3), high=round(max(top), 3), front=w["fl"][2], rear=w["rl"][2], track=w["fl"][0], tyre=round(e["tireR"], 4), axle=w["fl"][1],
        screen=ends(f), back=ends(r), belt=round(float(np.percentile(side[:, 1], 3)), 3) if len(side) else None, top=[round(t, 3) for t in top],
    )


if __name__ == "__main__":
    out = {k: measure(k) for k in KINDS}
    json.dump(out, open("data/config/carbase.json", "w"), separators=(",", ":"))
    for k, m in out.items():
        print(k, *(f"{n} {m[n]}" for n in ("z", "wide", "high", "screen", "back", "belt")), "front %.2f rear %.2f" % (m["front"], m["rear"]))
