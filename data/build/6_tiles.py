"""Step 6: everything cut into 128 m tiles the game loads one by one, plus an index."""
import base64
import json
import math
import os
import shutil
from importlib import import_module
from multiprocessing import get_context

import far
import numpy as np
import plan
from common import Cells, border, path, pieces, poly, read, step_in, union, write
from drape import Mesh, Terrain
from shapely import prepare
from shapely.geometry import Point, box

Roads = import_module("5_street").Roads
TOWN = None
PAVED = {"primary", "secondary", "tertiary", "residential", "living_street", "service"}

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


class Town:
    """Everything the tiles are cut from. Built once; the helper processes share it."""

    def __init__(self):
        a, d, lay, g, st = read("data/config/area.json"), step_in("1_import"), step_in("2_layout"), step_in("3_ground"), step_in("5_street")
        self.area, self.size, self.g, self.st, self.T = a, a["tile"], g, st, Terrain(a, g)
        self.cm, self.cover = np.array(g["cm"], np.int16), np.pad(np.array(g["cover"], np.uint8), 1, mode="edge")
        self.karaso = read("data/facts/karaso.json")
        self.buildings = [b for b in step_in("4_buildings") if b["id"] not in self.karaso["modelled"]]
        roads = d["wc"]["roads"]
        self.roads, self.styles = Roads(roads), {r["id"]: r["paving"] or "mixed" for r in roads}
        asphalt, sidewalk, self.pit = union([poly(p) for p in lay["asphalt"]]), union([poly(p) for p in lay["sidewalk"]]), poly([self.karaso["pit"]])
        garden = union([poly(p) for p in st["paths"]])
        self.asphalt, self.sidewalk, self.garden = Cells(asphalt), Cells(sidewalk), Cells(garden)
        self.slab = Cells(sidewalk.difference(asphalt.buffer(0.15, join_style=2)).difference(self.pit))
        self.stripes = Cells(union([poly(s) for s in st["stripes"]]))
        self.bodies = Cells(union([poly([b["ring"]]) for b in self.buildings] + [poly([self.karaso["ring"]])]).buffer(0.5))
        # the pavement round the centre is one design, whatever street it touches
        self.forecourt = poly([self.karaso["ring"]]).buffer(self.karaso["pavingReach"])
        self.places, self.shops = lay["places"], d["shops"]
        self.trees = [t for t in lay["trees"] if a["x0"] <= t[0] < a["x1"] and a["y0"] <= t[1] < a["y1"] and not self.asphalt.has(t[0], t[1]) and not self.bodies.has(t[0], t[1])]
        self.by = {}
        mean = lambda r: (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        for kind, items, where in (("kerbs", st["kerbs"], lambda k: ((k[0] + k[3]) / 2, (k[1] + k[4]) / 2)), ("buildings", self.buildings, lambda b: mean(b["ring"])), ("fences", st["fences"], lambda f: f["pts"][len(f["pts"]) // 2]),
                                   ("gates", st["gates"], lambda q: q["at"]), ("trees", self.trees, lambda t: t), ("shops", self.shops, lambda s: (s["x"], s["y"])), ("wires", st["wires"], lambda w: self.places["power_pole"][w[0]])):
            for q in items:
                p = where(q)
                self.by.setdefault((kind, int(p[0] // self.size), int(p[1] // self.size)), []).append(q)

    def turn(self, x, y):
        """Direction the paving is laid in: along the street, in steps of 5 degrees."""
        n = self.roads.near(x, y, None, 25)
        return math.radians(round(math.degrees(n[1] if n else 0) / 5) * 5 % 180)

    def lift(self, x, y):
        return SIDEWALK if self.sidewalk.has(x, y) else 0

    def layers(self, x0, y0):
        here, out = box(x0, y0, x0 + self.size, y0 + self.size), {}

        def add(name, shape, lift, turned=False):
            m = Mesh(self.T, lift, turned)
            for p in pieces(shape.intersection(here), 0.003):
                m.lay(p, self.turn if turned else None)
            r = pack(m, x0, y0)
            if r:
                out[name] = r

        asphalt, garden = self.asphalt.near(here), self.garden.near(here)
        add("ground", here.difference(asphalt).difference(self.sidewalk.near(here)).difference(self.pit).difference(garden), 0)
        add("asphalt", asphalt.difference(self.pit), 0)
        slab = self.slab.near(here)
        by = {self.karaso["paving"]: pieces(slab.intersection(self.forecourt), 0.01)}
        for p in pieces(slab.difference(self.forecourt), 0.01):
            q = p.representative_point()
            n = self.roads.near(q.x, q.y, PAVED, 25)
            by.setdefault(self.styles[n[0]["id"]] if n else "mixed", []).append(p)
        for s, ps in sorted(by.items()):
            if ps:
                add(f"paving:{s}", union(ps), SIDEWALK, True)
        add("path", garden, PATH, True)
        add("paint", self.stripes.near(here), MARK)
        return out

    def props(self, x0, y0):
        out = {}
        for k, v in self.places.items():
            for q in v if k in CLASSES else []:
                x, y = q[:2]
                if not (x0 <= x < x0 + self.size and y0 <= y < y0 + self.size):
                    continue
                if CLASSES[k] in ON_PAVING and (self.asphalt.has(x, y) or self.pit.contains(Point(x, y))):
                    continue
                out.setdefault(CLASSES[k], []).append([round(x, 2), round(y, 2), round(self.T.at(x, y) + self.lift(x, y), 2), round(q[3], 3), round(q[4] if len(q) > 4 else 1, 3)])
        return dict(sorted(out.items()))

    def tile(self, ix, iy):
        a, g, size, T = self.area, self.g, self.size, self.T
        x0, y0 = ix * size, iy * size
        i0, j0, n = (x0 - a["x0"]) // g["step"], (y0 - a["y0"]) // g["step"], size // g["step"]
        c0, r0, m = (x0 - a["x0"]) // g["coverStep"], (y0 - a["y0"]) // g["coverStep"], size // g["coverStep"]
        here, poles, wires = lambda kind: self.by.get((kind, ix, iy), []), self.places["power_pole"], []
        for i, j in here("wires"):
            p, q = poles[i], poles[j]
            wires.append([p[0], p[1], round(T.at(p[0], p[1]), 2), q[0], q[1], round(T.at(q[0], q[1]), 2)])
        return {
            "x0": x0, "y0": y0, "size": size,
            "heights": {"step": g["step"], "n": n + 1, "cm": b64(self.cm[j0 : j0 + n + 1, i0 : i0 + n + 1])},
            "cover": {"step": g["coverStep"], "n": m + 2, "classes": b64(self.cover[r0 : r0 + m + 2, c0 : c0 + m + 2])},
            "layers": self.layers(x0, y0), "kerbs": here("kerbs"), "buildings": here("buildings"), "fences": here("fences"), "gates": here("gates"),
            "props": self.props(x0, y0), "trees": [[round(t[0], 2), round(t[1], 2), round(T.at(t[0], t[1]) + self.lift(t[0], t[1]), 2), t[3], round(t[4], 3), round(t[5], 3), round(t[6], 2)] for t in here("trees")],
            "wires": wires, "shops": here("shops"),
        }


def one(at):
    name = f"t_{at[0]}_{at[1]}"
    write(f"public/world/{name}.json", TOWN.tile(*at))
    return os.path.getsize(path(f"public/world/{name}.json"))


def main():
    global TOWN
    TOWN = Town()
    a, size, karaso = TOWN.area, TOWN.size, TOWN.karaso
    reach = border().buffer(a["edge"])
    prepare(reach)
    todo = [(ix, iy) for ix in range(a["x0"] // size, a["x1"] // size) for iy in range(a["y0"] // size, a["y1"] // size) if reach.intersects(box(ix * size, iy * size, (ix + 1) * size, (iy + 1) * size))]
    out_dir = path("public/world")
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    with get_context("fork").Pool() as pool:
        sizes = pool.map(one, todo, chunksize=4)
    write("public/world/index.json", {"size": size, "x0": a["x0"], "y0": a["y0"], "x1": a["x1"], "y1": a["y1"], "tiles": todo, "treeKinds": step_in("1_import")["wc"]["treeKinds"],
                                      "spawn": [819, 270.5, -1.91], "landmarks": [{"name": "karaso", "at": karaso["origin"], "ring": karaso["ring"], "pit": karaso["pit"], "pitFloor": karaso["pitFloor"], "street": karaso["street"]}]})
    write("data/report/moves.json", {"note": "Houses that were not moved to GEY's position. Look at these by eye; put decisions in data/fixes/buildings.json.", "houses": step_in("2_layout")["report"]})
    distant = far.make(TOWN, b64)
    drawn = plan.make(TOWN)
    return f"{len(todo)} tiles, {sum(sizes) / 1e6:.1f} MB, largest {max(sizes) / 1e3:.0f} KB, distant copy {distant / 1e6:.1f} MB, drawn map {drawn / 1e3:.0f} KB"
