"""White City's 12 racing and classic cars (VDrift, Speed Dreams) for the game: python3 tools/export/racing.py <white-city/www/models> [name ...]
Their files are one shape with one picture. Here the makers' marks and sponsors are painted over, the drivers are taken out, the doors are cut free
and wheels are lent from our road cars. out/export/racing/ gets the whole car for fleet.py; public/cars/ gets the game's files."""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

from thin import thin

OUT = "out/export/racing"
# our name: White City's file, colour of its white paint, whose wheels
RACING = {
    "f40": ("car_f40", (168, 14, 18), "tt"), "aidoru": ("car_sd_aichiaidoru", None, "tt"), "g3gtr": ("car_sd_bavariag3gtr", None, "tt"),
    "boxer": ("car_sd_boxer96", None, "tt"), "cavallo": ("car_sd_cavallo360", None, "tt"), "gt4": ("car_sd_fmcgt4", None, "tt"),
    "kongei": ("car_sd_kongeikk8s", None, "tt"), "milano": ("car_sd_milano12c36", None, "impala"), "nsx": ("car_sd_murasamansx", None, "tt"),
    "silber": ("car_sd_silberw25b", None, "impala"), "spirit": ("car_sd_spirit300", None, "tt"), "zentek": ("car_sd_zentekz7r", None, "tt"),
}
# Without doors: open cars from 1936.
OPEN = {"milano", "silber"}
CREST = (0.33, 0.66, 0.42, 0.84)
# Marks to paint over: part of the picture's file name, then left, top, right, bottom as parts of the picture.
MARKS = {
    "f40": [("body00", *(v / 1024 for v in r)) for r in ((290, 912, 366, 1023), (782, 908, 876, 1023), (788, 290, 868, 320), (48, 942, 102, 974), (440, 806, 590, 888), (174, 112, 200, 142), (72, 108, 104, 120), (320, 134, 332, 142))]
    + [("interior", *(v / 1024 for v in r)) for r in ((514, 68, 582, 110), (172, 356, 912, 408), (0, 430, 296, 502), (328, 428, 466, 464), (0, 624, 76, 976), (664, 752, 1022, 828), (538, 518, 634, 554), (820, 596, 864, 634), (4, 206, 74, 274), (800, 712, 966, 744))]
    + [("wheel", *(v / 256 for v in r)) for r in ((14, 18, 124, 44), (14, 76, 124, 104), (54, 114, 104, 234))],
    "aidoru": [("aidoru.png", 0.365, 0.345, 0.575, 0.45), ("aidoru.png", 0.37, 0.85, 0.585, 0.965), ("aidoru.png", 0.68, 0.204, 0.955, 0.226)],
    "g3gtr": [("g3gtr", 0.43, 0.0, 0.48, 0.02), ("g3gtr", 0.455, 0.968, 0.515, 0.996)],
    "boxer": [("boxer-96.png", 0.79, 0.627, 0.82, 0.65), ("boxer-96.png", 0.0935, 0.61, 0.107, 0.67), ("-int", *CREST)],
    "cavallo": [("360.png", 0.266, 0.447, 0.294, 0.478), ("360.png", 0.704, 0.83, 0.732, 0.862), ("360.png", 0.801, 0.645, 0.826, 0.664), ("360.png", 0.09, 0.642, 0.116, 0.668), ("-int", *CREST)],
    "gt4": [("gt4.png", 0.9, 0.65, 0.919, 0.682), ("-int", 0.06, 0.57, 0.18, 0.68)],
    "kongei": [],
    "milano": [("12c36", *(v / 1000 for v in r)) for r in ((172, 118, 279, 226), (784, 503, 859, 603), (784, 644, 859, 745), (488, 372, 540, 426), (488, 831, 540, 886))],
    "nsx": [("nsx", 0.796, 0.581, 0.828, 0.614), ("nsx", 0.745, 0.027, 0.795, 0.053)],
    "silber": [("w25b", 0.712, 0.65, 0.862, 0.802)],
    "spirit": [("300", 0.119, 0.645, 0.138, 0.74), ("300", 0.217, 0.04, 0.25, 0.072), ("300", 0.897, 0.679, 0.924, 0.706), ("300", 0.53, 0.02, 0.584, 0.09)],
    "zentek": [("z7r", *(v / 1000 for v in r)) for r in ((12, 314, 116, 416), (250, 342, 330, 357), (250, 390, 319, 419), (366, 338, 682, 424), (718, 603, 799, 683), (843, 596, 871, 690), (2, 868, 73, 912), (13, 916, 109, 970), (241, 873, 311, 894), (253, 923, 322, 941), (306, 861, 614, 946), (908, 0, 962, 14))],
}
# Drivers: where their clothes, faces and helmets are in the picture.
DRIVERS = {
    "f40": [], "aidoru": [], "g3gtr": [(0.18, 0.0, 0.33, 0.118), (0.42, 0.0, 0.485, 0.055), (0.485, 0.005, 0.52, 0.055)], "boxer": [], "cavallo": [], "gt4": [], "kongei": [],
    "milano": [(0.133, 0.0, 0.211, 0.103), (0.0, 0.108, 0.176, 0.292)], "nsx": [(0.182, 0.0, 0.334, 0.117)], "silber": [(0.133, 0.0, 0.211, 0.103), (0.0, 0.104, 0.185, 0.275)],
    "spirit": [(0.015, 0.21, 0.168, 0.323), (0.005, 0.325, 0.105, 0.385)], "zentek": [(0.846, 0.115, 1.0, 0.237), (0.906, 0.0, 1.0, 0.115)],
}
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


