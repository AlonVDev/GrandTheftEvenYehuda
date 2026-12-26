"""Step 6: everything cut into 128 m tiles the game loads one by one, plus an index."""
import base64
import json
import math
import os
import shutil

import numpy as np
from common import path, pieces, poly, read, step_in, union, write
from drape import Mesh, Terrain
from shapely.geometry import box

SIDEWALK, MARK, PATH = 0.15, 0.012, 0.04
CLASSES = {"power_pole": "power_pole", "lamp_green": "lamp_green", "lamp_modern": "lamp_modern", "lamp_led": "lamp_modern", "lamp_walk": "lamp_modern", "bus_stop": "bus_stop", "bench_green": "bench_green", "bench_wood": "bench_wood",
           "hoop_rail": "hoop_rail", "manhole": "manhole", "manhole_sq": "manhole_sq", "drain_grate": "drain_grate", "elec_cabinet": "elec_cabinet", "hydrant": "hydrant", "park_bin": "park_bin",
           "recycling_point": "recycling_point", "palm_trunk": "palm_trunk", "ey_cypress": "ey_cypress", "traffic_light": "traffic_light", "sign_stop": "sign_stop", "sign_yield": "sign_yield"}
ON_PAVING = {"lamp_green", "lamp_modern", "power_pole", "bench_green", "bench_wood", "bus_stop", "hoop_rail", "palm_trunk", "hydrant", "park_bin", "elec_cabinet"}


def b64(a):
    return base64.b64encode(a.tobytes()).decode()


def pack(mesh, x0, y0):
    """Vertices as whole centimetres from the tile corner, normals as signed bytes."""
    if not mesh.i:
        return None
    v = np.array(mesh.v, float)
    pos = np.round((v[:, :3] - [x0, y0, 0]) * 100).astype(np.int16)
    nrm = np.round(v[:, 3:6] * 127).astype(np.int8)
    out = {"count": len(v), "pos": b64(pos), "nrm": b64(nrm), "idx": b64(np.array(mesh.i, np.uint32 if len(v) > 65535 else np.uint16)), "wide": len(v) > 65535}
    if mesh.turned:
        out["turn"] = b64(np.round(v[:, 6] * 100).astype(np.int16))
    return out


