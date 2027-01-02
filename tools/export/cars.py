"""The car files from White City's folder of models: python3 tools/export/cars.py <white-city/www/models>
The desktop file is copied as it is. Phones draw the simple version of a part where there is one, so theirs loses the full one."""
import json
import math
import shutil
import struct
import sys

import numpy as np
from scipy.spatial import cKDTree
from shapely import affinity
from shapely.geometry import Polygon, box

from fair import fair
from lift import bowl, lift, tuck
from racing import RACING
from thin import thin

CARLA = "a2 amb c3 ccc charger cop copsuv coupe crown cyber dcab etron fire gt impala jeep leon micra mini mkz mustang pat0 patrol prius sprinter t2 tesla tt"
TRUCKS = "truck_box truck_tip truck_bin truck_flat"
# our name (the same as in src/game/carspecs.ts): White City's file. Its 12 racing cars are made by racing.py.
CARS = {**{k: "car_c_" + k for k in CARLA.split()}, **{k: k for k in TRUCKS.split()}}
FAR = "far_"
# Where the player's car stands, as in src/main.ts.
START = (810.7, 274.1)


def read(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), b[20 + n + 8 :]


def write(path, j, data):
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data += b"\0" * (-len(data) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(data)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)


def keep_simple(j, data):
    """Take out the meshes that have a simple twin, and every number only they used."""
    names = {n.get("name", "") for n in j["nodes"]}
    for n in j["nodes"]:
        if FAR + n.get("name", "") in names:
            n.pop("mesh", None)
    used = sorted({n["mesh"] for n in j["nodes"] if "mesh" in n})
    j["meshes"] = [j["meshes"][m] for m in used]
    for n in j["nodes"]:
        if "mesh" in n:
            n["mesh"] = used.index(n["mesh"])
    prims = [p for m in j["meshes"] for p in m["primitives"]]
    for m in j["meshes"]:
        for p in m["primitives"]:
            look = j["materials"][p["material"]] if "material" in p else {}
            pictures = look.get("pbrMetallicRoughness", {}).get("baseColorTexture") or "lampx" in m["name"]
            p["attributes"] = {k: a for k, a in p["attributes"].items() if k != "_AO" and (k != "TEXCOORD_0" or pictures)}
    acc = sorted({a for p in prims for a in (*p["attributes"].values(), *([p["indices"]] if "indices" in p else []))})
    j["accessors"] = [j["accessors"][a] for a in acc]
    for p in prims:
        p["attributes"] = {k: acc.index(a) for k, a in p["attributes"].items()}
        if "indices" in p:
            p["indices"] = acc.index(p["indices"])
    users = j["accessors"] + j.get("images", [])
    out, views, stored = bytearray(), [], {}
    for v in sorted({u["bufferView"] for u in users}):
        view = dict(j["bufferViews"][v])
        start = view.get("byteOffset", 0)
        part = data[start : start + view["byteLength"]]
        # The same picture for two materials is stored once.
        if part not in stored:
            stored[part] = len(out)
            out += part + b"\0" * (-len(part) % 4)
        view["byteOffset"] = stored[part]
        views.append((v, view))
    order = [v for v, _ in views]
    for u in users:
        u["bufferView"] = order.index(u["bufferView"])
    j["bufferViews"] = [v for _, v in views]
    j["buffers"] = [{"byteLength": len(out)}]
    return j, bytes(out)


