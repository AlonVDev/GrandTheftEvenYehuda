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
# Lamp dishes that came out flat against their glass are pressed back into a bowl: this many metres deep.
BOWL = {"micra": 0.05}
# They are also this much smaller, or a small car looks as if it wears goggles.
SMALLER = 0.84
KIND = {5120: "i1", 5121: "u1", 5123: "<u2", 5125: "<u4", 5122: "<i2", 5126: "<f4"}


def places(path):
    """The bytes of a model file, its text, and a function that gives the numbers of an accessor in place."""
    b = bytearray(open(path, "rb").read())
    n = struct.unpack("<I", b[12:16])[0]
    j, start = json.loads(b[20 : 20 + n]), 28 + n

    def rows(i):
        a = j["accessors"][i]
        wide = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        v, t = j["bufferViews"][a["bufferView"]], np.dtype(KIND[a["componentType"]])
        return np.ndarray((a["count"], wide), t, b, start + v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", t.itemsize * wide), t.itemsize)), t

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


def turned(mid, wide, height, bottom, around, fine):
    """A round lamp as rings round `mid`: points, colour and light channel (CHANNEL in src/render/carlook.ts), and triangles. `height` is the slope of the glass."""
    # Rim, daylight ring, dish and bulb: how far out, and how deep under the glass (the bulb: how far above the bottom).
    rim, day = ([(1, 4), (0.97, 0), (0.9, 0), (0.885, 6)], [(0.885, 6), (0.86, 3), (0.8, 3), (0.78, 8)]) if fine else ([(1, 4), (0.885, 3)], [(0.885, 3), (0.78, 8)])
    dish, bulb = ([0.78, 0.62, 0.4, 0.2, 0], [(0.17, 0), (0.17, 16), (0.14, 22), (0, 24)]) if fine else ([0.78, 0.4, 0], [(0.17, 0), (0, 24)])
    turn = np.arange(around) * 2 * np.pi / around
    circle, pos, look, tri = np.c_[np.cos(turn), np.sin(turn)], [], [], []
    for which, (rings, color, channel) in enumerate([(rim, 156, 0), (day, 192, 3), ([(r, 0) for r in dish], 156, 10), (bulb, 156, 0)]):
        for k, (r, mm) in enumerate(rings):
            at = mid + circle * r * wide
            part = (r / 0.78) ** 2
            z = height(at) - mm / 1000 if which < 2 else (height(at) - 0.008) * part + bottom * (1 - part) if which == 2 else np.full(around, bottom + mm / 1000)
            first = len(pos) * around
            pos.append(np.c_[at, z])
            look += [(color, channel)] * around
            if k + 1 < len(rings):
                one, two = np.arange(around), (np.arange(around) + 1) % around
                tri.append(np.c_[one, two, two + around] + first)
                if rings[k + 1][0]:
                    tri.append(np.c_[one, two + around, one + around] + first)
    return np.concatenate(pos), np.array(look), np.concatenate(tri)


def bowl(path, car):
    """Put a deep round lamp in the place of each front lamp that came out flat. The file keeps its size: the points and triangles of the old lamp are used again. Returns how many lamps."""
    if car not in BOWL:
        return 0
    b, j, rows = places(path)
    done, found = set(), 0
    of = {k: [(n, p) for n in j["nodes"] if n.get("name", "").removeprefix("far_").startswith(k) and "mesh" in n for p in j["meshes"][n["mesh"]]["primitives"]] for k in ("glass_xlens", "body_lampx")}
    whole = lambda n, i: rows(i)[0].astype(float) * n.get("scale", [1, 1, 1]) + n.get("translation", [0, 0, 0])
    glass = np.concatenate([whole(n, p["attributes"]["POSITION"]) for n, p in of["glass_xlens"]])
    for n, p in of["body_lampx"]:
        i = p["attributes"]["POSITION"]
        if i in done:
            continue
        done.add(i)
        (pos, t), (nor, nt), at = rows(i), rows(p["attributes"]["NORMAL"]), whole(n, i)
        color, uv, tri = rows(p["attributes"]["COLOR_0"])[0], rows(p["attributes"]["TEXCOORD_0"])[0], rows(p["indices"])[0].reshape(-1, 3)
        for side in (1, -1):
            here = (at[:, 0] * side > 0) & (at[:, 2] > 0)
            old, black = np.flatnonzero(here & np.isin(color[:, 0], (156, 192))), here & (color[:, 0] == 1)
            shades = {c: color[old[color[old, 0] == c][0]].copy() for c in (156, 192)}
            lens = glass[(glass[:, 0] * side > 0) & (glass[:, 2] > 0)]
            lo, hi = at[old, :2].min(0), at[old, :2].max(0)
            mid, wide, fine = (lo + hi) / 2, (hi[0] - lo[0]) / 2 * SMALLER, len(old) >= 17 * 24
            edge = at[old[np.linalg.norm(at[old, :2] - (lo + hi) / 2, axis=1) > (hi[0] - lo[0]) * 0.42]]
            slope = np.linalg.lstsq(np.c_[edge[:, :2] - mid, np.ones(len(edge))], edge[:, 2], rcond=None)[0]
            flat = lambda q: (q - mid) @ slope[:2] + slope[2]
            turn = np.linspace(0, 2 * np.pi, 40)
            ring = mid + np.c_[np.cos(turn), np.sin(turn)] * wide
            slope[2] -= np.max(flat(ring) - np.nan_to_num(LinearNDInterpolator(lens[:, :2], lens[:, 2])(ring), nan=9)) + BEHIND
            bottom = slope[2] - BOWL[car]
            new, look, faces = turned(mid, wide, flat, bottom, 24 if fine else 11, fine)
            # The old lamp's triangles, and after them the black ones that the new lamp hides.
            hidden = black[tri].all(1) & (np.linalg.norm(at[tri][:, :, :2] - mid, axis=2).max(1) < wide * 0.97)
            spare = np.concatenate([np.flatnonzero(np.isin(tri, old).any(1)), np.flatnonzero(hidden)])
            if len(new) > len(old) or len(faces) > len(spare):
                raise SystemExit(f"FAIL bowl {car}: {len(new)} points and {len(faces)} triangles for {len(old)} and {len(spare)}")
            mine = old[: len(new)]
            at[mine] = new
            color[mine] = [shades[c] for c, _ in look]
            uv[mine, 0] = look[:, 1] * 4096 + 2048
            tri[spare] = old[0]
            tri[spare[: len(faces)]] = mine[faces]
            way = np.zeros_like(new)
            for k in range(3):
                np.add.at(way, faces[:, k], np.cross(new[faces[:, 1]] - new[faces[:, 0]], new[faces[:, 2]] - new[faces[:, 0]]))
            way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-12)
            middle = np.linalg.norm(new[:, :2] - mid, axis=1) < 1e-6
            way[middle] = (0, 0, 1)
            nor[mine, :3] = np.round(way * (127 if nt.itemsize == 1 else 32767)) if nt.kind == "i" else way
            # Every black triangle that reaches over the lamp goes behind it.
            mix = np.array([(u, v, 8 - u - v) for u in range(9) for v in range(9 - u)]) / 8
            dark = tri[black[tri].all(1)].astype(int)
            over = np.linalg.norm(np.einsum("sv,tvk->tsk", mix, at[dark][:, :, :2]) - mid, axis=2).min(1) < wide * 0.97
            low = np.unique(dark[over])
            at[low, 2] = np.minimum(at[low, 2], bottom - 0.015)
            found += 1
        back = (at - n.get("translation", [0, 0, 0])) / n.get("scale", [1, 1, 1])
        pos[:] = np.clip(np.round(back), -32767, 32767).astype(t) if t.kind == "i" else back.astype(t)
    open(path, "wb").write(b)
    return found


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