def cover(im, box):
    """Fill a part of a picture with what is round it, blended from its four edges."""
    a, (h, w) = np.asarray(im).astype(float), (im.height, im.width)
    x0, y0, x1, y1 = max(0, int(box[0] * w)), max(0, int(box[1] * h)), min(w - 1, int(np.ceil(box[2] * w))), min(h - 1, int(np.ceil(box[3] * h)))
    u, v = np.meshgrid((np.arange(x0, x1) - x0 + 1) / (x1 - x0 + 1), (np.arange(y0, y1) - y0 + 1) / (y1 - y0 + 1))
    L, R, T, B = a[y0:y1, max(0, x0 - 1)][:, None], a[y0:y1, x1][:, None], a[max(0, y0 - 1), x0:x1][None], a[y1, x0:x1][None]
    wt = [1 / u**2, 1 / (1 - u) ** 2, 1 / v**2, 1 / (1 - v) ** 2]
    a[y0:y1, x0:x1] = sum(k[..., None] * e for k, e in zip(wt, (L, R, T, B))) / sum(wt)[..., None]
    return Image.fromarray(a.astype(np.uint8))


def cut(p, axis, at):
    """Split the triangles of a shape along a plane, so that a door gets a straight edge."""
    name, mat, pos, nor, uv, tri = p
    all_ = np.hstack([pos, nor, uv])
    side = pos[:, axis] - at
    side[np.abs(side) < 1e-4] = 0
    s = np.sign(side)[tri]
    mixed = (s.min(axis=1) < 0) & (s.max(axis=1) > 0)
    out, new, known = [tri[~mixed]], [], {}

    def between(a, b):
        k = (min(a, b), max(a, b))
        if k not in known:
            t = side[k[0]] / (side[k[0]] - side[k[1]])
            known[k] = len(all_) + len(new)
            new.append(all_[k[0]] + (all_[k[1]] - all_[k[0]]) * t)
        return known[k]

    for t in tri[mixed]:
        halves = ([], [])
        for a, b in zip(t, np.roll(t, -1)):
            for q, h in enumerate(halves):
                if side[a] * (1 if q else -1) >= 0:
                    h.append(a)
            if side[a] * side[b] < 0:
                m = between(a, b)
                halves[0].append(m), halves[1].append(m)
        for h in halves:
            out += [np.array([[h[0], h[i], h[i + 1]]]) for i in range(1, len(h) - 1)]
    all_ = np.vstack([all_, *new]) if new else all_
    return [name, mat, all_[:, :3], all_[:, 3:6], all_[:, 6:], np.vstack(out)]