def numbers(j, data, a):
    """The numbers of one accessor as an array."""
    acc, kind = j["accessors"][a], {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
    view, t = j["bufferViews"][acc["bufferView"]], np.dtype(kind[acc["componentType"]])
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    start, step = view.get("byteOffset", 0) + acc.get("byteOffset", 0), view.get("byteStride", t.itemsize * n)
    return np.ndarray((acc["count"], n), t, data, start, (step, t.itemsize))


def mark_simple(j, data):
    """The full parts say which triangles are the doors, the bonnet and the boot; the simple ones learn it from the nearest full triangle."""
    data, extras = bytearray(data), j.get("extras") or j["asset"]["extras"]
    parts, nodes = extras.get("parts", {}), {n["name"]: n for n in j["nodes"] if "mesh" in n}

    def middles(n):
        p = j["meshes"][n["mesh"]]["primitives"][0]
        pos = numbers(j, data, p["attributes"]["POSITION"]) * np.array(n.get("scale", [1, 1, 1])) + np.array(n.get("translation", [0, 0, 0]))
        idx = numbers(j, data, p["indices"])
        return pos[idx[:, 0].reshape(-1, 3)].mean(axis=1), idx

    for name in [n for n in nodes if n.startswith(FAR) and n[len(FAR) :] in parts]:
        full, _ = middles(nodes[name[len(FAR) :]])
        kinds = np.zeros(len(full), int)
        for k, (_, start, count) in enumerate(parts[name[len(FAR) :]]):
            kinds[start // 3 : (start + count) // 3] = k
        mine, idx = middles(nodes[name])
        k = kinds[cKDTree(full).query(mine)[1]]
        idx[:, 0] = idx[:, 0].reshape(-1, 3)[np.argsort(k, kind="stable")].reshape(-1)
        ends = np.cumsum(np.bincount(k, minlength=len(parts[name[len(FAR) :]]))) * 3
        parts[name] = [[p[0], int(e - c), int(c)] for p, e, c in zip(parts[name[len(FAR) :]], ends, np.diff([0, *ends])) if c]
    return j, bytes(data)


def thinner(j, data, share):
    """The trucks have no simple twin: their big pieces keep a share of their triangles, and the doors stay doors."""
    data, parts, left = bytearray(data), (j.get("extras") or j["asset"].get("extras", {})).get("parts", {}), 0
    owner = {n["mesh"]: n["name"] for n in j["nodes"] if "mesh" in n}
    for m, mesh in enumerate(j["meshes"]):
        for p in mesh["primitives"]:
            acc, idx = j["accessors"][p["indices"]], numbers(j, data, p["indices"])
            tri = idx[:, 0].reshape(-1, 3).astype(int)
            if len(tri) > 300:
                pos = numbers(j, data, p["attributes"]["POSITION"]).astype(float)
                tri, rows = thin(pos / np.ptp(pos, axis=0).max(), tri, max(250, int(len(tri) * share)), most=0.0015)
                idx[: tri.size, 0] = tri.ravel()
                acc["count"] = int(tri.size)
                if owner.get(m) in parts:
                    cut = lambda i: int(np.searchsorted(rows, i // 3)) * 3
                    parts[owner[m]] = [[k, cut(a), cut(a + n) - cut(a)] for k, a, n in parts[owner[m]]]
            left += len(tri)
    print(f"  {left} triangles")
    return j, bytes(data)


def compact(j, data):
    """Only the points that a triangle still uses, for a file without pictures."""
    out, views, accs = bytearray(), [], []

    def store(x, a, target):
        x = np.pad(x, ((0, 0), (0, -(x.shape[1] * x.itemsize) % 4 // x.itemsize))) if target == 34962 else x
        out.extend(b"\0" * (-len(out) % 4))
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": x.nbytes, "target": target, **({"byteStride": x.shape[1] * x.itemsize} if target == 34962 else {})})
        out.extend(x.tobytes())
        accs.append({**{k: v for k, v in a.items() if k != "byteOffset"}, "bufferView": len(views) - 1, "count": len(x)})
        return len(accs) - 1

    for m in j["meshes"]:
        for p in m["primitives"]:
            a = j["accessors"][p["indices"]]
            used, idx = np.unique(numbers(j, data, p["indices"])[: a["count"], 0], return_inverse=True)
            p["attributes"] = {k: store(numbers(j, data, i)[used], j["accessors"][i], 34962) for k, i in p["attributes"].items()}
            p["indices"] = store(idx.reshape(-1, 1).astype("<u2" if a["componentType"] == 5123 else "<u4"), a, 34963)
    j["accessors"], j["bufferViews"], j["buffers"] = accs, views, [{"byteLength": len(out)}]
    return j, bytes(out)


def inner(src, out):
    """What shows when a part is open: White City's cp_ file as it is, and one with fewer triangles for phones."""
    shutil.copyfile(src, f"{out}.glb")
    write(f"{out}_s.glb", *compact(*keep_simple(*thinner(*read(src), 0.35))))


def one_of_each():
    """Every kind of car once, in the car parks by the Karaso centre (traced in data/fixes/streets.json): two rows facing each other
    south of it, the long ones along the edge of the one to the west. A place with a name is always taken by that kind."""
    lots = {s["name"]: Polygon(s["road"]) for s in json.load(open("data/fixes/streets.json"))["streets"]}
    south, west = lots["The car park south of the Karaso centre"], lots["West of the Karaso centre"]
    long = ["fire", *TRUCKS.split()]
    left, out = [k for k in CARS if k not in long], []
    for y, h in ((177.0, math.pi), (167.9, 0.0)):
        for i in range(15):
            x = 834.9 + i * 2.75
            if left and south.buffer(-0.1).contains(box(x - 1.1, y - 2.5, x + 1.1, y + 2.5)):
                out.append([round(x, 2), y, round(h, 3), left.pop(0)])
    edge, taken = west.exterior, []
    for i in range(int(edge.length)):
        a, b = edge.interpolate(i), edge.interpolate((i + 9) % edge.length)
        ang = math.atan2(b.y - a.y, b.x - a.x)
        for side in (1, -1):
            c = ((a.x + b.x) / 2 - math.sin(ang) * 1.9 * side, (a.y + b.y) / 2 + math.cos(ang) * 1.9 * side)
            body = affinity.translate(affinity.rotate(box(-4.6, -1.5, 4.6, 1.5), ang, origin=(0, 0), use_radians=True), *c)
            if long and west.contains(body) and all(body.distance(t) > 1.5 for t in taken):
                taken.append(body)
                out.append([round(c[0], 2), round(c[1], 2), round(math.atan2(math.cos(ang), -math.sin(ang)), 3), long.pop(0)])
    print(f"{'FAIL' if left or long else 'PASS'} one of each: {len(out)} places, no room for {left + long}")
    return out


def spots():
    """Places at the kerb where White City parks cars: x, y and the heading of a car that has the kerb on its right."""
    bays = json.load(open("data/in/wc/street_items.json"))["bays"]
    all_ = [[round(x, 2), round(y, 2), round(math.atan2(y - ky, x - kx), 3)] for x, y, kx, ky, *_ in bays]
    # The racing cars stand at the kerb, one in every second place counted from where the player starts.
    near = sorted(all_, key=lambda s: math.dist(s[:2], START))
    for place, k in zip(near[::2], RACING):
        place.append(k)
    all_ += one_of_each()
    # Cars that stood in Amit's video, each in its bay: degrees from east to north, kind, colour.
    all_ += [[x, y, round(math.atan2(math.cos(math.radians(a)), -math.sin(math.radians(a))), 3), kind, color] for x, y, a, kind, color in json.load(open("data/facts/meyasdim.json"))["cars"]]
    json.dump(all_, open("public/cars/spots.json", "w"), separators=(",", ":"))
    print(f"PASS cars/spots.json {len(all_)} places")


def main():
    """Names after White City's folder: only these cars. Without a folder: only the places where cars stand."""
    spots()
    if len(sys.argv) < 2:
        return
    src, only = sys.argv[1], sys.argv[2:]
    for ours, theirs in CARS.items():
        if only and ours not in only:
            continue
        shutil.copyfile(f"{src}/{theirs}.glb", f"public/cars/{ours}.glb")
        lift(f"public/cars/{ours}.glb", ours)
        tuck(f"public/cars/{ours}.glb")
        bowl(f"public/cars/{ours}.glb", ours)
        fair(f"public/cars/{ours}.glb")
        j, data = keep_simple(*mark_simple(*read(f"{src}/{theirs}_l.glb")))
        if ours in TRUCKS:
            j, data = thinner(j, data, 0.4)
        write(f"public/cars/{ours}_s.glb", j, data)
        lift(f"public/cars/{ours}_s.glb", ours)
        tuck(f"public/cars/{ours}_s.glb")
        bowl(f"public/cars/{ours}_s.glb", ours)
        fair(f"public/cars/{ours}_s.glb")
        inner(f"{src}/{theirs.replace('car_', 'cp_') if 'car_' in theirs else 'cp_' + theirs}.glb", f"public/cars/{ours}_in")
        print(f"PASS cars/{ours}_s.glb {len(data) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
