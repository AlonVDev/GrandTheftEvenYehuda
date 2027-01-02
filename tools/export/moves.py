"""How people hit, give way, duck, fall and run: White City's recordings (CMU Graphics Lab Motion Capture Database, free for any use) into public/people/moves.bin.
usage: python3 tools/export/moves.py <white-city folder>
One small file for everybody, because all bodies have the same 16 bones. Turns only; the height of the hips is worked out twice, for the man's and the woman's
skeleton of our own files, so that the soles are on the ground for both. Layout: uint32 length of the JSON, the JSON, int16 numbers."""
import base64
import json
import struct
import sys

import numpy as np

BONES = ["hips", "spine", "chest", "head", "uL", "fL", "hL", "uR", "fR", "hR", "tL", "sL", "oL", "tR", "sR", "oR"]
PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
TURNED = [j for j in range(16) if j not in (6, 9)]
# Blows, what they do to the one they meet, and what one does against them.
FIGHT = ("guard jab1 jab2 jab3 cross1 cross2 cross3 hookL hookR hookL2 upR upL over bodyR bodyL bodyL2 teep frontL roundM roundL lowR lowL side kneeR flyk "
         "upR2 bodyR2 elbR elbL frontH roundH sideL back kneeL push sweep kstep parry "
         "slipL slipR duck hopB block blockhit hHead hHeadL hHeadR hUp hBody hRib hLeg hBack hFwd daze dnF").split()
GROUND = ("fallB", "getupB", "getupF")
# The middle of three paces; walk and full sprint are in each person's own file. Recordings of different people: see docs/people.md.
JOGS = "P1 M01 M02 M04 M05 M07 M09 M10 M11 M12 F01 F02 F05 F06 F07 F09 F10 F12 F14".split()
RIGS = {"man": "public/people/player_s.glb", "woman": "public/people/walk_F02_s.glb"}
STEPS = 24
# The recorded crouch only bends the knees a little. Ducked behind a wall one goes deeper: metres, and degrees the trunk leans further.
DEEPER, BENT = 0.19, 12


def table(path, start="{"):
    text = open(path).read()
    return json.loads(text[text.index(start): text.rindex("}") + 1])


def skeleton(path):
    data = open(path, "rb").read()
    doc = json.loads(data[20: 20 + struct.unpack_from("<I", data, 12)[0]])
    at = {n["name"]: np.array(n.get("translation", [0, 0, 0])) for n in doc["nodes"] if n.get("name") in BONES}
    return np.array([at[b] for b in BONES])


def turned(q, v):
    """Vectors v turned by quaternions q."""
    t = 2 * np.cross(q[:, :3], np.broadcast_to(v, (len(q), 3)))
    return v + q[:, 3:] * t + np.cross(q[:, :3], t)


def times(a, b):
    x, y, z, w = np.moveaxis(a, -1, 0)
    X, Y, Z, W = np.moveaxis(b, -1, 0)
    return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)


def lowest(q, off):
    """Height of the lowest point of the body over its hips, frame by frame: heels, toes, knees, hands, elbows, back and head."""
    place, way, low = [np.zeros((len(q), 3))], [q[:, 0]], []
    for j in range(1, 16):
        p = PARENT[j]
        place.append(place[p] + turned(way[p], off[j]))
        way.append(times(way[p], q[:, j]))
    ankle = -(off[0][1] + off[10][1] + off[11][1] + off[12][1])
    for j in (12, 15):
        low += [place[j][:, 1] + turned(way[j], np.array([0, ankle, z]))[:, 1] for z in (-0.055, 0.15)]
    low += [place[j][:, 1] - r for j, r in ((11, 0.055), (14, 0.055), (5, 0.045), (8, 0.045), (6, 0.05), (9, 0.05), (3, 0.06), (2, 0.1), (1, 0.09), (0, 0.09))]
    return np.min(low, 0)


