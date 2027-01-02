"""White City people as standard rigged GLBs with idle, walk and run, in three levels of detail that share their points and pictures:
person (close, desktop only), person_mid and person_far. Each point also says what is alive about it (`_LIVE`, four signed bytes): on skin the way
of an eyelid and the share of the lower jaw, on hair the way a lock grows and how freely it hangs, on clothes how loose they are.
The player: tools/export/person.py <white-city> P1. People in the streets: tools/export/person.py <white-city> walk M07 F02 ...
(the list is WALKERS in src/main.ts; those after the first eight are only for computers: computer instead of walk)."""
import base64
import io
import json
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from face import LID, calm_lips, fine_face, hang_on, jaw, under_cloth
from glb import FLOAT, I8, I16, U8, U16, U32, Glb
from thin import thin

BONES = ["hips", "spine", "chest", "head", "uL", "fL", "hL", "uR", "fR", "hR", "tL", "sL", "oL", "tR", "sR", "oR", "eL", "eR"]
PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14, 3, 3]
# how much of the recorded idle movement each bone keeps, so a standing person stays calm
IDLE = [0.12] + [0.45] * 3 + [0.3] * 6 + [0.12] * 6
# triangles of a simple head
HEAD = 1900
STRIDE_MPS = {"walk": 2.1, "run": 5.8}


# Triangles of hair up close.
HAIR = 21000
# Triangles of the middle and the far level; of the hair a share of the locks.
MID = {"head": HEAD, "body": 0.8, "hair": 1}
FAR = {"head": 420, "body": 900, "hair": 0.34}
# Metres in one unit of the stored points (the bones undo it), and how often the clothes' picture fits into the stored place in it.
UNIT, PARTS = 2.0, 4.0


# White City's people.py: what it says about eyes, freckles and age (years; everybody is an adult). Linear colours.
IRIS = {"brown": [0.13, 0.055, 0.022], "hazel": [0.17, 0.11, 0.035], "blue": [0.12, 0.21, 0.30], "green": [0.13, 0.17, 0.07]}
EYES = {"M13": "hazel", "F07": "blue", "F10": "green", "F14": "hazel"}
FRECKLES = {"M13": 0.8, "F01": 0.3, "F07": 0.4, "F14": 0.6}
AGE = {"M03": 72, "M06": 60, "M10": 58, "M14": 64, "F05": 70, "F08": 56, "F13": 60}


