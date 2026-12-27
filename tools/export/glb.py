"""A small GLB writer: named meshes with quantized vertices (KHR_mesh_quantization) and named materials.

A mesh is a dict: p (positions), n (normals), c (linear colours 0..1), u (uv), i (indices), all flat lists.
"""
import json
import struct

import numpy as np

FLOAT, U16, U32, I16, I8, U8 = 5126, 5123, 5125, 5122, 5120, 5121


def _pad(b: bytes) -> bytes:
    return b + b"\0" * (-len(b) % 4)


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.views, self.accessors, self.meshes, self.nodes, self.materials = [], [], [], [], []
        self.images, self.textures = [], []

    def _acc(self, arr, ctype, kind, normalized=False, target=34962, minmax=None):
        raw = arr.tobytes()
        stride = arr.strides[0] if arr.ndim > 1 else None
        self.views.append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(raw), "target": target,
                           **({"byteStride": stride} if stride and target == 34962 else {})})
        self.bin += _pad(raw)
        a = {"bufferView": len(self.views) - 1, "componentType": ctype, "count": len(arr), "type": kind}
        if normalized:
            a["normalized"] = True
        if minmax:
            a["min"], a["max"] = minmax
        self.accessors.append(a)
        return len(self.accessors) - 1

    def material(self, name, **kw):
        for k, m in enumerate(self.materials):
            if m["name"] == name:
                return k
        self.materials.append({"name": name, "pbrMetallicRoughness": kw or {"metallicFactor": 0, "roughnessFactor": 0.8}})
        return len(self.materials) - 1

    def prim(self, g, material):
        """One primitive. Returns (primitive, centre, half size): positions are stored as int16 around the centre."""
        P = np.asarray(g["p"], np.float32).reshape(-1, 3)
        n = len(P)
        idx = np.asarray(g["i"], np.uint32) if g.get("i") else np.arange(n, dtype=np.uint32)
        return P, n, idx, material, g

    def mesh(self, name, parts):
        """parts: [(geometry, material name)]; all parts of a mesh share one scale."""
        allp = np.concatenate([np.asarray(g["p"], np.float32).reshape(-1, 3) for g, _ in parts])
        lo, hi = allp.min(0), allp.max(0)
        c, h = (lo + hi) / 2, float(max((hi - lo).max() / 2, 1e-4))
        prims = []
        for g, mat in parts:
            P, n, idx, _, _ = self.prim(g, mat)
            q = np.zeros((n, 4), np.int16)
            q[:, :3] = np.round((P - c) / h * 32767)
            attrs = {"POSITION": self._acc(q, I16, "VEC3", True, minmax=([int(v) for v in q[:, :3].min(0)], [int(v) for v in q[:, :3].max(0)]))}
            if g.get("n"):
                N = np.asarray(g["n"], np.float32).reshape(-1, 3)
                N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
                b = np.zeros((n, 4), np.int8)
                b[:, :3] = np.round(N * 127)
                attrs["NORMAL"] = self._acc(b, I8, "VEC3", True)
            if g.get("c"):
                C = np.asarray(g["c"], np.float32).reshape(n, -1)
                b = np.full((n, 4), 255, np.uint8)
                b[:, :C.shape[1]] = np.round(np.clip(C, 0, 1) * 255)
                attrs["COLOR_0"] = self._acc(b, U8, "VEC4", True)
            if g.get("u"):
                U = np.asarray(g["u"], np.float32).reshape(-1, 2)
                if U.min() >= 0 and U.max() <= 1:
                    attrs["TEXCOORD_0"] = self._acc(np.round(U * 65535).astype(np.uint16), U16, "VEC2", True)
                else:
                    attrs["TEXCOORD_0"] = self._acc(U, FLOAT, "VEC2")
            ix = idx.astype(np.uint16) if n < 65535 else idx
            prims.append({"attributes": attrs, "indices": self._acc(ix, U16 if n < 65535 else U32, "SCALAR", target=34963), "material": self.material(mat)})
        self.meshes.append({"name": name, "primitives": prims})
        self.nodes.append({"name": name, "mesh": len(self.meshes) - 1, "translation": [float(v) for v in c], "scale": [h, h, h]})

    def write(self, path, extra=None):
        """extra: more top-level parts (skins, animations, pictures) or replacements for the usual ones."""
        doc = {"asset": {"version": "2.0", "generator": "tools/export/glb.py"}, "extensionsUsed": ["KHR_mesh_quantization"],
               "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(self.nodes)))}],
               "nodes": self.nodes, "meshes": self.meshes, "materials": self.materials, "accessors": self.accessors,
               "bufferViews": self.views, "buffers": [{"byteLength": len(self.bin)}], **(extra or {})}
        j = json.dumps(doc, separators=(",", ":")).encode()
        j += b" " * (-len(j) % 4)
        total = 12 + 8 + len(j) + 8 + len(self.bin)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(self.bin), 0x004E4942) + self.bin)
        return total


def triangles(g):
    return (len(g["i"]) if g.get("i") else len(g["p"]) // 3) // 3


def weld_soup(g):
    """Index a mesh that has none, merging equal vertices."""
    if g.get("i"):
        return g
    n = len(g["p"]) // 3
    seen, idx, out = {}, [], {k: [] for k in "pncu" if g.get(k)}
    w = {k: len(g[k]) // n for k in out}
    for v in range(n):
        key = tuple(round(x, 3) for k in out for x in g[k][v * w[k]:(v + 1) * w[k]])
        if key not in seen:
            seen[key] = len(seen)
            for k in out:
                out[k] += g[k][v * w[k]:(v + 1) * w[k]]
        idx.append(seen[key])
    return {**out, "i": idx}