def between(a, b):
    """The shortest turn from ways a to ways b."""
    a, b = (v / np.linalg.norm(v, axis=1, keepdims=True) for v in (a, b))
    q = np.concatenate([np.cross(a, b), 1 + np.sum(a * b, 1, keepdims=True)], 1)
    return q / np.linalg.norm(q, axis=1, keepdims=True)


def deeper(q, off, down, lean):
    """Hips lower and trunk further forward, with both feet left where they are: thigh and shin find the new knee."""
    q, back = q.copy(), lambda a: a * [-1, -1, -1, 1]
    for t, s, o in ((10, 11, 12), (13, 14, 15)):
        hip = turned(q[:, 0], off[t])
        thigh = times(q[:, 0], q[:, t])
        shin = times(thigh, q[:, s])
        foot = times(shin, q[:, o])
        knee = hip + turned(thigh, off[s])
        ankle = knee + turned(shin, off[o])
        new = hip - [0, down, 0]
        way = ankle - new
        r = np.linalg.norm(way, axis=1, keepdims=True)
        way = way / r
        a, b = np.linalg.norm(off[s]), np.linalg.norm(off[o])
        r = np.minimum(r, (a + b) * 0.998)
        along = (a * a - b * b + r * r) / (2 * r)
        out = knee - hip + [0, 0, 0.02]
        out = out - np.sum(out * way, 1, keepdims=True) * way
        bent = new + way * along + out / np.linalg.norm(out, axis=1, keepdims=True) * np.sqrt(np.maximum(0, a * a - along ** 2))
        thigh = times(between(knee - hip, bent - new), thigh)
        shin = times(between(ankle - knee, new + way * r - bent), shin)
        q[:, t], q[:, s], q[:, o] = times(back(q[:, 0]), thigh), times(back(thigh), shin), times(back(shin), foot)
    for j, k in ((1, 0.5), (2, 0.5), (3, -0.8)):
        w = np.radians(lean * k) / 2
        q[:, j] = times(np.array([[np.sin(w), 0, 0, np.cos(w)]]), q[:, j])
    return q


def lying(q):
    """Which way the head points from the hips, seen from above: radians from forward to the left."""
    x, _, z = turned(q[None, 0], np.array([0, 1.0, 0]))[0]
    return np.arctan2(x, z)


def spun(q, a):
    """The whole body turned on the spot by the angles a."""
    q, n = q.copy(), np.zeros(len(q))
    q[:, 0] = times(np.stack([n, np.sin(a / 2), n, np.cos(a / 2)], 1), q[:, 0])
    return q


def sampled(a, t):
    """Rows of a at the shares t of its length."""
    x = np.clip(t, 0, 1) * (len(a) - 1)
    i = np.minimum(x.astype(int), len(a) - 2)
    u = (x - i).reshape((-1,) + (1,) * (a.ndim - 1))
    b = np.where(np.sum(a[i] * a[i + 1], -1, keepdims=True) < 0, -a[i + 1], a[i + 1]) if a.ndim == 3 else a[i + 1]
    out = a[i] * (1 - u) + b * u
    return out / np.linalg.norm(out, axis=-1, keepdims=True) if a.ndim == 3 else out


def full(raw, n):
    q = np.zeros((n, 16, 4))
    q[:, :, 3] = 1
    q[:, TURNED, :3] = raw
    q[:, TURNED, 3] = np.sqrt(np.maximum(0, 1 - (raw ** 2).sum(2)))
    return q


