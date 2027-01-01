"""Trims that lie in the surface next to them flicker. They are moved out along their own directions, or in (less than 0) when they are the backing behind a gap."""
import json
import struct

import numpy as np
from scipy.interpolate import LinearNDInterpolator

# car: shape and how far out, in millimetres (found with White City's tools/models/caroverlap.py, over 200 cm2 in one place)
LIFT = {
    "gt": {"body_roofgl": 5}, "dcab": {"body_plate": 8, "body_black": -3}, "impala": {"wheel_alloy": 3, "body_pillar": 3, "body_black": -3},
    "jeep": {"wheel_alloy": 3}, "sprinter": {"body_gapline": 3},
}
# Lamp bowls that looked out through the glass in front of them (glass_xlens): they end this many metres behind it.
BEHIND = 0.006
KIND = {5120: "i1", 5122: "<i2", 5126: "<f4"}


def places(path):
    """The bytes of a model file, its text, and a function that gives the numbers of an accessor in place."""
    b = bytearray(open(path, "rb").read())
    n = struct.unpack("<I", b[12:16])[0]
    j, start = json.loads(b[20 : 20 + n]), 28 + n

    def rows(i):
        a = j["accessors"][i]
        v, t = j["bufferViews"][a["bufferView"]], np.dtype(KIND[a["componentType"]])
        return np.ndarray((a["count"], 3), t, b, start + v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", t.itemsize * 3), t.itemsize)), t

    return b, j, rows


def tuck(path):
    """No part of a lamp stands out of its glass. Returns how many points were moved."""
    b, j, rows = places(path)
    meshes = {k: [(n, p["attributes"]["POSITION"]) for n in j["nodes"] if n.get("name", "").removeprefix("far_").startswith(k) and "mesh" in n for p in j["meshes"][n["mesh"]]["primitives"]] for k in ("glass_xlens", "body_lampx")}
    whole = lambda n, i: rows(i)[0].astype(float) * n.get("scale", [1, 1, 1]) + n.get("translation", [0, 0, 0])
    glass = [whole(n, i) for n, i in meshes["glass_xlens"]]
    if not glass or any("rotation" in n for n, _ in meshes["glass_xlens"] + meshes["body_lampx"]):
        return 0
    glass, moved, done = np.concatenate(glass), 0, set()
    for n, i in meshes["body_lampx"]:
        if i in done:
            continue
        done.add(i)
        pos, t = rows(i)
        at = whole(n, i)
        for x in (1, -1):
            for z in (1, -1):
                # Left and right, front and rear: each lamp under its own glass. The outermost of its layers counts.
                lens = glass[(glass[:, 0] * x > 0) & (glass[:, 2] * z > 0)]
                mine = np.flatnonzero((at[:, 0] * x > 0) & (at[:, 2] * z > 0))
                if len(lens) < 4 or not len(mine):
                    continue
                most = LinearNDInterpolator(lens[:, :2], lens[:, 2])(at[mine, :2]) * z - BEHIND
                out = mine[np.nan_to_num(most, nan=9) < at[mine, 2] * z]
                at[out, 2] = most[np.nan_to_num(most, nan=9) < at[mine, 2] * z] * z
                moved += len(out)
        back = (at - n.get("translation", [0, 0, 0])) / n.get("scale", [1, 1, 1])
        pos[:] = np.clip(np.round(back), -32767, 32767).astype(t) if t.kind == "i" else back.astype(t)
    if moved:
        open(path, "wb").write(b)
    return moved


def lift(path, car):
    """Change a model file in place."""
    if car not in LIFT:
        return
    b, j, rows = places(path)
    done, tire = set(), (j.get("extras") or j["asset"]["extras"])["tireR"]
    for node in j["nodes"]:
        name = node.get("name", "").removeprefix("far_")
        far = next((mm for k, mm in LIFT[car].items() if name.startswith(k)), 0)
        if not far or "mesh" not in node:
            continue
        for p in j["meshes"][node["mesh"]]["primitives"]:
            i = p["attributes"]["POSITION"]
            if i in done:
                continue
            done.add(i)
            pos, t = rows(i)
            nor = rows(p["attributes"]["NORMAL"])[0].astype(float)
            nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
            # Wheels are stored with a radius of one.
            out = pos + nor * far / 1000 / (tire if name.startswith("wheel_") else 1) / np.array(node.get("scale", [1, 1, 1]))
            pos[:] = np.clip(np.round(out), -32767, 32767).astype(t) if t.kind == "i" else out.astype(t)
    if not done:
        raise SystemExit(f"FAIL lift {car}: none of {list(LIFT[car])}")
    open(path, "wb").write(b)