class File:
    """A new model file, filled piece by piece."""

    def __init__(self, extras):
        self.j = {"asset": {"version": "2.0"}, "extras": extras, "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [], "materials": [], "accessors": [], "bufferViews": [], "buffers": [], "extensionsUsed": ["KHR_mesh_quantization"]}
        self.data = bytearray()

    def view(self, raw):
        self.data += b"\0" * (-len(self.data) % 4)
        self.j["bufferViews"].append({"buffer": 0, "byteOffset": len(self.data), "byteLength": len(raw)})
        self.data += raw
        return len(self.j["bufferViews"]) - 1

    def numbers(self, x, kind, wide, **more):
        t = {"<f4": 5126, "<u4": 5125, "<u2": 5123, "i1": 5120}[kind]
        x = np.asarray(x).astype(kind)
        self.j["accessors"].append({"bufferView": self.view(x.tobytes()), "componentType": t, "count": len(x), "type": wide, **more})
        return len(self.j["accessors"]) - 1

    def picture(self, im, size):
        f = io.BytesIO()
        im = im.convert("RGB")
        im.thumbnail((size, size), Image.LANCZOS)
        im.save(f, "JPEG", quality=88, subsampling=0)
        self.j.setdefault("images", []).append({"mimeType": "image/jpeg", "bufferView": self.view(f.getvalue())})
        self.j.setdefault("samplers", [{"wrapS": 10497, "wrapT": 10497, "magFilter": 9729, "minFilter": 9987}])
        self.j.setdefault("textures", []).append({"sampler": 0, "source": len(self.j["images"]) - 1})
        return len(self.j["textures"]) - 1

    def material(self, name, color=(1, 1, 1), rough=0.5, metal=0.0, picture=None):
        pb = {"baseColorFactor": [*color, 1], "roughnessFactor": rough, "metallicFactor": metal}
        if picture is not None:
            pb["baseColorTexture"] = {"index": picture}
        self.j["materials"].append({"name": name, "pbrMetallicRoughness": pb, "doubleSided": True})
        return len(self.j["materials"]) - 1

    def add(self, name, mat, pos, nor, uv, tri):
        used, tri = np.unique(tri, return_inverse=True)
        tri, pos, nor = tri.reshape(-1), pos[used], nor[used]
        a = {"POSITION": self.numbers(pos, "<f4", "VEC3", min=pos.min(axis=0).tolist(), max=pos.max(axis=0).tolist()), "NORMAL": self.numbers(np.pad(np.round(nor * 127), ((0, 0), (0, 1))), "i1", "VEC3", normalized=True)}
        self.j["bufferViews"][-1]["byteStride"] = 4
        if uv is not None:
            a["TEXCOORD_0"] = self.numbers(uv[used], "<f4", "VEC2")
        p = {"attributes": a, "indices": self.numbers(tri, "<u4" if len(used) > 65535 else "<u2", "SCALAR"), "material": mat}
        self.j["meshes"].append({"primitives": [p]})
        self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]))
        self.j["nodes"].append({"name": name, "mesh": len(self.j["meshes"]) - 1})

    def save(self, path):
        self.data += b"\0" * (-len(self.data) % 4)
        self.j["buffers"] = [{"byteLength": len(self.data)}]
        text = json.dumps(self.j, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(self.data), b"BIN\0") + self.data)
        return (28 + len(text) + len(self.data)) / 1e6


def door(e):
    """Where a door is: its front and rear edge and its sill, between the wheels and round the driver's seat."""
    front = min(e["wheels"]["fl"][2] - e["tireR"] - 0.1, e["eye"][2] + 0.95)
    rear = max(e["wheels"]["rl"][2] + e["tireR"] + 0.08, front - 1.2)
    return front, rear, 0.24


