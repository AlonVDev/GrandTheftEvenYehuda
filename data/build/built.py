"""Things White City models piece by piece (playgrounds, courts, the pond ...): cut into tiles and set down on our ground."""
import base64
import math

import numpy as np
import shapely
import pools
from common import BED, Cells, pieces, poly, read, union
from shapely import affinity, contains_xy, prepare
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.strtree import STRtree

SOURCES = ["parks", "mall", "campus", "irus", "yard", "boards"]
FLOOR = 0.055  # how high a playground floor lies over the ground
WATER = 0.07   # the pond over its lowest bank
SINK = 0.13    # White City lays its loose paving 0.19 over the ground, we lay it 0.06
LOW = 0.35     # a kerb: each piece lies on the ground by itself
APRON = 3      # gaps of up to twice this between a pavement and a building are paved
SAIL = 6       # square metres: cloth larger than this is a shade sail
TOUCH = 0.3    # pieces this close move up or down together
CREASE = 0.75  # edges sharper than about 40 degrees stay sharp
GATE_BACK = 9  # metres
INDOORS = 0.35  # metres: a wall this far inside a house stands in its rooms
STOREY = 2.6    # metres over the ground: what starts higher stands on a roof or a balcony
NOISE = ("#cdbda4", "#a6a299")
EDGES = {"cloth": -1, "goods": -1, "heap": -1, "brick": 0.99999}  # cloth is all smooth; every face of a round brick wall is laid flat


def b64(a):
    return base64.b64encode(a.tobytes()).decode()


def rgb(css):
    return [int(css[i : i + 2], 16) for i in (1, 3, 5)]


def footprint(b):
    return affinity.translate(affinity.rotate(box(-b[4] / 2, -b[5] / 2, b[4] / 2, b[5] / 2), b[7], origin=(0, 0), use_radians=True), b[0], b[1])


def together(shapes):
    """Number of its group for every shape; shapes that nearly touch share one."""
    up = list(range(len(shapes)))

    def root(k):
        while up[k] != k:
            up[k] = up[up[k]]
            k = up[k]
        return k

    near = [s.buffer(TOUCH / 2) for s in shapes]
    for a, b in zip(*STRtree(near).query(near, predicate="intersects")):
        up[root(a)] = root(b)
    return [root(k) for k in range(len(shapes))]


def cover_with(cover, shape, x0, y0, step, cls):
    """Give the ground cover one class wherever the middle of a cell lies in the shape."""
    ny, nx = cover.shape
    for p in pieces(shape, 0):
        ax, ay, bx, by = p.bounds
        i0, i1, j0, j1 = max(0, int((ax - x0) / step)), min(nx, int((bx - x0) / step) + 1), max(0, int((ay - y0) / step)), min(ny, int((by - y0) / step) + 1)
        if i0 < i1 and j0 < j1:
            prepare(p)
            X, Y = np.meshgrid(x0 + (np.arange(i0, i1) + 0.5) * step, y0 + (np.arange(j0, j1) + 0.5) * step)
            cover[j0:j1, i0:i1][contains_xy(p, X, Y)] = cls