def main(wc):
    rigs = {k: skeleton(p) for k, p in RIGS.items()}
    old = table(f"{wc}/tools/mocap/bones.json")
    was = np.array([old[b] if b in old else np.array(old[b.replace("R", "L")]) * [-1, 1, 1] for b in BONES], float)
    was = np.array([was[i] - (was[p] if p >= 0 else 0) for i, p in enumerate(PARENT)])
    fights, moves, gaits = table(f"{wc}/src/ext/fightclips.js"), table(f"{wc}/src/ext/moves.js"), table(f"{wc}/src/ext/gaits.js")
    clips = []

    def add(name, q, path, seconds, loop=False, flat=False, **more):
        """path: hips against their place when standing (left, up, forward). flat: some part of the body always touches the ground."""
        hips, far = [], 0
        for off in rigs.values():
            # Above the ground as far as in the recording, which was made for a slightly different body.
            above = 0 if flat else np.maximum(0, path[:, 1] + was[0][1] + lowest(q, was))
            hips.append(above - lowest(q, off) - off[0][1])
            far = max(far, np.abs(hips[-1] - path[:, 1]).max())
        q = np.where(q[..., 3:] < 0, -q, q)
        rows = np.concatenate([np.round(q[:, TURNED, :3] * 32767).reshape(len(q), -1), np.round(np.stack([path[:, 0], hips[0], hips[1], path[:, 2]], 1) * 10000)], 1)
        clips.append(({"name": name, "n": len(q), "T": round(float(seconds), 3), **({"loop": 1} if loop else {}), **more}, rows.astype("<i2")))
        return far

    off, ends = {}, {}
    for k in FIGHT:
        c = fights[k]
        raw = np.frombuffer(base64.b64decode(c["q"]), np.int16).reshape(c["n"], 45)
        more = {"c": c["c"], **({"limb": c["l"], "at": c["p"]} if "l" in c else {})}
        q = full(raw[:, :42].reshape(-1, 14, 3) / 32767, c["n"])
        if k == "dnF":
            # In the last fifth of a second the recording twists to the side; here one falls the way one was pushed.
            t = np.clip((np.linspace(0, c["T"], len(q)) - 0.52) / 0.2, 0, 1)
            q = spun(q, -lying(q[-1]) * t * t * (3 - 2 * t))
        ends[k] = q[-1]
        off[k] = add(k, q, raw[:, 42:] / 1e4, c["T"], flat=k == "dnF", loop=k in ("guard", "daze"), **more)
    for k in (*GROUND, "crouch"):
        c = moves[k]
        q = np.frombuffer(base64.b64decode(c["q"]), np.int16).reshape(-1, 16, 4) / 32767
        q = q / np.linalg.norm(q, axis=2, keepdims=True)
        path = np.stack([c["x"], c["h"], c["z"]], 1)
        if k == "crouch":
            q, path = np.concatenate([q, q[:1]]), np.concatenate([path, path[:1]])
            q = deeper(q, was, DEEPER, BENT)
            off[k] = add(k, q, path, c["per"], loop=True, flat=True, dist=c["dist"])
        else:
            ends[k] = q[-1]
            # One gets up from where one lies, so the get-up is turned until both heads point the same way.
            fell = {"getupB": "fallB", "getupF": "dnF"}.get(k)
            off[k] = add(k, q, path, c["per"], flat=True, **({"yaw": round(float(lying(ends[fell]) - lying(q[0])), 3)} if fell else {}))
    for k in JOGS:
        c = gaits[k][1]
        n = len(c["h"])
        q = full(np.frombuffer(base64.b64decode(c["q"]), np.int16).reshape(n, 14, 3) / 32767, n)
        path = np.stack([np.zeros(n), np.array(c["h"]) / 1e4, np.zeros(n)], 1)
        t = np.linspace(0, 1, STEPS + 1)
        off["jog"] = add(f"jog_{k}", sampled(np.concatenate([q, q[:1]]), t), sampled(np.concatenate([path, path[:1]]), t), 1, loop=True, dist=round(c["dist"], 3))
    head, at = [], 0
    for h, rows in clips:
        head.append({**h, "from": at})
        at += rows.size
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data = struct.pack("<I", len(text)) + text + b"".join(rows.tobytes() for _, rows in clips)
    worst = max(off, key=off.get)
    good = len(data) < 250_000 and not any(np.isnan(r).any() for _, r in clips)
    open("public/people/moves.bin", "wb").write(data)
    print(f"{'PASS' if good else 'FAIL'} public/people/moves.bin {len(data) / 1000:.0f} kB, {len(clips)} moves; hips put up to {off[worst] * 100:.0f} cm elsewhere for our bodies ({worst}); crouch {off['crouch'] * 100:.0f} cm")
    return good


if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1]) else 1)