def main():
    a, d, lay, g, st = read("data/config/area.json"), step_in("1_import"), step_in("2_layout"), step_in("3_ground"), step_in("5_street")
    blds, T, size = step_in("4_buildings"), Terrain(a, g), a["tile"]
    from importlib import import_module
    Roads = import_module("5_street").Roads
    roads = Roads(d["wc"]["roads"])
    karaso = read("data/facts/karaso.json")
    asphalt, sidewalk = union([poly(p) for p in lay["asphalt"]]), union([poly(p) for p in lay["sidewalk"]])
    pit, garden = poly([karaso["pit"]]), union([poly(p) for p in st["paths"]])
    kerb = asphalt.buffer(0.15, join_style=2)
    slab = sidewalk.difference(kerb).difference(pit)
    bare = lambda b: b.difference(asphalt).difference(sidewalk).difference(pit).difference(garden)
    # the pavement round the centre is one design, whatever street it touches
    forecourt = poly([karaso["ring"]]).buffer(karaso["pavingReach"])
    blds = [b for b in blds if b["id"] not in karaso["modelled"]]
    styles = {}
    for r in d["wc"]["roads"]:
        styles[r["id"]] = r["paving"] or "mixed"

    def turn(x, y):
        n = roads.near(x, y, None, 25)
        deg = math.degrees(n[1]) if n else 0
        return math.radians(round(deg / 5) * 5 % 180)

    out_dir = path("public/world")
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    names, total = [], 0
    for ix in range(a["x0"] // size, a["x1"] // size):
        for iy in range(a["y0"] // size, a["y1"] // size):
            x0, y0 = ix * size, iy * size
            here = box(x0, y0, x0 + size, y0 + size)
            inside = lambda x, y: x0 <= x < x0 + size and y0 <= y < y0 + size
            layers = {}

            def add(name, shape, lift, turned=False):
                m = Mesh(T, lift, turned)
                for p in pieces(shape.intersection(here), 0.003):
                    m.lay(p, turn if turned else None)
                r = pack(m, x0, y0)
                if r:
                    layers[name] = r

            add("ground", bare(here), 0)
            add("asphalt", asphalt.difference(pit), 0)
            by = {karaso["paving"]: pieces(slab.intersection(here).intersection(forecourt), 0.01)}
            for p in pieces(slab.intersection(here).difference(forecourt), 0.01):
                n = roads.near(p.representative_point().x, p.representative_point().y, {"primary", "secondary", "tertiary", "residential", "living_street", "service"}, 25)
                by.setdefault(styles[n[0]["id"]] if n else "mixed", []).append(p)
            for s, ps in sorted(by.items()):
                if not ps:
                    continue
                add(f"paving:{s}", union(ps), SIDEWALK, True)
            add("path", garden, PATH, True)
            add("paint", union([poly(s) for s in st["stripes"]]), MARK)
            i0, j0, n = (x0 - a["x0"]) // g["step"], (y0 - a["y0"]) // g["step"], size // g["step"]
            cover, c0, r0, m = np.array(g["cover"], np.uint8), (x0 - a["x0"]) // g["coverStep"], (y0 - a["y0"]) // g["coverStep"], size // g["coverStep"]
            pad = np.pad(cover, 1, mode="edge")[r0 : r0 + m + 2, c0 : c0 + m + 2]
            props = {}
            for k, v in d["wc"]["places"].items():
                if k not in CLASSES:
                    continue
                for q in v:
                    if not inside(q[0], q[1]):
                        continue
                    from shapely.geometry import Point
                    pt = Point(q[0], q[1])
                    lift = SIDEWALK if sidewalk.contains(pt) else 0
                    if CLASSES[k] in ON_PAVING and (asphalt.contains(pt) or pit.contains(pt)):
                        continue
                    props.setdefault(CLASSES[k], []).append([round(q[0], 2), round(q[1], 2), round(T.at(q[0], q[1]) + lift, 2), round(q[3], 3), round(q[4] if len(q) > 4 else 1, 3)])
            bodies = union([poly([b["ring"]]) for b in blds] + [poly([karaso["ring"]])]).buffer(0.5)
            trees = []
            for t in d["wc"]["trees"]:
                from shapely.geometry import Point
                pt = Point(t[0], t[1])
                if inside(t[0], t[1]) and not asphalt.contains(pt) and not bodies.contains(pt):
                    trees.append([round(t[0], 2), round(t[1], 2), round(T.at(t[0], t[1]) + (SIDEWALK if sidewalk.contains(pt) else 0), 2), t[3], round(t[4], 3), round(t[5], 3), round(t[6], 2)])
            poles = d["wc"]["places"].get("power_pole", [])
            wires = []
            for i, j in st["wires"]:
                p, q = poles[i], poles[j]
                if inside(p[0], p[1]):
                    wires.append([p[0], p[1], round(T.at(p[0], p[1]), 2), q[0], q[1], round(T.at(q[0], q[1]), 2)])
            tile = {
                "x0": x0, "y0": y0, "size": size,
                "heights": {"step": g["step"], "n": n + 1, "cm": b64(np.array(g["cm"], np.int16)[j0 : j0 + n + 1, i0 : i0 + n + 1])},
                "cover": {"step": g["coverStep"], "n": m + 2, "classes": b64(pad)},
                "layers": layers,
                "kerbs": [k for k in st["kerbs"] if inside((k[0] + k[3]) / 2, (k[1] + k[4]) / 2)],
                "buildings": [b for b in blds if inside(sum(p[0] for p in b["ring"]) / len(b["ring"]), sum(p[1] for p in b["ring"]) / len(b["ring"]))],
                "fences": [f for f in st["fences"] if inside(*f["pts"][len(f["pts"]) // 2][:2])],
                "gates": [q for q in st["gates"] if inside(q["at"][0], q["at"][1])],
                "props": dict(sorted(props.items())), "trees": trees, "wires": wires,
                "shops": [s for s in d["shops"] if inside(s["x"], s["y"])],
            }
            name = f"t_{ix}_{iy}"
            write(f"public/world/{name}.json", tile)
            total += os.path.getsize(path(f"public/world/{name}.json"))
            names.append([ix, iy])
    write("public/world/index.json", {"size": size, "x0": a["x0"], "y0": a["y0"], "x1": a["x1"], "y1": a["y1"], "tiles": names, "treeKinds": d["wc"]["treeKinds"],
                                      "spawn": [819, 270.5, -1.91], "landmarks": [{"name": "karaso", "at": karaso["origin"], "ring": karaso["ring"], "pit": karaso["pit"], "pitFloor": karaso["pitFloor"], "street": karaso["street"]}]})
    write("data/report/moves.json", {"note": "Houses that were not moved to GEY's position. Look at these by eye; put decisions in data/fixes/buildings.json.", "houses": lay["report"]})
    return f"{len(names)} tiles, {total / 1e6:.2f} MB"