class Built:
    def __init__(self, T, keep_out, asphalt, buildings, campus, basins):
        self.T, src = T, [read(f"data/in/wc/{n}.json") for n in SOURCES]
        houses, self.replaced = Cells(union([poly([b["ring"]]) for b in buildings])), {k for d in src for k in d.get("replaces", [])}
        # a wall drawn before a house was corrected must not run through its rooms
        self.rooms = Cells(union([poly([b["ring"]]).buffer(-INDOORS) for b in buildings if b["id"] not in self.replaced]))
        for q in read("data/fixes/built.json")["shift"]:
            self.shift(src[SOURCES.index(q["source"])], *q["at"], *q["by"])
        for q in read("data/fixes/built.json")["again"]:
            self.again(src[SOURCES.index(q["source"])], q)
        campus.clear(src[SOURCES.index("campus")])
        campus.carve(src[SOURCES.index("mall")])
        self.floors(src, keep_out, houses)
        self.all = Cells(union([self.all.shape, campus.floor.shape]))
        for q in read("data/fixes/built.json")["ponds"]:  # step 3 dug it out: the water goes under the banks, which make the shore
            p = poly([q["ring"]])
            self.pond.append((p.buffer(3), round(min(T.at(p.centroid.x + dx, p.centroid.y + dy) for dx in range(-24, 25, 4) for dy in range(-24, 25, 4)) + BED, 2)))
        raised = lambda q, x, y, z: round(z + (T.at(x, y) - q["land"] if q.get("land") is not None else 0), 2)
        self.signs = [{**{k: v for k, v in s.items() if k != "land"}, "z": raised(s, s["x"], s["y"], s["z"])} for d in src for s in d.get("signs", [])]
        gates = [self.gate(g, keep_out, asphalt, houses) for d in src for g in d.get("gates", [])]
        self.signs += [s for g in gates for s in g[1]]
        self.flags = [[*f["at"][:2], raised(f, *f["at"]), *(f[k] for k in ("yaw", "w", "h", "pole", "tilt"))] for d in src for f in d.get("flags", [])]
        self.covers = [(c["kind"], union([poly(p) for p in c["shapes"]])) for d in src for c in d.get("covers", [])] + campus.covers
        self.paved = Cells(union([s for kind, s in self.covers if kind == "paved"]))
        self.open = Cells(union([poly(p) for d in src for p in d.get("open", [])]))  # no garden walls here
        paved = [d["paved"] for d in src if "paved" in d]
        self.roads = {int(k): v for p in paved for k, v in p["roads"].items()}
        self.pavements = [(q["style"], poly(q["shape"])) for p in paved for q in p["pavements"]]
        self.standing = {k: v for d in src for k, v in d.get("standing", {}).items()}
        self.boxes, self.shells, self.props, self.block = {}, {}, {}, Polygon()
        self.sails, self.noises = [], []
        for d in src:
            self.stand(d.get("boxes", {}), d.get("rigid"), asphalt)
            off = self.loose(d.get("each", {}), asphalt, keep_out)
            self.rest([("paint", b[:3] + b[4:]) for b in d.get("roofs", [])])
            self.noise(d.get("noise", []), houses)
            self.rest([q for g in gates for q in g[0]] if "gates" in d else [])
            for q in d.get("sheets", []):
                self.sheet(q, asphalt, off)
            moved = [self.shell(s, d.get("rigid")) for s in d.get("shells", []) if d.get("rigid") or not asphalt.has(*np.mean(s["v"], 0)[:2])]
            if d.get("rigid"):
                self.block = union([self.block, *(m[0] for m in moved)])
            for name, items in d.get("props", {}).items():
                for q in items:
                    self.put(name, q, moved)
            for x, y, _, yaw, small in d.get("swings", []):
                self.props.setdefault("swing_baby" if small else "swing_seat", []).append([x, y, round(T.at(x, y) + FLOOR + 2.24, 2), yaw, 1])

        self.rest(campus.kit.boxes)
        for surface, color, tris in campus.kit.shapes:
            self.shells.setdefault((*self.tile(*tris[0, 0, :2]), surface), []).append((tris, rgb(color)))
        self.pools = [p for p, _ in basins if not any(q.intersects(p) for q, _ in self.pond)]
        for p, water in basins:
            for surface, color, tris in pools.build(p, T) if p in self.pools else []:
                self.shells.setdefault((*self.tile(p.centroid.x, p.centroid.y), surface), []).append((np.array(tris, float), rgb(color or water)))

    def shift(self, d, x, y, r, dx, dy):
        """Move the shells and boards of one place, and keep their height over the ground."""
        for s in d["shells"]:
            if math.dist(np.mean(s["v"], 0)[:2], (x, y)) < r:
                s["v"] = [[a + dx, b + dy, c] for a, b, c in s["v"]]
        for s in d["signs"]:
            if math.dist((s["x"], s["y"]), (x, y)) < r:
                up = self.T.at(s["x"] + dx, s["y"] + dy) - self.T.at(s["x"], s["y"])
                s.update(x=s["x"] + dx, y=s["y"] + dy, z=s["z"] + up)

    def again(self, d, q):
        """One sports ground drawn again from the aerial: what stood inside its area goes. A mark is a ring, or a line with a width."""
        area = poly([q["area"]])
        out = lambda x, y: not area.covers(Point(x, y))
        d["floors"] = [f for f in d["floors"] if out(*np.mean(f["ring"], 0))]
        d["lines"] = [r for r in d["lines"] if out(*np.mean(r[0], 0))]
        for name in d["props"]:
            d["props"][name] = [p for p in d["props"][name] if out(p[0], p[1])]
        for name, items in q["props"].items():
            d["props"].setdefault(name, []).extend(items)
        for m in q["marks"]:
            shape = poly([m["ring"]]) if "ring" in m else LineString(m["line"]).buffer(m["width"] / 2, quad_segs=2, join_style=2)
            d["floors"].append({"kind": "floor", "color": m["color"], "shape": shape, "ring": shape.exterior.coords})

    def floors(self, src, keep_out, houses):
        """What was laid last lies on top; everything below is cut away, so nothing flickers."""
        top, by, self.pond = [], {}, []
        for d in src:
            items = [(f["kind"], f["color"], f["shape"] if "shape" in f else poly([f["ring"]])) for f in d.get("floors", [])] + [("floor", "#eceae2", poly(r)) for r in d.get("lines", [])]
            for kind, color, p in reversed(items):
                free = p.difference(union([q for q in top if q.intersects(p)])).difference(union([keep_out.near(p), houses.near(p)]))
                top.append(p)
                if kind == "water":
                    self.pond.append((free, round(min(self.T.at(*c) for c in p.exterior.coords) + WATER, 2)))
                else:
                    by.setdefault(f"{kind}:{color}", []).append(free)
        self.floor, self.all = {k: Cells(union(v)) for k, v in sorted(by.items())}, Cells(union(top))

    def apron(self, sidewalk):
        """The pavement reaches the wall of a building that stands close to it."""
        near = sidewalk.intersection(self.block.buffer(9))
        return union([self.block, near]).buffer(APRON).buffer(-APRON).difference(self.block).buffer(-0.02).buffer(0.02)

    def lift(self, x, y):
        return FLOOR if self.all.has(x, y) else 0

    def tile(self, x, y):
        return int(x // 128), int(y // 128)

    def stand(self, by, rigid, asphalt):
        """Boxes that touch are one thing and keep their shape; only kerbs follow the ground one by one, and end at a road."""
        is_low = lambda b: b[2] + b[6] - b[3] < LOW
        rows = [(s, b) for s, v in by.items() for b in v if rigid or not (is_low(b) and asphalt.has(b[0], b[1]))]
        low = [is_low(b) for _, b in rows]
        big = [k for k, q in enumerate(low) if not q]
        gap = [self.T.at(b[0], b[1]) - b[3] for _, b in rows]
        if rigid:
            gap = [0] * len(rows)
        elif big:
            group, mean = together([footprint(rows[k][1]) for k in big]), {}
            for k, g in zip(big, group):
                mean.setdefault(g, []).append(gap[k])
            for k, g in zip(big, group):
                gap[k] = sum(mean[g]) / len(mean[g])
        self.set_down(rows, gap)

    def loose(self, by, asphalt, paving):
        """Things that each stand on the ground by themselves. A ring of kerb stones that reaches into a road goes as a whole, and a site fence stops at the pavement. Gives back where a ring was left out."""
        rows = [(s, b) for s, v in by.items() for b in v]
        low = [r for r in rows if r[1][6] < LOW]
        feet = [footprint(b) for _, b in low]
        rings = {}
        for r, foot, g in zip(low, feet, together(feet) if low else []):
            rings.setdefault(g, []).append((r, foot))
        away = [q for q in rings.values() if any(asphalt.has(*r[1][:2]) for r, _ in q)]
        gone = {id(r) for q in away for r, _ in q}
        keep = [r for r in rows if id(r) not in gone and (r[1][6] < LOW or not paving.has(*r[1][:2]))]
        self.set_down(keep, [self.T.at(b[0], b[1]) - b[3] for _, b in keep])
        return union([union([f for _, f in q]).convex_hull for q in away])

    def set_down(self, rows, gap):
        for (s, b), up in zip(rows, gap):
            if b[2] + up < self.T.at(b[0], b[1]) + STOREY and self.rooms.has(b[0], b[1]):
                continue
            self.boxes.setdefault(self.tile(b[0], b[1]), {}).setdefault(s, []).append([round(b[0], 2), round(b[1], 2), round(b[2] + up, 2), b[4], b[5], b[6], b[7], *b[8:]])

    def rest(self, rows):
        """Boxes that already have their height."""
        for s, b in rows:
            self.boxes.setdefault(self.tile(b[0], b[1]), {}).setdefault(s, []).append(b)

    def gate(self, g, paving, asphalt, houses):
        """A school gate in one piece on our ground. It steps back from the street until its pillars are off the road and, where the school leaves room, off the pavement."""
        ox, oy = g["out"]
        feet = [b[:2] for b in g["stone"]]
        clear = lambda x, y, r, road=paving: road.near(Point(x, y).buffer(r)).is_empty and houses.near(Point(x, y).buffer(r)).is_empty
        steps = [(k / 2, road, r) for road, r in ((paving, 0.7), (asphalt, 0.5)) for k in range(GATE_BACK * 2 + 1)]
        back = next((k for k, road, r in steps if all(clear(x - ox * k, y - oy * k, r, road) for x, y in feet)), 0)
        at = lambda b: [round(b[0] - ox * back, 2), round(b[1] - oy * back, 2)]
        up = float(sum(self.T.at(*at(f)) for f in feet)) / 2 - g["land"]
        rows = [(s, [*at(b), round(b[2] + up, 2), *b[4:]]) for s in ("stone", "paint") for b in g[s]]
        rows += [("paint", [*at(b), round(b[2] + float(self.T.at(*at(b))) - g["land"], 2), *b[4:]]) for b in g["each"] if clear(*at(b), 1.7)]
        return rows, [{**s, "x": at([s["x"], s["y"]])[0], "y": at([s["x"], s["y"]])[1], "z": round(s["z"] + up, 2)} for s in g["signs"]]

    def noise(self, pieces, houses):
        """A wall against traffic noise: bays of blocks between concrete posts, each level with its highest ground. None goes through a house."""
        for k in range(0, len(pieces) - 2, 3):
            a, b = pieces[k], pieces[k + 2]
            if math.dist(pieces[k][2:4], pieces[k + 1][:2]) + math.dist(pieces[k + 1][2:4], b[:2]) > 0.1:
                continue
            x, y, l, yaw = (a[0] + b[2]) / 2, (a[1] + b[3]) / 2, math.dist(a[:2], b[2:4]), math.atan2(b[3] - a[1], b[2] - a[0])
            low, high = sorted((self.T.at(*a[:2]), self.T.at(*b[2:4])))
            row = lambda px, py, foot, length, thick, top, color: [round(px, 2), round(py, 2), round(foot, 2), round(length, 2), thick, round(top - foot, 2), round(yaw, 3), color]
            bay = LineString([a[:2], b[2:4]])
            if houses.near(bay).intersects(bay):
                continue
            self.noises.append(bay)
            self.rest([("stone", row(x, y, low - 0.4, l + 0.05, 0.22, high + a[4] - 0.4, NOISE[0])), ("paint", row(*a[:2], low - 0.4, 0.32, 0.32, high + a[4] - 0.25, NOISE[1]))])

    def sheet(self, s, asphalt, off):
        """Loose paving ends at a road and follows our ground; where White City raises it on a terrace it keeps its height, with a soft change between."""
        v = np.array(s["v"], float)
        near = np.clip(1 - (v[:, 2] - v[:, 3] - 0.37) / 0.5, 0, 1)
        v[:, 2] += near * (np.array([self.T.at(x, y) for x, y in v[:, :2]]) - v[:, 3]) - SINK
        tris = v[np.array(s["idx"]).reshape(-1, 3)][:, :, :3]
        mid = tris.mean(1)
        stay = [k for k, m in enumerate(mid) if not asphalt.has(*m[:2]) and not off.covers(Point(m[:2]))]
        tris, mid = tris[stay], mid[stay]
        at = [self.tile(x, y) for x, y in mid[:, :2]]
        for t in sorted(set(at)):
            self.shells.setdefault((*t, s["surface"]), []).append((tris[[k for k, q in enumerate(at) if q == t]], rgb(s["color"])))

    def shell(self, s, rigid=False):
        v = np.array(s["v"], float)
        up = float(np.mean([self.T.at(x, y) for x, y, _ in v])) - s["land"]
        up = 0 if rigid else up
        v[:, 2] += up
        x, y = v[:, 0].mean(), v[:, 1].mean()
        for surface, color, idx in s["parts"]:
            self.shells.setdefault((*self.tile(x, y), surface), []).append((v[np.array(idx).reshape(-1, 3)], rgb(color)))
        hull = MultiPoint(v[:, :2]).convex_hull
        if s["parts"][0][0] == "cloth" and hull.area > SAIL:
            self.sails.append(hull)
        return hull, up

    def put(self, name, q, moved):
        x, y, z, yaw, size = q[:5]
        if name == "sail_mast":
            # its top holds a sail, its foot is in the ground
            up = min(moved, key=lambda m: m[0].distance(Point(x, y)))[1]
            foot = self.T.at(x, y) - 0.1
            z, size = foot, size + z + up - foot
        else:
            z = self.T.at(x, y) + self.lift(x, y)
        self.props.setdefault(name, []).append([round(x, 2), round(y, 2), round(z, 2), round(yaw, 3), round(size, 3)])

    def pack(self, ix, iy, x0, y0):
        out = {}
        for (a, b, surface), list_ in sorted(self.shells.items()):
            if (a, b) == (ix, iy) and surface != "water":
                out[surface] = pack(list_, x0, y0, EDGES.get(surface, CREASE))
        water = list(self.shells.get((ix, iy, "water"), []))
        for shape, z in self.pond:
            c = shape.centroid
            if self.tile(c.x, c.y) == (ix, iy):
                t = np.array([[(*p, z) for p in list(q.exterior.coords)[:3]] for q in shapely.constrained_delaunay_triangles(shape).geoms])
                turn = (t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0]) < 0
                t[turn] = t[turn][:, ::-1]
                water.append((t, rgb("#2c3b26")))
        if water:
            out["water"] = pack(water, x0, y0, CREASE)
        return out


