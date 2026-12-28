"""The car files from White City's folder of models: python3 tools/export/cars.py <white-city/www/models>
The desktop file is copied as it is. Phones draw the simple version of a part where there is one, so theirs loses the full one."""
import json
import math
import shutil
import struct
import sys

CARLA = "a2 amb c3 ccc charger cop copsuv coupe crown cyber dcab etron fire gt impala jeep leon micra mini mkz mustang pat0 patrol prius sprinter t2 tesla tt"
TRUCKS = "truck_box truck_tip truck_bin truck_flat"
# our name (the same as in src/game/carspecs.ts): White City's file. Its 12 racing cars stay out while makers' logos are in their pictures.
CARS = {**{k: "car_c_" + k for k in CARLA.split()}, **{k: k for k in TRUCKS.split()}}
FAR = "far_"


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


def spots():
    """Places at the kerb where White City parks cars: x, y and the heading of a car that has the kerb on its right."""
    bays = json.load(open("data/in/wc/street_items.json"))["bays"]
    all_ = [[round(x, 2), round(y, 2), round(math.atan2(y - ky, x - kx), 3)] for x, y, kx, ky, *_ in bays]
    json.dump(all_, open("public/cars/spots.json", "w"), separators=(",", ":"))
    print(f"PASS cars/spots.json {len(all_)} places")


def main():
    spots()
    src = sys.argv[1]
    for ours, theirs in CARS.items():
        shutil.copyfile(f"{src}/{theirs}.glb", f"public/cars/{ours}.glb")
        j, data = keep_simple(*read(f"{src}/{theirs}_l.glb"))
        write(f"public/cars/{ours}_s.glb", j, data)
        print(f"PASS cars/{ours}_s.glb {len(data) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