def read(wc, name, light):
    src = json.load(open(f"{wc}/www/rb/{name}{'_l' if light else ''}.json"))
    M, buf = src["meta"], base64.b64decode(src["bin"])
    V, o, big = M["V"], M["offs"], np.uint32 if M["i32"] else np.uint16
    A = lambda t, k, n: np.frombuffer(buf, t, n, o[k])
    pos = A(np.uint16, 0, V * 3).reshape(V, 3) / 65535 * (np.array(M["pmax"]) - M["pmin"]) + M["pmin"]
    nrm = np.zeros((V, 4), np.int8)
    nrm[:, :3] = A(np.int8, 1, V * 4).reshape(V, 4)[:, :3]
    uv = A(np.uint16, 2, V * 2).reshape(V, 2) / 65535 * (np.array(M["umax"]) - M["umin"]) + M["umin"]
    uv[:, 1] = 1 - uv[:, 1]
    skin, weight, idx = A(np.uint8, 3, V * 4).reshape(V, 4).copy(), A(np.uint8, 4, V * 4).reshape(V, 4).copy(), A(big, 9, M["I"]).astype(np.int64)
    parts = {k: np.concatenate([idx[s:s + n] for s, n, m in M["groups"] if M["mats"][m] == k]).reshape(-1, 3) for k in M["mats"]}
    # White City's own simpler clothes and hair: chosen with care there, the widest locks and no holes.
    few = np.frombuffer(base64.b64decode(src["far"]["i"]), big).astype(np.int64)
    simple = {k: np.concatenate([few[s:s + n] for s, n, m in src["far"]["g"] if M["mats"][m] == k] or [few[:0]]).reshape(-1, 3) for k in M["mats"]}
    low_eye = M["J"]["eL"][1] - 0.06  # of glasses it keeps only scraps: those come from the full person
    simple["body"] = np.concatenate([simple["body"][pos[simple["body"]][:, :, 1].min(1) <= low_eye], parts["body"][pos[parts["body"]][:, :, 1].min(1) > low_eye]])
    simple["head"], simple["opacity"] = parts["head"], parts["opacity"]
    live = np.zeros((V, 4))
    lids, way = A(big, 7, M["nb"]).astype(np.int64), A(np.int16, 8, M["nb"] * 3).reshape(-1, 3) * M["ms"]
    live[:] = A(np.int8, 10, V * 4).reshape(V, 4) / 127
    face = np.unique(parts["head"])
    live[face] = 0
    live[lids, :3] = way / LID
    low, mouth = jaw(pos, nrm[:, :3] / 127, parts["head"], M["J"]["eL"])
    live[face, 3] = low[face]
    # The picture's x says which piece of clothes a triangle is: 1 top, 2 trousers.
    piece = np.floor(uv[parts["body"]][:, :, 0].mean(1))
    shirt, trousers, chin = parts["body"][piece == 1], parts["body"][piece == 2], M["J"]["eL"][1] - 0.14
    arm = (weight * ((skin >= 4) & (skin <= 9))).sum(1) > 25
    if len(trousers):
        hang_on(pos, skin, weight, shirt, trousers)
    else:
        legs = parts["head"][~arm[parts["head"]].any(1) & (pos[parts["head"]][:, :, 1].max(1) < M["J"]["eL"][1] - 0.7)]
        hang_on(pos, skin, weight, shirt, legs, 0.05, 0.16)
    trunk = ((weight * (skin <= 2)).sum(1) > 150) & ~arm & (pos[:, 1] < M["J"]["eL"][1] - 0.42)
    gone = under_cloth(pos, nrm[:, :3] / 127, parts["head"], np.concatenate([shirt, trousers]), chin, arm, trunk)
    gone |= under_cloth(pos, nrm[:, :3] / 127, parts["head"][~arm[parts["head"]].any(1)], shirt, chin, arm, trunk, 0.016, 0.04)
    gone |= under_cloth(pos, nrm[:, :3] / 127, trousers, shirt, chin, arm, trunk, 0.018, 0.04, 0.05)
    if len(trousers):
        # Nothing of hips and legs is ever seen between the belt and the hem, and it would come through the cloth when a knee goes up.
        hem, belt = pos[trousers][:, :, 1].min(), np.percentile(pos[trousers][:, :, 1], 99)
        leg = (weight * np.isin(skin, (0, 10, 11, 13, 14))).sum(1) > 127
        gone[np.unique(parts["head"])] |= (leg & ~arm & (pos[:, 1] > max(hem, 0) + 0.04) & (pos[:, 1] < belt - 0.01))[np.unique(parts["head"])]
    for some in (parts, simple):
        for k in ("head", "body"):
            some[k] = some[k][~gone[some[k]].all(1)]
    if name[0] == "P":
        calm_lips(pos, mouth, parts["head"])
    if AGE.get(name, 30) < 50:
        fine_face(pos, mouth, M["J"]["eL"], parts["head"], name[0] == "F")
    return M, pos, nrm, uv, skin, weight, np.round(np.clip(live, -1, 1) * 127).astype(np.int8), parts, simple, mouth