def pack(parts, x0, y0, crease):
    """Loose triangles as shared corners: whole centimetres from the tile corner, normals and colours in bytes."""
    tris = np.concatenate([p[0] for p in parts])
    col = np.concatenate([np.repeat([p[1]], len(p[0]), 0) for p in parts])
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    size = np.linalg.norm(n, axis=1)
    ok = size > 1e-6
    tris, col, n, size = tris[ok], col[ok], n[ok], size[ok]
    unit, at, keys = n / size[:, None], {}, np.round(tris * 50).astype(int)
    for k, t in enumerate(keys):
        for p in t:
            at.setdefault(tuple(p), []).append(k)
    v, seen, idx = [], {}, []
    for k, t in enumerate(keys):
        for j, p in enumerate(t):
            near = [m for m in at[tuple(p)] if unit[m] @ unit[k] > crease]
            s = n[near].sum(0)
            s = np.round(s / (math.sqrt(s @ s) or 1) * 127).astype(int)
            row = (*np.round((tris[k, j] - [x0, y0, 0]) * 100).astype(int), *s, *col[k])
            if row not in seen:
                seen[row] = len(v)
                v.append(row)
            idx.append(seen[row])
    a = np.array(v)
    return {"count": len(v), "pos": b64(a[:, :3].astype(np.int16)), "nrm": b64(a[:, 3:6].astype(np.int8)), "col": b64(a[:, 6:].astype(np.uint8)), "idx": b64(np.array(idx, np.uint32 if len(v) > 65535 else np.uint16)), "wide": len(v) > 65535}
