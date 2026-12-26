"""Raw models taken from the running White City (out/export/*.json) to the GLB files the game loads.

The raw models were read once from the page of White City dca614b; they are not in git (see tools/README.md). Prints one line per file and fails over the size limit.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from glb import Glb, triangles, weld_soup  # noqa: E402

RAW = sys.argv[1] if len(sys.argv) > 1 else "out/export"
OUT = "public"
LIMIT_MB = {"props/street.glb": 1.2, "props/walls.glb": 0.9, "trees/near.glb": 3}
KINDS = ["ficus", "olive", "jacaranda", "citrus", "eucalyptus", "pine"]
STREET = ["lamp_green", "lamp_modern", "bus_stop", "power_pole", "bench_green", "bench_wood", "hoop_rail", "manhole", "manhole_sq", "drain_grate",
          "sign_pole", "sign_yield", "sign_stop", "crossing_pole", "crossing_sign", "traffic_light", "elec_cabinet", "hydrant", "park_bin", "recycling_point",
          "palm_trunk", "palm_crown", "ey_cypress", "ey_cypress2", "trash_bag"]
WALLS = ["ey_fen3_rail", "ey_fen3_slat", "ey_fen3_mesh", "ey_fen3_post", "door_frame", "door_apt", "door_leaf", "door_leaf_2", "door_leaf_3", "door_leaf_4",
         "ac_unit", "solar_heater", "roof_tank"]


def save(g, name):
    path = f"{OUT}/{name}"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    mb = g.write(path) / 1e6
    ok = mb <= LIMIT_MB.get(name, 1.5)
    print(f"{'PASS' if ok else 'FAIL'} {name} {mb:.2f} MB, {len(g.meshes)} meshes")
    return ok


def levels(g, name, L, mat, phone=False):
    """Near, middle and far version; equal ones are stored once (name~0, name~1, name~2). Phones never get the near one when there is another."""
    last, L = -1, [weld_soup(q) for q in L]
    skip = phone and any(triangles(q) < triangles(L[0]) * 0.95 for q in L[1:])
    for k, q in enumerate(L):
        if (skip and not k) or (last > 0 and triangles(q) >= last * 0.95):
            continue
        last = triangles(q)
        g.mesh(f"{name}~{k}", [(q, mat)])


def in_atlas(g, k):
    """Leaf cards point at their kind's cell of the shared leaf picture (three across, two down)."""
    u = [((k % 3 + v) / 3 if i % 2 == 0 else (k // 3 + 1 - v) / 2) for i, v in enumerate(g["u"])]
    return {**g, "u": u}


def main():
    ok = True
    props = json.load(open(f"{RAW}/props_raw.json"))
    for phone, end in ((False, ""), (True, "_s")):
        a, b = Glb(), Glb()
        for n in STREET:
            levels(a, n, props[n], "leaf" if n in ("palm_crown", "ey_cypress2", "ey_cypress") else "metal", phone)
        for n in [k for k in props if k.startswith("kit_") and not k.startswith("kit_h78")] + WALLS:
            levels(b, n, props[n], "paint", phone)
        ok &= save(a, f"props/street{end}.glb") and save(b, f"props/walls{end}.glb")
    T = json.load(open(f"{RAW}/trees_raw.json"))
    # one file per distance: desktops load all three, phones only the farthest
    for lv, name in enumerate(("near", "mid", "far")):
        g = Glb()
        for v, kind in enumerate(KINDS):
            t = T[v * 3 + lv]
            g.mesh(kind, [(t["wood"], "bark"), (in_atlas(t["leaves"], v), "leaf")])
        ok &= save(g, f"trees/{name}.glb")
    sys.exit(0 if ok else 1)


main()
