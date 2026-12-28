"""Reads the shapes of a model file. Used by racing.py and cabin.py."""
import json
import struct

import numpy as np

KIND = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}



def read(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), b[20 + n + 8 :]


def numbers(j, d, i):
    a = j["accessors"][i]
    v, t, n = j["bufferViews"][a["bufferView"]], np.dtype(KIND[a["componentType"]]), {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    x = np.ndarray((a["count"], n), t, d, v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", t.itemsize * n), t.itemsize)).astype(float)
    return np.maximum(x / np.iinfo(t).max, -1) if a.get("normalized") else x


def pieces(j, d, only=""):
    """Every shape as [name, material number, points, directions, places in the picture, triangles], in the car's own metres."""
    for n in j["nodes"]:
        if "mesh" not in n or not n.get("name", "").startswith(only):
            continue
        x, y, z, w = n.get("rotation", [0, 0, 0, 1])
        r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get("scale", [1, 1, 1]))
        for p in j["meshes"][n["mesh"]]["primitives"]:
            a = p["attributes"]
            pos = numbers(j, d, a["POSITION"]) @ r.T + np.array(n.get("translation", [0, 0, 0]))
            nor = numbers(j, d, a["NORMAL"]) @ np.linalg.inv(r)
            uv = numbers(j, d, a["TEXCOORD_0"]) if "TEXCOORD_0" in a else np.zeros((len(pos), 2))
            yield [n["name"], p["material"], pos, nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9), uv, numbers(j, d, p["indices"]).astype(int).reshape(-1, 3)]