def car(src, ours, theirs, paint, wheels):
    j, d = read(f"{src}/{theirs}.glb")
    e = dict(j.get("extras") or j["asset"]["extras"])
    names, all_ = [m["name"] for m in j["materials"]], []
    for p in pieces(j, d):
        kind, pic = names[p[1]].split("|")[:2]
        if pic.startswith("driver") or kind == "brake" or (wheels and kind == "wheel"):
            continue
        c = p[4][p[5]].mean(axis=1) % 1
        gone = np.zeros(len(c), bool)
        for x0, y0, x1, y1 in DRIVERS[ours]:
            gone |= (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1)
        p[5] = p[5][~gone]
        if len(p[5]):
            all_.append([kind, *p[1:]])
    if e["eye"][0] < 0:
        # The wheel is on the right; cars here have it on the left, so the whole car is mirrored.
        for p in all_:
            p[2], p[3], p[5] = p[2] * [-1, 1, 1], p[3] * [-1, 1, 1], p[5][:, ::-1]
        for k in ("eye", "steer"):
            if k in e:
                e[k] = [-e[k][0], *e[k][1:]]
    # The driver sits under the roof, which may be lower than a wing at the back; without a roof, by the eyes.
    ex, ey, ez = e["eye"]
    roof = [ey + 0.3]
    for p in all_:
        a, b, c = (p[2][p[5][:, i]] for i in range(3))
        area = (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (b[:, 2] - a[:, 2])
        ok = np.abs(area) > 1e-9
        a, b, c, area = a[ok], b[ok], c[ok], area[ok]
        u = ((ex - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (ez - 0.1 - a[:, 2])) / area
        v = ((b[:, 0] - a[:, 0]) * (ez - 0.1 - a[:, 2]) - (ex - a[:, 0]) * (b[:, 2] - a[:, 2])) / area
        y = a[:, 1] + u * (b[:, 1] - a[:, 1]) + v * (c[:, 1] - a[:, 1])
        roof += y[(u >= 0) & (v >= 0) & (u + v <= 1) & (y > ey + 0.02)].tolist()
    e["bb"] = [*e["bb"][:4], float(max(min(roof), ey + 0.1)), e["bb"][5]]
    if ours in OPEN:
        # Their wheels stand outside the body: the box holds them too.
        wide = e["wheels"]["fl"][0] + e["tireW"] / 2
        e["bb"][0], e["bb"][3] = -wide, wide
    # One shape for each use and picture.
    joined = {}
    for p in all_:
        k = ("glass", p[1]) if p[0] == "glass" else (p[0], j["materials"][p[1]]["pbrMetallicRoughness"]["baseColorTexture"]["index"])
        q = joined.get(k)
        joined[k] = p if q is None else [p[0], p[1], *(np.vstack([a, b]) for a, b in zip(q[2:5], p[2:5])), np.vstack([q[5], p[5] + len(q[2])])]
    half = max(e["wheels"]["fl"][0] + e.get("tireW", 0.2) / 2, 0.7)
    top = max(p[2][:, 1].max() for p in joined.values())
    if ours not in OPEN:
        front, rear, sill = door(e)
        e["hinge"] = {"FL": [round(half * 0.96, 3), 0.6, round(front, 3), 0, 1, 0, -1.1], "FR": [round(-half * 0.96, 3), 0.6, round(front, 3), 0, 1, 0, 1.1]}
    e["parts"], swung = {}, {"FL": [], "FR": []}
    for k, p in joined.items():
        if ours in OPEN or k[0] not in ("body", "glass"):
            continue
        for axis, at in ((2, front), (2, rear), (1, sill), (1, top * 0.93)):
            p = cut(p, axis, at)
        m, n = p[2][p[5]].mean(axis=1), p[3][p[5]].mean(axis=1)
        inside = (m[:, 2] < front) & (m[:, 2] > rear) & (m[:, 1] > sill) & (m[:, 1] < top * 0.93) & (np.abs(m[:, 0]) > half * 0.55) & (np.abs(n[:, 0]) > 0.3)
        which = np.where(inside, np.where(m[:, 0] > 0, 1, 2), 0)
        order = np.argsort(which, kind="stable")
        p[5] = p[5][order]
        count = np.bincount(which, minlength=3)
        joined[k], ends = p, np.cumsum([0, *count]) * 3
        e["parts"][k] = [[s, int(a), int(c * 3)] for s, a, c in zip(("shell", "FL", "FR"), ends, count) if c]
        for i, s in ((1, "FL"), (2, "FR")):
            swung[s].append([p[2], p[3], p[5][ends[i] // 3 : ends[i + 1] // 3]])
    pics = {}
    for t, x in enumerate(j["textures"]):
        im = j["images"][x["source"]]
        v = j["bufferViews"][im["bufferView"]]
        file = next((n.split("|")[1] for n, m in zip(names, j["materials"]) if m["pbrMetallicRoughness"].get("baseColorTexture", {}).get("index") == t), "")
        q = Image.open(io.BytesIO(d[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]])).convert("RGB")
        for part, *box in MARKS[ours] + [(theirs.split('_')[-1][-4:], *b) for b in DRIVERS[ours]]:
            if part in file:
                q = cover(q, box)
        if paint and "body00" in file:
            a = np.asarray(q).astype(float)
            white = np.clip((a.min(axis=2) - 225) / 20, 0, 1)[..., None]
            q = Image.fromarray((a * (1 - white) + white * a / 252 * np.array(paint)).astype(np.uint8))
        pics[t] = q
    lent = None
    if wheels:
        lj, ld = read(f"{src}/car_c_{wheels}.glb")
        lent = [(p, lj["materials"][p[1]]) for p in pieces(lj, ld, "wheel_")]
        # A wide tyre keeps its width when its size is one.
        wide = e["tireW"] / e["tireR"] / max(np.ptp(p[2][:, 0]) for p, _ in lent)
        for p, _ in lent:
            p[2][:, 0] *= wide
    e["lent"] = wheels or ""

    def write(path, share, most, size, far=False):
        f, mats, total, ex = File(dict(e, parts=dict())), {}, 0, None
        for i, (k, p) in enumerate(joined.items()):
            kind, _, pos, nor, uv, tri = p
            # Phones do without a cabin of many thousands of triangles: the glass is dark.
            if far and heavy and (kind in ("int", "steer") or any(w in names[p[1]] for w in ("black", "undercar"))):
                continue
            name = "glass_win" if kind == "glass" and not any(n["name"] == "glass_win" for n in f.j["nodes"]) else f"{kind}_skin{i}"
            if kind == "glass":
                mat = f.material("glass", (0.05, 0.07, 0.07), 0.05)
            else:
                t = k[1]
                if t not in mats:
                    mats[t] = f.picture(pics[t].copy(), size)
                look = "skin" if kind == "body" else "cabin"
                mat = f.material(look, rough=0.32 if look == "skin" else 0.7, metal=0.15 if look == "skin" else 0, picture=mats[t])
            parts = e["parts"].get(k)
            if far and heavy:
                # Points that differ only in direction hold the shape back: they become one.
                _, one, back = np.unique(np.hstack([pos.round(4), uv.round(3)]), axis=0, return_index=True, return_inverse=True)
                soft = np.zeros((len(one), 3))
                np.add.at(soft, back.ravel(), nor)
                pos, uv, tri, nor = pos[one], uv[one], back.ravel()[tri], soft / np.maximum(np.linalg.norm(soft, axis=1, keepdims=True), 1e-9)
            if len(tri) > 600 and share < 1:
                tri, rows = thin(pos / 4, tri, max(300, int(len(tri) * share)), look=uv * 0.3, most=most)
                if parts:
                    at = lambda q: int(np.searchsorted(rows, q // 3)) * 3
                    parts = [[s, at(a), at(a + c) - at(a)] for s, a, c in parts]
            if parts:
                f.j["extras"]["parts"][name] = parts
            f.add(name, mat, pos, nor, None if kind == "glass" else uv, np.asarray(tri))
            total += len(tri)
        for p, look in lent or []:
            pb = look["pbrMetallicRoughness"]
            tri = p[5]
            if far:
                tri, _ = thin(p[2], tri, max(200, int(len(tri) * 0.35)), most=0.02)
            f.add(p[0], f.material(p[0], pb.get("baseColorFactor", [0.4, 0.4, 0.4])[:3], pb.get("roughnessFactor", 0.5), pb.get("metallicFactor", 0)), p[2], p[3], None, np.asarray(tri))
            total += len(tri)
        return total, f.save(path)

    heavy = sum(len(p[5]) for p in joined.values()) > 20000
    big = write(f"public/cars/{ours}.glb", 0.6 if heavy else 1, 0.0015, 1024)
    small = write(f"public/cars/{ours}_s.glb", 0.16 if heavy else 0.9, 0.012 if heavy else 0.004, 512, True)
    write(f"{OUT}/{theirs}.glb", 1, 0, 1024, heavy)
    # What shows when a door is open: its own dark lining, a little further in.
    lining = File({})
    dark = lining.material("inn", (0.03, 0.03, 0.032), 0.8)
    for s, list_ in swung.items():
        for i, (pos, nor, tri) in enumerate(list_[:1]):
            if len(tri):
                low = pos[tri].mean(axis=1)[:, 1] < e["eye"][1] - 0.22
                if low.any():
                    lining.add(f"{s}_inn", dark, pos - np.sign(pos[:, :1]) * [[0.045, 0, 0]], nor, None, tri[low])
    if not lining.j["nodes"]:
        lining.add("shell_inn", dark, np.array([[0, 0.3, 0], [0, 0.3, 0.01], [0.01, 0.3, 0]]), np.tile([0, 1.0, 0], (3, 1)), None, np.array([[0, 1, 2]]))
    for size in ("", "_s"):
        lining.save(f"public/cars/{ours}_in{size}.glb")
    print(f"PASS {ours}: desktop {big[0]} in {big[1]:.2f} MB, phone {small[0]} in {small[1]:.2f} MB, door {e.get('hinge', {}).get('FL', '-')}, driver at {[round(x, 2) for x in e['eye']]}, roof {e['bb'][4]:.2f}")


def main():
    os.makedirs(OUT, exist_ok=True)
    for ours, what in RACING.items():
        if len(sys.argv) < 3 or ours in sys.argv[2:]:
            car(sys.argv[1], ours, *what)


if __name__ == "__main__":
    main()
