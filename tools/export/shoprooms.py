"""Where the inside of every shop goes: python3 tools/export/shoprooms.py
Reads the finished tiles (public/world) and the Karaso centre's model, and writes data/facts/shoprooms.json: for every shop sign the middle of its
front at floor level, the way it looks, how wide and high the front is, and how far the room can go to both sides and to the back without leaving
the building. Nothing is known about the real rooms: their size is what fits, at most what such a shop needs (WANT)."""
import glob
import json
import math
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
# Metres wide and deep that a shop of a kind would like to be.
WANT = {"super": (9, 11), "pharm": (8, 9), "deli": (6, 7), "cafe": (6.5, 7), "rest": (6.5, 8), "grill": (6, 7), "pizza": (5.5, 7), "bakery": (6, 7), "bar": (7, 8), "barber": (5.5, 7),
        "laundry": (5, 7), "fashion": (6, 7), "photo": (5, 6), "florist": (5, 6), "books": (6, 7), "chabad": (5, 6), "bank": (7, 7), "clinic": (7, 8)}
# What the category of a sign doesn't say: part of the name -> what the shop really is.
IS = {"לחיות": "pets", "תומיק": "toys", "המעבדה": "tech", "ניצת הדובדבן": "greens", "שוק הרצל": "greens", "פרשייק": "juice", "פלאפל": "falafel", "Starving": "burger", "סושי": "sushi", "אישימוטו": "sushi",
      "ליטל סיסטר": "pizza", "בר הקינוחים": "sweets", "תיקים": "bags"}
TYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def model(path, origin):
    """Triangles of a GLB by surface, in the data frame."""
    d = path.read_bytes()
    n = struct.unpack("<I", d[12:16])[0]
    j, blob, out = json.loads(d[20:20 + n]), d[28 + n:], {}

    def read(i):
        a = j["accessors"][i]
        v, k, t = j["bufferViews"][a["bufferView"]], {"SCALAR": 1, "VEC3": 3}[a["type"]], np.dtype(TYPE[a["componentType"]])
        r = np.ndarray((a["count"], k), t, blob, v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride") or k * t.itemsize, t.itemsize)).astype(float)
        return r / np.iinfo(t).max if a.get("normalized") else r
    for node in j["nodes"]:
        for p in j["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
            at = read(p["attributes"]["POSITION"]) * node.get("scale", 1) + node.get("translation", 0)
            at = np.stack([at[:, 0] + origin[0], origin[1] - at[:, 2], at[:, 1] + origin[2]], -1)
            out.setdefault(node["name"].split("~")[0], []).append(at[read(p["indices"]).astype(int).reshape(-1, 3)])
    return {k: np.concatenate(v) for k, v in out.items()}


def hit(tris, o, d, far):
    """Metres to the first of the triangles along a ray."""
    e1, e2 = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    p = np.cross(d, e2)
    det = (e1 * p).sum(1)
    ok = np.abs(det) > 1e-9
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - tris[:, 0]
    u, q = (s * p).sum(1) * inv, np.cross(s, e1)
    v, t = (q @ d) * inv, (e2 * q).sum(1) * inv
    t = t[ok & (u > -1e-6) & (v > -1e-6) & (u + v < 1 + 1e-6) & (t > 0.02) & (t < far)]
    return float(t.min()) if len(t) else far


def fronts(tris):
    """Every picture of a room in the centre's model: middle at its foot, way it looks, width, height."""
    out, pairs = [], tris.reshape(-1, 2, 3, 3)
    for q in pairs:
        p = q.reshape(-1, 3)
        n = np.cross(q[0, 1] - q[0, 0], q[0, 2] - q[0, 0])
        n, lo, hi = n / np.linalg.norm(n), p.min(0), p.max(0)
        out.append({"at": (lo + hi)[:2] / 2, "n": n[:2], "base": lo[2], "w": math.hypot(*(hi - lo)[:2]), "h": hi[2] - lo[2]})
    return out


def box(reach, want, half):
    """The best room: as near to `want` as the free depth at every step to the side allows. `reach(t)`: metres free behind the front at t."""
    step, best = 0.25, (-1, 0, 0, 0)
    free = {}
    for side in (-1, 1):
        for i in range(int(want[0] / step) + 1):
            free[side * i] = reach(side * i * step)
            if free[side * i] < 1.5:
                break
    lefts, rights = [i for i in range(-60, 1) if all(k in free for k in range(i, 1))], [i for i in range(61) if all(k in free for k in range(i + 1))]
    for a in lefts:
        for b in rights:
            w = (b - a) * step
            if w > want[0] + 1e-6 or -a * step < min(half, 0.4) or b * step < min(half, 0.4) or w < 2.4:
                continue
            d = min(want[1], min(free[k] for k in range(a, b + 1)) - 0.25)
            score = w * d - 0.05 * abs(a + b) - 3 * max(0, half + a * step) - 3 * max(0, half - b * step)
            if d > 2.2 and score > best[0]:
                best = (score, -a * step, b * step, d)
    return best


def main():
    tiles = [json.loads(Path(f).read_text()) for f in sorted(glob.glob(str(ROOT / "public/world/t_*.json")))]
    houses, signs = [b for t in tiles for b in t["buildings"]], [s for t in tiles for s in t["shops"]]
    k = json.loads((ROOT / "data/facts/karaso.json").read_text())
    surf = model(ROOT / "public/landmarks/karaso.glb", k["origin"])
    hull = np.concatenate([v for s, v in surf.items() if s in ("slab", "shop", "glass", "rooms", "paint")])
    flat = np.abs(np.cross(hull[:, 1] - hull[:, 0], hull[:, 2] - hull[:, 0])[:, 2]) < 0.3 * np.linalg.norm(np.cross(hull[:, 1] - hull[:, 0], hull[:, 2] - hull[:, 0]), axis=1)
    hull, rooms, out, left = hull[flat], fronts(surf["rooms"]), [], []
    walls = []
    for b in houses:
        r = [p[:2] for p in b["ring"]]
        turn = sum(a[0] * c[1] - c[0] * a[1] for a, c in zip(r, r[1:] + r[:1]))
        for i, (a, c) in enumerate(zip(r, r[1:] + r[:1])):
            l = math.hypot(c[0] - a[0], c[1] - a[1])
            if l > 2.6 and b["kind"] in ("commercial", "public"):
                u = ((c[0] - a[0]) / l, (c[1] - a[1]) / l)
                walls.append({"b": b, "i": i, "a": a, "l": l, "u": u, "n": (u[1], -u[0]) if turn > 0 else (-u[1], u[0]), "r": r})
    seen = set()
    for s in sorted(signs, key=lambda s: s["z"]):
        what, name = s["category"], s["name"]
        if what in ("sign", "flame", "public") or name in seen:
            continue
        want, kind = WANT[what], next((v for p, v in IS.items() if p in name), what)
        # In the centre: the picture of a room that looks the same way, on the sign's storey, nearest to it.
        near = [q for q in rooms if q["n"] @ (s["nx"], s["ny"]) > 0.9 and 0.5 < s["z"] - q["base"] < 4.6 and math.hypot(*(q["at"] - (s["x"], s["y"]))) < 6.5]
        if near:
            q = min(near, key=lambda q: math.hypot(*(q["at"] - (s["x"], s["y"]))))
            rooms = [o for o in rooms if o is not q]
            n, at, base, w, h = q["n"], q["at"], q["base"], q["w"], min(q["h"], 3.0)
            u = np.array([-n[1], n[0]])

            def reach(t):
                # The model has more than one skin at the front, so the look starts a metre in; what meets nothing has left the building.
                far = [hit(hull, np.array([*(at + u * t - n), base + z]), np.array([-n[0], -n[1], 0]), 20) for z in (0.6, 1.3, 2.1)]
                return 0 if max(far) >= 20 else 1 + min(far)
            fit = box(reach, want, w / 2 + 0.05)
            if fit[0] < 0:  # the model has no walls there to measure: as wide as its front, and a guess for the depth
                fit = (0, w / 2 + 0.05, w / 2 + 0.05, 4.0)
        else:
            def far(q):
                t = min(max((s["x"] - q["a"][0]) * q["u"][0] + (s["y"] - q["a"][1]) * q["u"][1], 0), q["l"])
                return math.hypot(q["a"][0] + q["u"][0] * t - s["x"], q["a"][1] + q["u"][1] * t - s["y"]) + 2 * (1 - q["n"][0] * s["nx"] - q["n"][1] * s["ny"]), t
            q = min(walls, key=lambda q: far(q)[0])
            if far(q)[0] > 9:
                left.append(name)
                print('  far', name, round(far(q)[0], 1))
                continue
            b, t, base = q["b"], far(q)[1], q["b"]["base"]
            # Under the sign there is a shop window already, or the front is cut where the sign is.
            panes = [o for o in b["openings"] if o[0] == q["i"] and o[5] == "shop"]
            pane = min(panes, key=lambda o: abs(o[1] - t)) if panes else None
            w = pane[3] if pane and abs(pane[1] - t) < 5 else min(3.4, q["l"] - 0.6)
            t = pane[1] if pane and abs(pane[1] - t) < 5 else min(max(t, w / 2 + 0.3), q["l"] - w / 2 - 0.3)
            n, at, h = np.array(q["n"]), np.array([q["a"][0] + q["u"][0] * t, q["a"][1] + q["u"][1] * t]), 2.5
            u = np.array([-n[1], n[0]])
            ring = np.array([[[*a, -9], [*c, -9], [*c, 9]] for a, c in zip(q["r"], q["r"][1:] + q["r"][:1])] + [[[*a, -9], [*c, 9], [*a, 9]] for a, c in zip(q["r"], q["r"][1:] + q["r"][:1])], float)

            def reach(t):
                o = at + u * t - n * 0.06
                turns = sum(1 for a, c in zip(q["r"], q["r"][1:] + q["r"][:1]) if (a[1] > o[1]) != (c[1] > o[1]) and o[0] < (c[0] - a[0]) * (o[1] - a[1]) / (c[1] - a[1]) + a[0])
                return hit(ring, np.array([*o, 0.0]), np.array([-n[0], -n[1], 0]), 14) if turns % 2 else 0
            fit = box(reach, want, w / 2 + 0.05)
        if fit[0] < 0:
            left.append(name)
            print('  no room', name, [round(reach(x / 2), 1) for x in range(-6, 7)], round(float(w), 1))
            continue
        seen.add(name)
        # A front wider than its room, at a corner of the building, shows only what stands behind it.
        f0, f1 = max(-w / 2, -fit[1] + 0.05), min(w / 2, fit[2] - 0.05)
        # The door stands in the middle of the front.
        m = (f0 + f1) / 2
        at, f0, f1, fit = at + u * m, f0 - m, f1 - m, (fit[0], fit[1] + m, fit[2] - m, fit[3])
        # Frame: u to the left of who looks at the front, as in src/world/home/plan.ts; metres.
        out.append({"name": name, "kind": kind, "x": round(float(at[0]), 2), "y": round(float(at[1]), 2), "nx": round(float(n[0]), 4), "ny": round(float(n[1]), 4), "base": round(float(base), 2),
                    "f0": round(float(f0), 2), "f1": round(float(f1), 2), "h": round(float(h), 2), "from": round(-fit[1], 2), "to": round(fit[2], 2), "deep": round(fit[3], 2)})
    gone = {n for n in left if n not in seen}
    (ROOT / "data/facts/shoprooms.json").write_text(json.dumps({"note": "Made by tools/export/shoprooms.py; sizes of the rooms are a guess.", "shops": out}, ensure_ascii=False, indent=0) + "\n")
    print(f"{'PASS' if not gone else 'NOTE'} {len(out)} shops have a room" + (f"; no place for: {', '.join(sorted(gone))}" if gone else ""))


main()
