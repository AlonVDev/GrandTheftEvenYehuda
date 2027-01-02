"""One light model of every car, for cars that stand or drive further away, all in one file: python3 tools/export/fleet.py <white-city/www/models>
Colours, pictures and materials become one colour per point; its alpha says what it is made of: 1 the paint of the car, 2/3 glass, 1/3 metal, 0 the rest. fleet.mjs then thins the shapes out."""
import io
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

from cars import CARS, read
from fair import fair_fleet
from racing import OUT as CLEAN, RACING

OUT = "out/export/fleet"
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
# Inside parts nobody sees through dark glass from this far.
HIDDEN = ("int_", "steer_", "body_seam", "body_gapline", "body_arch", "body_inn", "brake_")


def numbers(j, data, i):
    a = j["accessors"][i]
    v, t, n = j["bufferViews"][a["bufferView"]], KIND[a["componentType"]], WIDE[a["type"]]
    start, step = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride") or n * t().itemsize
    raw = np.frombuffer(data, np.uint8, count=step * (a["count"] - 1) + n * t().itemsize, offset=start)
    rows = np.lib.stride_tricks.as_strided(raw, (a["count"], n * t().itemsize), (step, 1))
    out = np.ascontiguousarray(rows).view(t).astype(np.float64)
    return np.maximum(out / np.iinfo(t).max, -1) if a.get("normalized") else out


def matrix(n):
    x, y, z, w = n.get("rotation", [0, 0, 0, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    return r * np.array(n.get("scale", [1, 1, 1])), np.array(n.get("translation", [0, 0, 0]))


def soup(path, whole=False):
    j, data = read(path)
    e = j.get("extras") or j["asset"]["extras"]
    pics, P, N, C, F, at = {}, [], [], [], [], 0
    names = {n.get("name", "") for n in j["nodes"]}

    def picture(t):
        if t not in pics:
            v = j["bufferViews"][j["images"][j["textures"][t]["source"]]["bufferView"]]
            pics[t] = np.asarray(Image.open(io.BytesIO(data[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]])).convert("RGBA")) / 255.0
        return pics[t]

    for n in j["nodes"]:
        name = n.get("name", "")
        full = name.removeprefix("far_")
        twin = whole and name.startswith("far_") and full in names
        if "mesh" not in n or full.startswith(HIDDEN) or twin or (not whole and not name.startswith("far_") and "far_" + name in names):
            continue
        r, move = matrix(n)
        for p in j["meshes"][n["mesh"]]["primitives"]:
            a = p["attributes"]
            pos = numbers(j, data, a["POSITION"]) @ r.T + move
            nrm = numbers(j, data, a["NORMAL"]) @ np.linalg.inv(r)
            nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
            look = j["materials"][p["material"]] if "material" in p else {}
            pb = look.get("pbrMetallicRoughness", {})
            col = np.tile(np.array(pb.get("baseColorFactor", [1, 1, 1, 1])[:3], float), (len(pos), 1))
            paint = np.full(len(pos), 1.0 if full.startswith("body_paint") else 1 / 3 if full.startswith(("body_lamp", "wheel_alloy")) or (pb.get("metallicFactor", 1) > 0.5 and "baseColorTexture" not in pb) else 0.0)
            if "COLOR_0" in a:
                col *= numbers(j, data, a["COLOR_0"])[:, :3]
            if "baseColorTexture" in pb and "TEXCOORD_0" in a:
                im, uv = picture(pb["baseColorTexture"]["index"]), numbers(j, data, a["TEXCOORD_0"])
                h, w = im.shape[:2]
                c = im[(np.floor(uv[:, 1] * h) % h).astype(int), (np.floor(uv[:, 0] * w) % w).astype(int)]
                col *= c[:, :3] ** 2.2
                # The older models mark bare paint by a see-through picture.
                if full.startswith("body_") and "_c_" not in path and "truck_" not in path:
                    bare = c[:, 3] < 0.5
                    col[bare] = 1
                    paint[bare] = 1
            if full.startswith("glass_win") or (full.startswith("glass_") and look.get("alphaMode") == "BLEND" and "lens" not in full and "_x" not in full):
                col[:] = (0.012, 0.016, 0.02)
                paint[:] = 2 / 3
            # Nothing can be seen behind the glass of a lamp from there: it is the colour that bowl and bulb have together.
            if full.startswith("glass_") and "lens" in full:
                col[:] = (0.3, 0.012, 0.014) if "lensR" in full else (0.2, 0.215, 0.23)
                paint[:] = 2 / 3
            idx = numbers(j, data, p["indices"]).astype(np.uint32).reshape(-1, 3) if "indices" in p else np.arange(len(pos), dtype=np.uint32).reshape(-1, 3)
            if full.startswith("body_lampx") and "glass_xlens" in names:
                idx = idx[pos[idx[:, 0], 2] < 0]
            copies = [(1, np.zeros(3), 1)]
            if full.startswith("wheel_"):
                copies = [(e["tireR"], np.array(w), 1 if w[0] > 0 else -1) for w in e["wheels"].values()]
            for size, place, side in copies:
                turn = np.array([side, 1, side])
                P.append(pos * size * turn + place)
                N.append(nrm * turn)
                C.append(np.column_stack([col, paint]))
                F.append(idx + at)
                at += len(pos)
    return e, *(np.concatenate(v) for v in (P, N, C, F))


def main():
    src = sys.argv[1]
    os.makedirs(f"{OUT}/whole", exist_ok=True)
    index = {}
    # The racing cars come from racing.py, without marks and drivers.
    files = {**{k: f"{src}/{v}" for k, v in CARS.items()}, **{k: f"{CLEAN}/{v[0]}" for k, v in RACING.items()}}
    for ours, path in files.items():
        light = f"{path}_l.glb"
        for folder, file, whole in ((OUT, light if os.path.exists(light) else f"{path}.glb", False), (f"{OUT}/whole", f"{path}.glb", True)):
            e, p, n, c, f = soup(file, whole)
            with open(f"{folder}/{ours}.bin", "wb") as out:
                for v in (p.astype("<f4"), n.astype("<f4"), np.clip(c, 0, 1).astype("<f4"), f.astype("<u4")):
                    out.write(v.tobytes())
            index.setdefault(folder, {})[ours] = {"points": len(p), "faces": len(f), **{k: e[k] for k in ("bb", "wheels", "tireR", "eye", "steer") if e.get(k)}}
    for folder, list_ in index.items():
        json.dump(list_, open(f"{folder}/index.json", "w"))
    for folder, faces, name in ((f"{OUT}/whole", 9000, "fleet_h"), (OUT, 3200, "fleet"), (OUT, 1500, "fleet_s")):
        subprocess.run(["node", "tools/export/fleet.mjs", folder, str(faces), name], check=True)
        fair_fleet(f"public/cars/{name}.bin")


main()