def fewer(pos, uv, M, parts, goal, glasses):
    """A simpler person from the same points: the face keeps its points longest, glasses stay whole, hair loses whole locks."""
    eye, out = M["J"]["eL"], {}
    for k, t in parts.items():
        g = goal.get(k, 1)
        if k == "head":
            mid = pos[t].mean(1)
            face = (mid[:, 2] > eye[2] - 0.005) & (mid[:, 1] > eye[1] - 0.085) & (mid[:, 1] < eye[1] + 0.03)
            keep = t[face] if g > 1000 else thin(pos, t[face], g // 2, uv * 0.2)[0]
            t = np.concatenate([keep, thin(pos, t[~face], max(g // 2, g - len(keep)), uv * (0.7 if g > 1000 else 0.2))[0]])
        elif k == "body":
            low = eye[1] - 0.06
            high = pos[t][:, :, 1].min(1) > low
            rest = t[~high]
            t = np.concatenate([thin(pos, rest, int(g if g > 1 else g * len(rest)), uv * (0.7 if g <= 1 else 0.2))[0], t[high] if glasses else t[:0]])
        elif k == "hair" and g < 1:
            lock = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (len(pos),) * 2), directed=False)[1][t[:, 0]]
            names = np.unique(lock)
            t = t[np.isin(lock, names[np.random.default_rng(1).random(len(names)) < g])]
        elif k == "opacity" and goal is FAR:
            continue
        out[k] = t
    return out


def person(wc, name, kind, out):
    """kind: "" for computers, "_m" for strong phones and tablets, "_s" for light phones and for everybody in the street on both."""
    phone, light = kind == "_s", kind != ""
    if name in ("M08", "C1", "C2", "C3"):  # M08 has the face of a real person; the others are police
        sys.exit(f"FAIL {name} is not for the streets")
    M, pos, nrm, uv, skin, weight, live, parts, simple, mouth = read(wc, name, light)
    # The densest hair has more locks than one can see.
    hair = {"hair": parts["hair"]} if "hair" in parts else {}
    levels = [] if phone else [("person", parts | fewer(pos, uv, M, hair, {"hair": min(1, HAIR / len(hair["hair"]))} if hair else {}, True))]
    levels.append(("person_mid", fewer(pos, uv, M, simple, MID, True)))
    levels.append(("person_far", fewer(pos, uv, M, levels[-1][1], FAR, False)))
    # Only the points somebody uses.
    used, back = np.unique(np.concatenate([t.ravel() for _, l in levels for t in l.values()]), return_inverse=True)
    place = np.zeros(len(pos), np.int64)
    place[used] = np.arange(len(used))
    pos, nrm, uv, skin, weight, live = pos[used], nrm[used], uv[used], skin[used], weight[used], live[used]

    g = Glb()
    q = np.zeros((len(pos), 4), np.int16)
    q[:, :3] = np.round(pos / UNIT * 32767)
    attrs = {
        "POSITION": g._acc(q, I16, "VEC3", True, minmax=(q[:, :3].min(0).tolist(), q[:, :3].max(0).tolist())),
        "NORMAL": g._acc(nrm, I8, "VEC3", True), "TEXCOORD_0": g._acc(np.round(np.clip(uv / PARTS, 0, 1) * 65535).astype(np.uint16), U16, "VEC2", True),
        "JOINTS_0": g._acc(skin, U8, "VEC4"), "WEIGHTS_0": g._acc(weight, U8, "VEC4", True), "_LIVE": g._acc(live, I8, "VEC4", True),
    }

    half = 2 if phone else 1

    def picture(im, size, q):
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").resize((size // half, size // half), Image.LANCZOS)
        b = io.BytesIO()
        im.save(b, "WEBP", quality=q, method=6)
        g.views.append({"buffer": 0, "byteOffset": len(g.bin), "byteLength": b.tell()})
        g.bin += b.getvalue() + b"\0" * (-b.tell() % 4)
        g.images.append({"bufferView": len(g.views) - 1, "mimeType": "image/webp"})
        g.textures.append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(g.images) - 1}}})
        return len(g.textures) - 1

    rb = f"{wc}/www/rb"
    fine = f"{rb}/hd/{name}" if not light and os.path.exists(f"{rb}/hd/{name}_head.jpg") else f"{rb}/{name}"

    def relief(part, size, q):
        """The bumps, with how rough the surface is in the blue that a shader can work out by itself."""
        n, r = Image.open(f"{fine}_{part}_n.jpg").convert("RGB"), Image.open(f"{fine}_{part}_r.jpg").convert("L")
        n = np.asarray(n.resize((size, size), Image.LANCZOS)).copy()
        n[:, :, 2] = np.asarray(r.resize((size, size), Image.LANCZOS))
        return picture(Image.fromarray(n), size, q)

    tex = {k: picture(Image.open(f"{fine}_{k}.jpg"), s, 86) for k, s in (("body", 1024), ("head", 2048 if "/hd/" in fine else 1024))}
    tex |= {"body_n": relief("body", 1024, 88), "head_n": relief("head", 1024 if "/hd/" in fine else 512, 88)}
    tex["opacity"] = picture(Image.open(f"{fine}_opacity.webp"), 512, 88)
    tex["hair"] = picture(Image.open(f"{rb}/strands.webp"), 512, 88)
    for m in M["mats"]:
        cut = m in ("opacity", "hair")
        place_in = {"extensions": {"KHR_texture_transform": {"scale": [PARTS, PARTS]}}}
        d = {"name": m, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": tex[m]} | place_in, "metallicFactor": 0, "roughnessFactor": 0.62 if cut else 0.8}}
        if cut:
            d |= {"alphaMode": "MASK", "alphaCutoff": 0.36}
        else:
            d["normalTexture"] = {"index": tex[m + "_n"]} | place_in
        if m == "hair":
            d["pbrMetallicRoughness"]["baseColorFactor"] = [min(1, c / 0.45) for c in M["hc"]] + [1]
        g.materials.append(d)

    # skeleton: every bone starts unrotated, so a bone's place is its joint minus its parent's
    J = {**M["J"]}
    joint = np.array([J[b] for b in BONES], float)
    for i, b in enumerate(BONES):
        p = PARENT[i]
        g.nodes.append({"name": b, "translation": (joint[i] - (joint[p] if p >= 0 else 0)).round(5).tolist(), "children": [k for k, q in enumerate(PARENT) if q == i]})
        if not g.nodes[-1]["children"]:
            del g.nodes[-1]["children"]
    inv = np.tile(np.eye(4, dtype=np.float32).T.flatten(), (len(BONES), 1))
    inv[:, [0, 5, 10]] = UNIT
    inv[:, 12:15] = -joint
    ibm = g._acc(inv.astype(np.float32), FLOAT, "MAT4", target=None)
    for mesh, level in levels:
        prims = [{"attributes": attrs, "indices": g._acc(place[t].ravel().astype(np.uint16 if len(pos) < 65536 else np.uint32), U16 if len(pos) < 65536 else U32, "SCALAR", target=34963), "material": M["mats"].index(k)} for k, t in level.items() if len(t)]
        g.meshes.append({"name": mesh, "primitives": prims})
        g.nodes.append({"name": mesh, "mesh": len(g.meshes) - 1, "skin": 0})

    # movements
    text = open(f"{wc}/src/ext/gaits.js").read()
    gaits = json.loads(text[text.index("{"): text.rindex("}") + 1])[name]
    t2 = open(f"{wc}/src/ext/mocap.js").read()
    mocap = json.loads(t2[t2.index("{"): t2.rindex("}") + 1])
    anims = []

    def animation(label, times, quats, hips):
        ti = g._acc(np.array(times, np.float32), FLOAT, "SCALAR", target=None, minmax=([times[0]], [times[-1]]))
        ch, sm = [], []
        for b in range(16):
            sm.append({"input": ti, "output": g._acc(quats[:, b].astype(np.float32), FLOAT, "VEC4", target=None), "interpolation": "LINEAR"})
            ch.append({"sampler": len(sm) - 1, "target": {"node": b, "path": "rotation"}})
        sm.append({"input": ti, "output": g._acc(hips.astype(np.float32), FLOAT, "VEC3", target=None), "interpolation": "LINEAR"})
        ch.append({"sampler": len(sm) - 1, "target": {"node": 0, "path": "translation"}})
        anims.append({"name": label, "channels": ch, "samplers": sm})

    def closed(a):
        return np.concatenate([a, a[:1]])

    for label, c in (("walk", gaits[0]), ("run", gaits[2])):
        n = len(c["h"])
        q = np.frombuffer(base64.b64decode(c["q"]), np.int16).reshape(n, 14, 3) / 32767
        full = np.zeros((n, 16, 4))
        full[:, :, 3] = 1
        cols = [j for j in range(16) if j not in (6, 9)]
        full[:, cols, :3] = q
        full[:, cols, 3] = np.sqrt(np.maximum(0, 1 - (q ** 2).sum(2)))
        hip = np.tile(joint[0], (n, 1))
        hip[:, 1] += np.array(c["h"]) / 1e4
        dur = c["dist"] / STRIDE_MPS[label]
        animation(label, [dur * k / n for k in range(n + 1)], closed(full), closed(hip))
    c = mocap["idle"]
    n = len(c["h"])
    q = np.frombuffer(base64.b64decode(c["q"]), np.int16).reshape(n, 16, 4) / 32767
    q = q * np.sign(q[:, :, 3:4] + 1e-9)
    k = np.array(IDLE)[None, :, None]
    q = q * k + np.array([0, 0, 0, 1]) * (1 - k)
    q /= np.linalg.norm(q, axis=2, keepdims=True)
    animation("idle", [c["per"] * i / n for i in range(n + 1)], closed(q), np.tile(joint[0], (n + 1, 1)))

    for v in g.views:
        if v.get("target") is None:
            v.pop("target", None)
    n = len(BONES)
    doc = {"asset": {"version": "2.0", "generator": "tools/export/person.py"}, "extensionsUsed": ["KHR_mesh_quantization", "KHR_texture_transform", "EXT_texture_webp"], "extensionsRequired": ["KHR_mesh_quantization"],
           "scene": 0, "scenes": [{"nodes": [0] + list(range(n, len(g.nodes)))}], "samplers": [{"wrapS": 10497, "wrapT": 10497, "magFilter": 9729, "minFilter": 9987}],
           "images": g.images, "textures": g.textures, "skins": [{"joints": list(range(n)), "inverseBindMatrices": ibm, "skeleton": 0}], "animations": anims,
           "extras": {"walk": STRIDE_MPS["walk"], "run": STRIDE_MPS["run"], "eye": [round(float(v), 4) for v in joint[16]], "mouth": mouth, "iris": IRIS[EYES.get(name, "brown")], "freckles": FRECKLES.get(name, 0.05), "age": AGE.get(name, 30), "woman": name[0] == "F"}}
    size, limit = g.write("public/" + out, doc) / 1e6, {"": 4.5, "_m": 1.5, "_s": 0.5}[kind]
    print(f"{'PASS' if size < limit else 'FAIL'} {out} {size:.2f} MB, {len(pos)} points, triangles " + ", ".join(f"{m[7:] or 'near'} {sum(map(len, l.values()))}" for m, l in levels), flush=True)
    return size < limit


if __name__ == "__main__":
    wc, first, *names = sys.argv[1:]
    jobs = [(wc, n, s, f"people/walk_{n}{s}.glb") for n in names for s in (("", "_s") if first == "walk" else ("",))] if first in ("walk", "computer") else [(wc, first, s, f"people/player{s}.glb") for s in ("", "_m", "_s")]
    with Pool() as pool:
        if not all(pool.starmap(person, jobs, 1)):
            sys.exit(1)
