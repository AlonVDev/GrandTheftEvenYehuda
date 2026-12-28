"""Trims that lie in the surface next to them flicker. They are moved out along their own directions, or in (less than 0) when they are the backing behind a gap."""
import json
import struct

import numpy as np

# car: shape and how far out, in millimetres (found with White City's tools/models/caroverlap.py, over 200 cm2 in one place)
LIFT = {
    "gt": {"body_roofgl": 5}, "dcab": {"body_plate": 8, "body_black": -3}, "impala": {"wheel_alloy": 3, "body_pillar": 3, "body_black": -3},
    "jeep": {"wheel_alloy": 3}, "sprinter": {"body_gapline": 3},
}
KIND = {5120: "i1", 5122: "<i2", 5126: "<f4"}


def lift(path, car):
    """Change a model file in place."""
    if car not in LIFT:
        return
    b = bytearray(open(path, "rb").read())
    n = struct.unpack("<I", b[12:16])[0]
    j, start = json.loads(b[20 : 20 + n]), 28 + n

    def rows(i):
        a = j["accessors"][i]
        v, t = j["bufferViews"][a["bufferView"]], np.dtype(KIND[a["componentType"]])
        return np.ndarray((a["count"], 3), t, b, start + v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", t.itemsize * 3), t.itemsize)), t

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
