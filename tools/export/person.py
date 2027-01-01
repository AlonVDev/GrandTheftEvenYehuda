"""White City people as standard rigged GLBs with idle, walk and run.
The player: python3 tools/export/person.py <white-city> P1. People in the streets, light: python3 tools/export/person.py <white-city> walk M02 F02 ..."""
import base64
import io
import json
import sys

import numpy as np
from PIL import Image

from glb import FLOAT, I8, U8, U16, Glb
from thin import thin

BONES = ["hips", "spine", "chest", "head", "uL", "fL", "hL", "uR", "fR", "hR", "tL", "sL", "oL", "tR", "sR", "oR", "eL", "eR"]
PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14, 3, 3]
# how much of the recorded idle movement each bone keeps, so a standing person stays calm
IDLE = [0.12] + [0.45] * 3 + [0.3] * 6 + [0.12] * 6
# triangles of a simple head
HEAD = 1900
STRIDE_MPS = {"walk": 2.1, "run": 5.8}


def person(wc, name, phone, out=None, goal=None, light=True):
    if name in ("M08", "C1", "C2", "C3"):  # M08 has the face of a real person; the others are police
        sys.exit(f"FAIL {name} is not for the streets")
    src = json.load(open(f"{wc}/www/rb/{name}_l.json"))
    M, buf = src["meta"], base64.b64decode(src["bin"])
    V, o = M["V"], M["offs"]
    A = lambda t, k, n: np.frombuffer(buf, t, n, o[k])
    pos = A(np.uint16, 0, V * 3).reshape(V, 3) / 65535 * (np.array(M["pmax"]) - M["pmin"]) + M["pmin"]
    nrm = np.zeros((V, 4), np.int8)
    nrm[:, :3] = A(np.int8, 1, V * 4).reshape(V, 4)[:, :3]
    uv = A(np.uint16, 2, V * 2).reshape(V, 2) / 65535 * (np.array(M["umax"]) - M["umin"]) + M["umin"]
    uv[:, 1] = 1 - uv[:, 1]
    skin, weight = A(np.uint8, 3, V * 4).reshape(V, 4).copy(), A(np.uint8, 4, V * 4).reshape(V, 4).copy()
    idx = A(np.uint32 if M["i32"] else np.uint16, 9, M["I"]).astype(np.uint16)
    far = np.frombuffer(base64.b64decode(src["far"]["i"]), np.uint16)
    # White City's simple people have smeared lips and only scraps of their glasses, which belong to the body: both are made anew from the full ones.
    left, groups, glasses = [], [], {}
    for start, n, m in src["far"]["g"]:
        t, full = far[start:start + n].reshape(-1, 3), np.concatenate([idx[a:a + k] for a, k, w in M["groups"] if w == m]).reshape(-1, 3)
        if M["mats"][m] == "head":
            t = full
            if light:  # the face stays as it is, only the skull, ears and mouth get simpler
                mid, eye = pos[full].mean(1), M["J"]["eL"]
                face = (mid[:, 2] > eye[2] - 0.005) & (mid[:, 1] > eye[1] - 0.085) & (mid[:, 1] < eye[1] + 0.03)
                t = np.concatenate([full[face], thin(pos, full[~face].astype(int), max(300, HEAD - int(face.sum())), uv * 0.7)[0]])
                print(name, "face", int(face.sum()), "of", len(t))
        if M["mats"][m] == "body":
            low = M["J"]["eL"][1] - 0.06
            glasses[m], t = full[pos[full][:, :, 1].min(1) > low], t[pos[t][:, :, 1].min(1) <= low]
        groups.append([3 * sum(map(len, left)), 3 * len(t), m])
        left.append(t)
    far, src["far"]["g"] = np.concatenate(left).ravel().astype(np.uint16), groups
    if goal is not None:  # still fewer triangles, each group of one material by itself
        left, groups, tri = [], [], far.reshape(-1, 3)
        for start, n, m in src["far"]["g"]:
            t = tri[start // 3:(start + n) // 3]
            if M["mats"][m] in goal:
                t = thin(pos, t.astype(int), int(goal[M["mats"][m]] * n / 3), uv * 0.7)[0]
            t = np.concatenate([t, glasses.get(m, t[:0])])
            groups.append([3 * sum(map(len, left)), 3 * len(t), m])
            left.append(t)
        far, src["far"]["g"] = np.concatenate(left).ravel().astype(np.uint16), groups
    if phone:  # only the simpler person, without the points nobody uses
        used, far = np.unique(far, return_inverse=True)
        far, pos, nrm, uv, skin, weight = far.astype(np.uint16), pos[used], nrm[used], uv[used], skin[used], weight[used]

    g = Glb()
    g.views[:0] = []
    attrs = {
        "POSITION": g._acc(pos.astype(np.float32), FLOAT, "VEC3", minmax=(pos.min(0).tolist(), pos.max(0).tolist())),
        "NORMAL": g._acc(nrm, I8, "VEC3", True), "TEXCOORD_0": g._acc(uv.astype(np.float32), FLOAT, "VEC2"),
        "JOINTS_0": g._acc(skin, U8, "VEC4"), "WEIGHTS_0": g._acc(weight, U8, "VEC4", True),
    }

    half = 2 if phone else 1

    def picture(path, size, q):
        im = Image.open(path)
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").resize((size // half, size // half), Image.LANCZOS)
        b = io.BytesIO()
        im.save(b, "WEBP", quality=q)
        g.views.append({"buffer": 0, "byteOffset": len(g.bin), "byteLength": b.tell()})
        g.bin += b.getvalue() + b"\0" * (-b.tell() % 4)
        g.images.append({"bufferView": len(g.views) - 1, "mimeType": "image/webp"})
        g.textures.append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(g.images) - 1}}})
        return len(g.textures) - 1

    rb = f"{wc}/www/rb"
    tex = {k: picture(f"{rb}/{name}_{k}.jpg", s, q) for k, s, q in (("body", 1024, 82), ("body_n", 1024, 85), ("head", 1024, 85), ("head_n", 512, 85))}
    tex["opacity"] = picture(f"{rb}/{name}_opacity.webp", 512, 85)
    tex["hair"] = picture(f"{rb}/strands.webp", 512, 85)
    for m in M["mats"]:
        cut = m in ("opacity", "hair")
        d = {"name": m, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": tex[m]}, "metallicFactor": 0, "roughnessFactor": 0.62 if cut else 0.8}}
        if cut:
            d |= {"alphaMode": "MASK", "alphaCutoff": 0.36}
        else:
            d["normalTexture"] = {"index": tex[m + "_n"]}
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
    inv[:, 12:15] = -joint
    ibm = g._acc(inv.astype(np.float32), FLOAT, "MAT4", target=None)
    for mesh, groups, ix in [("person", M["groups"], idx)] * (not phone) + [("person_far", src["far"]["g"], far)]:
        g.meshes.append({"name": mesh, "primitives": [{"attributes": attrs, "indices": g._acc(ix[s:s + c], U16, "SCALAR", target=34963), "material": m} for s, c, m in groups]})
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
    doc = {"asset": {"version": "2.0", "generator": "tools/export/person.py"}, "extensionsUsed": ["KHR_mesh_quantization", "EXT_texture_webp"], "extensionsRequired": ["KHR_mesh_quantization"],
           "scene": 0, "scenes": [{"nodes": [0] + list(range(n, len(g.nodes)))}], "samplers": [{"wrapS": 10497, "wrapT": 10497, "magFilter": 9729, "minFilter": 9987}],
           "images": g.images, "textures": g.textures, "skins": [{"joints": list(range(n)), "inverseBindMatrices": ibm, "skeleton": 0}], "animations": anims,
           "extras": {"walk": STRIDE_MPS["walk"], "run": STRIDE_MPS["run"]}}
    out = out or f"people/player{'_s' if phone else ''}.glb"
    size = g.write("public/" + out, doc) / 1e6
    print(f"{'PASS' if size < 1.5 else 'FAIL'} {out} {size:.2f} MB, {len(far if phone else idx) // 3} triangles")
    return size < 1.5


wc, first, *names = sys.argv[1:]
if not all([person(wc, n, True, f"people/walk_{n}{s}.glb", goal, bool(s)) for n in names for s, goal in (("", {}), ("_s", {"body": 0.4}))] if first == "walk" else [person(wc, first, phone, goal={}) for phone in (False, True)]):
    sys.exit(1)
