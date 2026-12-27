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
from tidy import put_door

Roads = import_module("5_street").Roads
TOWN = None
PAVED = {"primary", "secondary", "tertiary", "residential", "living_street", "service"}

SIDEWALK, MARK, PATH = 0.15, 0.012, 0.04
CLASSES = {"lamp_green": "lamp_green", "lamp_modern": "lamp_modern", "lamp_led": "lamp_modern", "lamp_walk": "lamp_modern", "bus_stop": "bus_stop", "bench_green": "bench_green", "bench_wood": "bench_wood",
           "hoop_rail": "hoop_rail", "manhole": "manhole", "manhole_sq": "manhole_sq", "drain_grate": "drain_grate", "elec_cabinet": "elec_cabinet", "hydrant": "hydrant", "park_bin": "park_bin",
           "recycling_point": "recycling_point", "palm_trunk": "palm_trunk", "ey_cypress": "ey_cypress", "traffic_light": "traffic_light", "sign_stop": "sign_stop", "sign_yield": "sign_yield"}
POLES = {0: "wood", 1: "concrete", 2: "steel"}
TRAFO = (0.48, 6.25)  # how far behind its pole a transformer hangs, and how high
ON_PAVING = {"lamp_green", "lamp_modern", "bench_green", "bench_wood", "bus_stop", "hoop_rail", "palm_trunk", "hydrant", "park_bin", "elec_cabinet", "traffic_light", "sign_stop", "sign_yield"}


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
        for b in self.buildings:
            if str(b["id"]) in st["doors"]:
                put_door(b, st["doors"][str(b["id"])])
            if b.get("door"):
                b["parts"] = [q for q in b.get("parts", []) if q[0] != b["door"][0] or abs(q[1] - b["door"][1]) > 0.9]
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
        # the way out of every door, with room to walk
        doorstep = Cells(union([poly(p).buffer(0.55) for p in st["steps"]]))
        self.places, self.shops = {k: [q for q in v if not doorstep.has(*q[:2])] for k, v in lay["places"].items()}, d["shops"]
        self.trees = [t for t in lay["trees"] if a["x0"] <= t[0] < a["x1"] and a["y0"] <= t[1] < a["y1"] and not self.asphalt.has(t[0], t[1]) and not self.bodies.has(t[0], t[1]) and not doorstep.has(t[0], t[1])]
        self.by = {}
        mean = lambda r: (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        for kind, items, where in (("kerbs", st["kerbs"], lambda k: ((k[0] + k[3]) / 2, (k[1] + k[4]) / 2)), ("buildings", self.buildings, lambda b: mean(b["ring"])), ("fences", st["fences"], lambda f: f["pts"][len(f["pts"]) // 2]),
                                   ("gates", st["gates"], lambda q: q["at"]), ("trees", self.trees, lambda t: t), ("shops", self.shops, lambda s: (s["x"], s["y"])), ("wires", st["wires"], lambda w: w), ("poles", lay["poles"], lambda p: p), ("plants", st["plants"], lambda p: p), ("cracks", st["cracks"], lambda c: c)):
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
        for x, y, turn, kind, cable, box_ in self.by.get(("poles", int(x0 // self.size), int(y0 // self.size)), []):
            z = round(self.T.at(x, y) + self.lift(x, y), 2)
            out.setdefault(f"pole_{POLES[kind]}{'_twisted' if cable else ''}", []).append([x, y, z, round(turn, 3), 1])
            if box_:
                out.setdefault("pole_trafo", []).append([round(x - math.sin(turn) * TRAFO[0], 2), round(y + math.cos(turn) * TRAFO[0], 2), round(z + TRAFO[1], 2), round(turn, 3), 1])
        return dict(sorted(out.items()))

    def plants(self, x0, y0, here):
        """Ten bytes each: x, y and height in cm from the tile corner, then turn, width, height (3 % steps) and White City's number of the kind."""
        if not here:
            return ""
        a = np.zeros(len(here), np.dtype([("x", "<i2"), ("y", "<i2"), ("z", "<i2"), ("r", "u1", 4)]))
        for q, (x, y, turn, w, h, row) in zip(a, here):
            q["x"], q["y"], q["z"] = (x - x0) * 100, (y - y0) * 100, (self.T.at(x, y) + self.lift(x, y)) * 100
            q["r"] = [int(turn / 2 / math.pi * 255.9) % 256, min(255, round(w / 3)), min(255, round(h / 3)), row]
        return b64(a)

    def cracks(self, here):
        return [[round(c[0], 2), round(c[1], 2), round(self.T.at(c[0], c[1]), 2), round(c[2], 3), round(c[3] / 100, 2), round(c[4] / 100, 2), int(c[5]), int(c[6])] for c in here]

    def tile(self, ix, iy):
        a, g, size, T = self.area, self.g, self.size, self.T
        x0, y0 = ix * size, iy * size
        i0, j0, n = (x0 - a["x0"]) // g["step"], (y0 - a["y0"]) // g["step"], size // g["step"]
        c0, r0, m = (x0 - a["x0"]) // g["coverStep"], (y0 - a["y0"]) // g["coverStep"], size // g["coverStep"]
        here = lambda kind: self.by.get((kind, ix, iy), [])
        return {
            "x0": x0, "y0": y0, "size": size,
            "heights": {"step": g["step"], "n": n + 1, "cm": b64(self.cm[j0 : j0 + n + 1, i0 : i0 + n + 1])},
            "cover": {"step": g["coverStep"], "n": m + 2, "classes": b64(self.cover[r0 : r0 + m + 2, c0 : c0 + m + 2])},
            "layers": self.layers(x0, y0), "kerbs": here("kerbs"), "buildings": here("buildings"), "fences": here("fences"), "gates": here("gates"),
            "props": self.props(x0, y0), "trees": [[round(t[0], 2), round(t[1], 2), round(T.at(t[0], t[1]) + self.lift(t[0], t[1]), 2), t[3], round(t[4], 3), round(t[5], 3), round(t[6], 2)] for t in here("trees")],
            "wires": here("wires"), "plants": self.plants(x0, y0, here("plants")), "cracks": self.cracks(here("cracks")), "shops": here("shops"),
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
