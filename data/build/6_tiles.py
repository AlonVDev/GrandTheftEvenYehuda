"""Step 6: everything cut into 128 m tiles the game loads one by one, plus an index."""
import base64
import json
import math
import os
import shutil
from importlib import import_module
from multiprocessing import get_context

import addresses
import far
import numpy as np
import islands
import plan
import pools
import treekinds
from built import FLOOR, Built, cover_with
from common import Cells, border, path, pieces, poly, read, step_in, union, write
from hadassim import Campus
from drape import Mesh, Terrain
from houseparts import HouseParts
from scipy.spatial import cKDTree
from shapely import prepare
from shapely.geometry import LineString, Point, box
from shapely.strtree import STRtree
from tidy import put_door

Roads = import_module("5_street").Roads
TOWN = None
PAVED = {"primary", "secondary", "tertiary", "residential", "living_street", "service"}

SIDEWALK, MARK, TAR, PATH, BED = 0.15, 0.012, 0.004, 0.04, 0.14
ISLAND_PAVING = "cream"
CLASSES = {"lamp_green": "lamp_green", "lamp_modern": "lamp_modern", "lamp_led": "lamp_modern", "lamp_walk": "lamp_modern", "lamp_median": "lamp_median", "lamp_slim": "lamp_slim", "lamp_teal": "lamp_teal", "crossing_pole": "crossing_pole", "bus_stop": "bus_stop", "bench_green": "bench_green", "bench_wood": "bench_wood",
           "hoop_rail": "hoop_rail", "manhole": "manhole", "manhole_sq": "manhole_sq", "drain_grate": "drain_grate", "elec_cabinet": "elec_cabinet", "hydrant": "hydrant", "park_bin": "park_bin",
           "recycling_point": "recycling_point", "palm_trunk": "palm_trunk", "ey_cypress": "ey_cypress", "traffic_light": "traffic_light", "sign_stop": "sign_stop", "sign_yield": "sign_yield",
           **{k: k for k in ("tombstone", "trash_bag", "bin_240", "bin_walk", "pylon_hv", "kit_gas", "kit_gset")}}
POLES = {0: "wood", 1: "concrete", 2: "steel"}
FLAT = {"manhole", "manhole_sq", "drain_grate"}
TRUNK = 0.5  # metres from the middle of a trunk to the next thing
SOIL, PAVING = 4, 5  # classes of the ground cover
COVERS = {"lawn": 1, "dry": 2, "soil": SOIL, "sand": 3, "paved": PAVING}
TRAFO = (0.48, 6.25)  # how far behind its pole a transformer hangs, and how high
ON_PAVING = {"crossing_pole", "lamp_median", "lamp_green", "lamp_modern", "lamp_slim", "lamp_teal", "bench_green", "bench_wood", "bus_stop", "hoop_rail", "palm_trunk", "hydrant", "park_bin", "elec_cabinet", "traffic_light", "sign_stop", "sign_yield"}

FILMED = 14  # metres from the middle of a filmed street to its lamps


