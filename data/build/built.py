"""Things White City models piece by piece (playgrounds, courts, the pond ...): cut into tiles and set down on our ground."""
import base64
import math

import numpy as np
import shapely
from common import Cells, pieces, poly, read, union
from shapely import affinity, contains_xy, prepare
from shapely.geometry import MultiPoint, Point, Polygon, box
from shapely.strtree import STRtree

SOURCES = ["parks", "mall", "campus", "irus", "yard"]
FLOOR = 0.055  # how high a playground floor lies over the ground
WATER = 0.07   # the pond over its lowest bank
SINK = 0.13    # White City lays its loose paving 0.19 over the ground, we lay it 0.06
LOW = 0.35     # a kerb: each piece lies on the ground by itself
APRON = 3      # gaps of up to twice this between a pavement and a building are paved
TOUCH = 0.3    # pieces this close move up or down together
CREASE = 0.75  # edges sharper than about 40 degrees stay sharp
EDGES = {"cloth": -1, "heap": -1, "brick": 0.99999}  # cloth is all smooth; every face of a round brick wall is laid flat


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
    def __init__(self, T, keep_out):
        self.T, src = T, [read(f"data/in/wc/{n}.json") for n in SOURCES]
        self.floors(src, keep_out)
        self.signs = [s for d in src for s in d.get("signs", [])]
        self.covers = [(c["kind"], union([poly(p) for p in c["shapes"]])) for d in src for c in d.get("covers", [])]
        self.paved = Cells(union([s for kind, s in self.covers if kind == "paved"]))
        self.open = Cells(union([poly(p) for d in src for p in d.get("open", [])]))  # no garden walls here
        paved = [d["paved"] for d in src if "paved" in d]
        self.roads = {int(k): v for p in paved for k, v in p["roads"].items()}
        self.pavements = [(q["style"], poly(q["shape"])) for p in paved for q in p["pavements"]]
        self.standing = {k: v for d in src for k, v in d.get("standing", {}).items()}
        self.replaced = {k for d in src for k in d.get("replaces", [])}
        self.boxes, self.shells, self.props, self.block = {}, {}, {}, Polygon()
        for d in src:
            self.stand(d.get("boxes", {}), d.get("rigid"))
            self.stand(d.get("each", {}), each=True)
            for q in d.get("sheets", []):
                self.sheet(q)
            moved = [self.shell(s, d.get("rigid")) for s in d.get("shells", [])]
            if d.get("rigid"):
                self.block = union([self.block, *(m[0] for m in moved)])
            for name, items in d.get("props", {}).items():
                for q in items:
                    self.put(name, q, moved)
            for x, y, _, yaw, small in d.get("swings", []):
                self.props.setdefault("swing_baby" if small else "swing_seat", []).append([x, y, round(T.at(x, y) + FLOOR + 2.24, 2), yaw, 1])

    def floors(self, src, keep_out):
        """What was laid last lies on top; everything below is cut away, so nothing flickers."""
        top, by, self.pond = [], {}, []
        for d in src:
            items = [(f["kind"], f["color"], poly([f["ring"]])) for f in d.get("floors", [])] + [("floor", "#eceae2", poly(r)) for r in d.get("lines", [])]
            for kind, color, p in reversed(items):
                free = p.difference(union([q for q in top if q.intersects(p)])).difference(keep_out.near(p))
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

    def stand(self, by, rigid=False, each=False):
        """Boxes that touch are one thing and keep their shape; only kerbs follow the ground one by one."""
        rows = [(s, b) for s, v in by.items() for b in v]
        low = [b[2] + b[6] - b[3] < LOW for _, b in rows]
        big = [k for k, q in enumerate(low) if not q]
        gap = [self.T.at(b[0], b[1]) - b[3] for _, b in rows]
        if each:
            pass
        elif rigid:
            gap = [0] * len(rows)
        elif big:
            group, mean = together([footprint(rows[k][1]) for k in big]), {}
            for k, g in zip(big, group):
                mean.setdefault(g, []).append(gap[k])
            for k, g in zip(big, group):
                gap[k] = sum(mean[g]) / len(mean[g])
        for (s, b), up in zip(rows, gap):
            self.boxes.setdefault(self.tile(b[0], b[1]), {}).setdefault(s, []).append([round(b[0], 2), round(b[1], 2), round(b[2] + up, 2), b[4], b[5], b[6], b[7], *b[8:]])

    def sheet(self, s):
        """Loose paving follows our ground; where White City raises it on a terrace it keeps its height, with a soft change between."""
        v = np.array(s["v"], float)
        near = np.clip(1 - (v[:, 2] - v[:, 3] - 0.37) / 0.5, 0, 1)
        v[:, 2] += near * (np.array([self.T.at(x, y) for x, y in v[:, :2]]) - v[:, 3]) - SINK
        tris = v[np.array(s["idx"]).reshape(-1, 3)][:, :, :3]
        mid = tris.mean(1)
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
        return MultiPoint(v[:, :2]).convex_hull, up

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
            if (a, b) == (ix, iy):
                out[surface] = pack(list_, x0, y0, EDGES.get(surface, CREASE))
        for shape, z in self.pond:
            c = shape.centroid
            if self.tile(c.x, c.y) == (ix, iy):
                t = np.array([[(*p, z) for p in list(q.exterior.coords)[:3]] for q in shapely.constrained_delaunay_triangles(shape).geoms])
                turn = (t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0]) < 0
                t[turn] = t[turn][:, ::-1]
                out["water"] = pack([(t, rgb("#2c3b26"))], x0, y0, CREASE)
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
