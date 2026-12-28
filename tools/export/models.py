"""Raw models taken from the running White City (out/export/*.json) to the GLB files the game loads.

The raw models were read once from the page of White City 491586d (trees, lamps and doors: dca614b); they are not in git (see tools/README.md). Prints one line per file and fails over the size limit.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from glb import Glb, triangles, weld_soup  # noqa: E402
from plates import PLATES, rail, solar_panel  # noqa: E402

RAW = sys.argv[1] if len(sys.argv) > 1 else "out/export"
OUT = "public"
LIMIT_MB = {"props/park.glb": 1.8, "props/street.glb": 1.2, "props/walls.glb": 0.9, "trees/near.glb": 3, "props/extra.glb": 2.6}
KINDS = ["ficus", "olive", "jacaranda", "citrus", "eucalyptus", "pine"]
STREET = ["lamp_green", "lamp_modern", "bus_stop", "bench_green", "bench_wood", "hoop_rail", "manhole", "manhole_sq", "drain_grate",
          "sign_pole", "lamp_median", "guard_rail", "traffic_light", "elec_cabinet", "hydrant", "park_bin", "recycling_point",
          "palm_trunk", "palm_crown", "ey_cypress", "ey_cypress2", "trash_bag"]
WALLS = ["ey_fen3_rail", "ey_fen3_slat", "ey_fen3_mesh", "ey_fen3_post", "door_frame", "door_apt", "door_leaf", "door_leaf_2", "door_leaf_3", "door_leaf_4",
         "ac_unit", "solar_heater", "roof_tank"]


PARK = ["play_big0", "play_big1", "play_tower0", "play_tower1", "swing_frame", "swing_seat", "swing_baby", "spring_rider0", "spring_rider1", "rope_net", "seesaw", "sandbox", "carousel",
        "drink_fountain", "bball_hoop", "goal_big", "goal_mini", "tennis_net", "volley_net", "dog_agility", "sail_mast", "mast_foot", "reeds", "water_tower",
        "tombstone", "trash_bag", "bin_240", "bin_walk", "pylon_hv", "kit_gas", "kit_gset"]
POLES = ["pole_wood", "pole_wood_twisted", "pole_concrete", "pole_concrete_twisted", "pole_steel", "pole_steel_twisted"]
ON_PHONES = ("elec", "water", "hose", "drain", "lamp")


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


def details(raw, g, phone):
    """Power poles, transformers and what hangs on house walls: out/export/details_raw.json."""
    n = 0
    for q in raw:
        name = q["name"]
        if name == "power_pole":
            name, n = POLES[n], n + 1
        elif name != "pole_trafo" and not name.startswith("kit_w_"):
            continue
        if phone and name.startswith("kit_w_") and name[6:] not in ON_PHONES:
            continue
        L = [{"p": g["p"], "n": g["n"], "c": [min(1, v) for v in g["c"]], "i": g["i"]} for g in q["geos"]]
        levels(g, name.replace("kit_w_", "part_"), L, "paint", phone)


def plants(raw, phone):
    """The garden: a leafy body for every bush, a coat of shoots per kind, and the modelled plants."""
    g = Glb()
    if phone:
        g.mesh("bush~1", [(raw["light"]["body"][1], "body")])
        g.mesh("bush~2", [(raw["light"]["body"][2], "body")])
        g.mesh("coat_any~0", [(raw["light"]["any"][0], "leaf")])
    else:
        for k, q in enumerate(raw["full"]["body"]):
            g.mesh(f"bush~{k}", [(q, "body")])
    for name, L in raw["full"].items():
        if len(L) == 1 and not phone:
            g.mesh(f"coat_{name}~0", [(L[0], "leaf")])
            g.mesh(f"coat_{name}~1", [(raw["light"][name][0], "leaf")])
        elif len(L) == 3 and name != "body":
            for k, q in enumerate(L):
                if k or not phone:
                    g.mesh(f"plant_{name}~{k}", [(q, "leaf")])
    return g


def main():
    ok = True
    # props/extra is what the game loads after its start
    extra, green = json.load(open(f"{RAW}/details_raw.json")), json.load(open(f"{RAW}/plants_raw.json"))
    props = {**json.load(open(f"{RAW}/props_raw.json")), **json.load(open(f"{RAW}/street_more_raw.json"))}
    props["guard_rail"] = [props["guard_rail"][0], rail()]
    for phone, end in ((False, ""), (True, "_s")):
        a, b = Glb(), Glb()
        for n in STREET:
            levels(a, n, props[n], "leaf" if n in ("palm_crown", "ey_cypress2", "ey_cypress") else "metal", phone)
        for n, make in PLATES.items():
            a.mesh(f"{n}~0", [(make(), "metal")])
        for n in [k for k in props if k.startswith("kit_") and not k.startswith("kit_h78")] + WALLS:
            levels(b, n, props[n], "paint", phone)
        ok &= save(a, f"props/street{end}.glb") and save(b, f"props/walls{end}.glb")
        c = plants(green, phone)
        details(extra, c, phone)
        ok &= save(c, f"props/extra{end}.glb")
    # the playgrounds, courts and what else stands in the parks: also after the start
    park = json.load(open(f"{RAW}/built_raw.json"))["models"]
    for phone, end in ((False, ""), (True, "_s")):
        g = Glb()
        for n in PARK:
            levels(g, n, park[n], "paint", phone)
        levels(g, "solar_panel", [solar_panel(), solar_panel(), solar_panel(False)], "paint", phone)
        ok &= save(g, f"props/park{end}.glb")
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