def filmed_lamps(places, kinds, roads):
    """Lamps along a street that was filmed are of the kind seen there; those of White City's own videos stay."""
    unknown = set(kinds) - {r.get("name") for r in roads}
    if unknown:
        raise SystemExit(f"data/facts/street_look.json: no such streets: {sorted(unknown)}")
    named = [r for r in roads if r.get("name") and len(r["pts"]) > 1]
    tree, out = STRtree([LineString(r["pts"]) for r in named]), {k: v for k, v in places.items() if k not in ("lamp_green", "lamp_modern")}
    for k in ("lamp_green", "lamp_modern"):
        for q in places.get(k, []):
            i = tree.nearest(Point(q[:2]))
            kind = kinds.get(named[i]["name"]) if tree.geometries[i].distance(Point(q[:2])) < FILMED else None
            if isinstance(kind, list):
                kind = next(c for lo, hi, c in kind if lo <= q[1] < hi)
            out.setdefault(kind or k, []).append(q)
    return out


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
        self.campus = Campus(self.T, self.buildings, asphalt)
        self.built = Built(self.T, Cells(union([asphalt, sidewalk])), Cells(asphalt), self.buildings, self.campus, [(poly([r]), c) for r, c in st["pools"]])
        sidewalk = union([sidewalk, self.built.apron(sidewalk).difference(asphalt)]).difference(self.campus.floor.shape)
        garden = union([poly(p) for p in st["paths"]] + [poly(p) for p in d["wc"]["paths"]]).difference(union([asphalt, sidewalk, self.built.paved.shape, self.campus.area.shape]))
        self.asphalt, self.sidewalk, self.garden = Cells(asphalt), Cells(sidewalk), Cells(garden)
        self.slab = Cells(sidewalk.difference(asphalt.buffer(0.15, join_style=2)).difference(self.pit))
        paint = {k: [poly(q) for q in v] for k, v in st["paint"].items()}
        self.paint = {"white": Cells(union([poly(s) for s in st["stripes"]] + paint.pop("white"))), **{k: Cells(union(v)) for k, v in paint.items()}}
        # streets laid with stones instead of asphalt, and pavements with their own colour
        look = read("data/facts/street_look.json")
        bricks = {r["id"]: look["bricks"][r["name"]] for r in roads if r.get("name") in look["bricks"]}
        laid = {**bricks, **self.built.roads}
        others = union([LineString(r["pts"]).buffer(r["w"] / 2 + 0.6) for r in roads if r["id"] not in laid])
        cars = [r for r in roads if r["id"] not in laid and r["class"] in PAVED - {"service"}]

        def mine(r):
            """The roadway of a street laid with stones. Bricks seen on film stop straight across, before the corner with a street of asphalt."""
            line, w = LineString(r["pts"]), r["w"] / 2 + 2
            if r["id"] not in bricks:
                return line.buffer(w).intersection(asphalt).difference(others)
            met = [(LineString(o["pts"]), o["w"] / 2) for o in cars]
            met = [(o, half) for o, half in met if o.distance(line) < 1]
            left = line.difference(union([o.intersection(line.buffer(1)).buffer(half + 4.5) for o, half in met]))
            ends = [Point(p).buffer(w) for p in (r["pts"][0], r["pts"][-1]) if left.distance(Point(p)) < 0.01]
            return union([left.buffer(w, cap_style="flat"), *ends]).intersection(asphalt).difference(union([o.buffer(half + 0.6) for o, half in met]))

        self.stones = {s: Cells(union([mine(r) for r in roads if laid.get(r["id"]) == s])) for s in sorted(set(laid.values()))}
        self.beds = Cells(union([poly(q) for i in lay["islands"] for q in i.get("bed", [])]))
        self.islands = Cells(union([poly(i["shape"]) for i in lay["islands"]]))
        self.rounds = Cells(union([poly(i["shape"]) for i in lay["islands"] if i["kind"] == "round"]))
        self.edging = Cells(self.islands.shape.buffer(-0.15).difference(self.beds.shape))
        self.rise = islands.rise([i["dome"] for i in lay["islands"] if "dome" in i])
        self.bodies = Cells(union([poly([b["ring"]]) for b in self.buildings] + [poly([self.karaso["ring"]])]).buffer(0.5))
        for shape, cls in ((union([poly(p) for p in d["wc"]["dirt"]]), SOIL), (self.built.all.shape, PAVING), (union([p.buffer(0.6) for p in self.built.pools]), PAVING), (union([poly([r]) for r in read("data/fixes/streets.json")["sand"]]), COVERS["sand"]), *((s, COVERS[k]) for k, s in self.built.covers)):
            cover_with(self.cover[1:-1, 1:-1], shape.buffer(g["coverStep"] / 4), a["x0"], a["y0"], g["coverStep"], cls)
        # the pavement round the centre is one design, whatever street it touches
        self.forecourt = poly([self.karaso["ring"]]).buffer(self.karaso["pavingReach"])
        # the way out of every door, with room to walk
        doorstep = Cells(union([poly(p).buffer(0.55) for p in st["steps"]]))
        self.places, self.shops = {k: [q for q in v if not doorstep.has(*q[:2]) and not self.campus.area.has(*q[:2])] for k, v in {**filmed_lamps(lay["places"], look["lamps"], roads), **self.built.standing}.items()}, d["shops"] + self.built.signs + self.campus.facts["signs"]
        self.trees = [t for t in lay["trees"] if a["x0"] <= t[0] < a["x1"] and a["y0"] <= t[1] < a["y1"] and not self.asphalt.has(t[0], t[1]) and not self.bodies.has(t[0], t[1]) and not doorstep.has(t[0], t[1])]
        self.trees = [t for t in self.trees if not self.campus.area.has(*t[:2])] + self.campus.trees
        street = [f for f in st["fences"] if not self.built.open.has(*f["pts"][len(f["pts"]) // 2][:2])]
        basins = [p.buffer(pools.RIM) for p in self.built.pools]
        parts = HouseParts([b for b in self.buildings if b["id"] not in self.built.replaced], d["wc"]["buildings"], self.T, Cells(union([asphalt, sidewalk, *basins])), street, doorstep, self.trees)
        plates = addresses.Signs([b for b in self.buildings if b["id"] not in self.built.replaced], roads).out
        for b in self.buildings:
            b.pop("numbers", None)
        for k, v in self.campus.places.items():
            self.places[k] = self.places.get(k, []) + v
        self.house_parts, patios = parts, Cells(union(parts.slabs).buffer(0.25))
        self.places.update(parts.places)
        self.trees = self.with_room([*basins, *parts.slabs, *(s.buffer(0.3) for s in self.built.sails), *(w.buffer(0.4) for w in self.built.noises)], lay["poles"])
        self.tree_kinds = [*d["wc"]["treeKinds"], *treekinds.MORE]
        known = [*self.campus.trees, *read("data/fixes/trees.json")["add"], *read("data/facts/meyasdim.json")["trees"]]
        print("  kinds of trees given by size and shape:", dict(treekinds.finer(self.trees, self.tree_kinds, known)))
        self.built.rest(parts.boxes)
        self.by = {}
        mean = lambda r: (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        for kind, items, where in (("kerbs", st["kerbs"], lambda k: ((k[0] + k[3]) / 2, (k[1] + k[4]) / 2)), ("buildings", [b for b in self.buildings if b["id"] not in self.built.replaced], lambda b: mean(b["ring"])), ("fences", street, lambda f: f["pts"][len(f["pts"]) // 2]),
                                   ("gates", [q for q in st["gates"] if not self.built.open.has(*q["at"][:2])], lambda q: q["at"]), ("trees", self.trees, lambda t: t), ("flags", self.built.flags + self.campus.flags, lambda q: q), ("plates", plates, lambda q: (q["x"], q["y"])), ("shops", self.shops, lambda s: (s["x"], s["y"])), ("wires", [w for w in st["wires"] if not self.campus.area.has(*w[:2])] + self.campus.kit.wires, lambda w: w), ("poles", lay["poles"], lambda p: p), ("bumps", st["bumps"], lambda b: b), ("names", self.names(d["wc"]["items"]["nameSigns"]), lambda q: (q["x"], q["y"])), ("rails", [self.rail(*q) for q in d["wc"]["items"]["rails"]], lambda q: q),
                                   ("rounds", [q for q in d["wc"]["items"]["roundSigns"] if self.sidewalk.has(*q[:2])], lambda q: q), ("plants", [q for q in st["plants"] if not self.campus.area.has(*q[:2]) and not self.built.all.has(*q[:2]) and not self.sidewalk.has(*q[:2]) and not self.built.paved.has(*q[:2]) and not patios.has(*q[:2]) and not self.edging.has(*q[:2])] + self.campus.plants, lambda p: p), ("cracks", st["cracks"], lambda c: c)):
            for q in items:
                p = where(q)
                self.by.setdefault((kind, int(p[0] // self.size), int(p[1] // self.size)), []).append(q)

    def with_room(self, shapes, poles):
        """Trees whose trunk does not come through a patio, a shade sail, a noise wall or something else that stands there."""
        things = [q[:2] for k, v in [*self.places.items(), *self.built.props.items()] if k not in FLAT for q in v] + [p[:2] for p in poles]
        taken, near = Cells(union(shapes)), cKDTree(things)
        return [t for t in self.trees if near.query(t[:2])[0] > TRUNK and not taken.has(*t[:2])]

    def names(self, signs):
        """Boards with street names on their own posts; none on a road or in a house."""
        return [{"name": name, "x": x, "y": y, "z": round(self.T.at(x, y) + SIDEWALK, 2), "dx": dx, "dy": dy} for x, y, dx, dy, name in signs if self.sidewalk.has(x, y) and not self.bodies.has(x, y)]

    def rail(self, ax, ay, bx, by, side):
        """A guard rail between two posts: middle, direction, share of the model's 4 m, rise per metre."""
        if side > 0:  # its front looks at the road
            ax, ay, bx, by = bx, by, ax, ay
        l, a, b = math.dist((ax, ay), (bx, by)), self.T.at(ax, ay), self.T.at(bx, by)
        return [round((ax + bx) / 2, 2), round((ay + by) / 2, 2), round((a + b) / 2, 2), round(math.atan2(by - ay, bx - ax), 3), round(l / 4, 3), round((b - a) / l, 3)]

    def turn(self, x, y):
        """Direction the paving is laid in: along the street, in steps of 5 degrees."""
        n = self.roads.near(x, y, None, 25)
        return math.radians(round(math.degrees(n[1] if n else 0) / 5) * 5 % 180)

    def lift(self, x, y):
        return self.campus.lift(x, y) if self.campus.area.has(x, y) else SIDEWALK if self.sidewalk.has(x, y) else self.rise(x, y) if self.beds.has(x, y) else 0

    def layers(self, x0, y0):
        here, out = box(x0, y0, x0 + self.size, y0 + self.size), {}

        def add(name, shape, lift, turned=False):
            turn = self.turn if turned is True else turned
            m = Mesh(self.T, lift, bool(turned))
            for p in pieces(shape.intersection(here), 0.003):
                m.lay(p, turn or None)
            r = pack(m, x0, y0)
            if r:
                out[name] = r

        floor = self.built.all.near(here)
        asphalt, garden = self.asphalt.near(here), self.garden.near(here).difference(floor)
        add("ground", here.difference(floor).difference(asphalt).difference(self.sidewalk.near(here)).difference(self.pit).difference(garden).difference(self.islands.near(here)), 0)
        add("ground:bed", self.beds.near(here), self.rise)
        stones = {s: c.near(here) for s, c in self.stones.items()}
        add("asphalt", asphalt.difference(union([self.pit, *stones.values()])), 0)
        for s, shape in stones.items():
            add(f"paving:{s}", shape, 0, True)
        slab = self.slab.near(here)
        by = {self.karaso["paving"]: pieces(slab.intersection(self.forecourt), 0.01)}
        for s, shape in self.built.pavements:
            by.setdefault(s, []).extend(pieces(slab.intersection(shape), 0.01))
        for p in pieces(slab.difference(union([self.forecourt, *(q[1] for q in self.built.pavements)])), 0.01):
            q = p.representative_point()
            n = self.roads.near(q.x, q.y, PAVED, 25)
            by.setdefault(self.styles[n[0]["id"]] if n else "mixed", []).append(p)
        by.setdefault(ISLAND_PAVING, []).extend(pieces(self.edging.near(here), 0.01))
        for s, ps in sorted(by.items()):
            if ps:
                add(f"paving:{s}", union(ps), SIDEWALK, True)
        add("path", garden, PATH, True)
        for k, v in self.built.floor.items():
            add(k, v.near(here), FLOOR)
        for k, v in self.campus.floors.items():
            add(f"{k}:campus", union(v), self.campus.lift, self.campus.turn if k.startswith("paving") else False)
        for k, v in sorted(self.paint.items()):
            add(f"paint:{k}", v.near(here).difference(union(list(stones.values()))) if k == "tar" else v.near(here), TAR if k == "tar" else MARK)
        return out

    def props(self, x0, y0):
        out = {}
        rails, rounds = (self.by.get((k, int(x0 // self.size), int(y0 // self.size)), []) for k in ("rails", "rounds"))
        if rails:
            out["guard_rail"] = rails
        if rounds:
            out["sign_round"] = [[x, y, round(self.T.at(x, y) + SIDEWALK, 2), round(math.atan2(dx, -dy), 3), 1] for x, y, dx, dy in rounds]
        for k, v in self.built.props.items():
            here = [q for q in v if x0 <= q[0] < x0 + self.size and y0 <= q[1] < y0 + self.size]
            if here:
                out[k] = here
        for k, v in self.places.items():
            for q in v if k in CLASSES else []:
                x, y = q[:2]
                if not (x0 <= x < x0 + self.size and y0 <= y < y0 + self.size):
                    continue
                if CLASSES[k] in ON_PAVING and (self.asphalt.has(x, y) or self.pit.contains(Point(x, y)) or k == "hoop_rail" and self.rounds.has(x, y)):
                    continue
                out.setdefault(CLASSES[k], []).append([round(x, 2), round(y, 2), q[2] if k == "kit_gset" else round(self.T.at(x, y) + self.lift(x, y), 2), round(q[3], 3), round(q[4] if len(q) > 4 else 1, 3)])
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
        for q, (x, y, turn, w, h, row, *up) in zip(a, here):
            q["x"], q["y"], q["z"] = (x - x0) * 100, (y - y0) * 100, (self.T.at(x, y) + self.lift(x, y) + (up[0] if up else 0)) * 100
            q["r"] = [int(turn / 2 / math.pi * 255.9) % 256, min(255, round(w / 3)), min(255, round(h / 3)), row]
        return b64(a)

    def cracks(self, here):
        return [[round(c[0], 2), round(c[1], 2), round(self.T.at(c[0], c[1]), 2), round(c[2], 3), round(c[3] / 100, 2), round(c[4] / 100, 2), int(c[5]), int(c[6])] for c in here if not any(stones.has(*c[:2]) for stones in self.stones.values())]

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
            "wires": here("wires"), "plants": self.plants(x0, y0, here("plants")), "cracks": self.cracks(here("cracks")), "shops": here("shops"), "bumps": here("bumps"), "names": here("names"), "plates": here("plates"), "flags": here("flags"),
            "boxes": self.built.boxes.get((ix, iy), {}), "shells": self.built.pack(ix, iy, x0, y0),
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
    write("public/world/index.json", {"size": size, "x0": a["x0"], "y0": a["y0"], "x1": a["x1"], "y1": a["y1"], "tiles": todo, "treeKinds": TOWN.tree_kinds,
                                      "spawn": [819, 268.2, -1.93], "landmarks": [{"name": "karaso", "at": karaso["origin"], "ring": karaso["ring"], "pit": karaso["pit"], "pitFloor": karaso["pitFloor"], "street": karaso["street"]}]})
    write("data/report/moves.json", {"note": "Houses that were not moved to GEY's position. Look at these by eye; put decisions in data/fixes/buildings.json.", "houses": step_in("2_layout")["report"]})
    distant = far.make(TOWN, b64)
    drawn = plan.make(TOWN)
    return f"{len(todo)} tiles, {sum(sizes) / 1e6:.1f} MB, largest {max(sizes) / 1e3:.0f} KB, distant copy {distant / 1e6:.1f} MB, drawn map {drawn / 1e3:.0f} KB; at the houses: " + ", ".join(f"{n} {k}" for k, n in TOWN.house_parts.count.items())
