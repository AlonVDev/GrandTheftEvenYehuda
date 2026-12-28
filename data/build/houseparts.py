"""White City's patios, carports, roof rooms, solar fields, wall panels, pergolas, gas cylinders, garden tables and house numbers
(data/in/wc/houses.json), moved along with our houses. What has no room at our house is left out."""
import math
from collections import Counter

import numpy as np
from common import poly, read
from shapely import affinity, prepare
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

SAME = 0.12           # metres the corners may be off when a house was only moved and turned
SLOPE, DROP = 0.75, 1.3  # a patio lies on ground no steeper than this, and no farther below or above the house floor
SLAB, HEAD = 0.15, 2.35  # a patio over its highest ground; its roof over that
TUCK = 0.3            # a patio may reach this far under the wall of the house
POST, BEAM = 0.1, (0.07, 0.14)
PERGOLA = {"wide": 3.2, "deep": 2.4, "high": 2.65, "from": 3.1, "slope": 0.6}
PLATE = {"up": 1.95, "flat": 2.35, "half": 0.24, "over": 2.38, "aside": (1.17, 0.95, 1.4, 1.7, 2.1, 2.6)}
TONE = {"stone": "#efe7d6", "wood": "#a8784f"}


def motion(old, new):
    """How a house got from White City's place to ours: a function for points, the turn, and whether its shape is the same."""
    P, Q = np.array(old), np.array(new)
    a, b = np.array(Polygon(P).centroid.coords[0]), np.array(Polygon(Q).centroid.coords[0])
    turn, same = 0.0, False
    if len(P) == len(Q):
        p, q = P - P.mean(0), Q - Q.mean(0)
        turn = math.atan2((p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum(), (p * q).sum())
        c, s = math.cos(turn), math.sin(turn)
        same = np.abs(p @ np.array([[c, s], [-s, c]]) - q).max() < SAME
        if same:
            a, b = P.mean(0), Q.mean(0)
    if not same:
        turn = 0.0
    c, s = math.cos(turn), math.sin(turn)
    return lambda x, y: (b[0] + (x - a[0]) * c - (y - a[1]) * s, b[1] + (x - a[0]) * s + (y - a[1]) * c), turn, same


def rect(x, y, w, d, yaw):
    return affinity.translate(affinity.rotate(box(-w / 2, -d / 2, w / 2, d / 2), yaw, origin=(0, 0), use_radians=True), x, y)


def corners(x, y, w, d, yaw, m=0.0):
    c, s = math.cos(yaw), math.sin(yaw)
    return [(x + u * (w / 2 + m) * c - v * (d / 2 + m) * s, y + u * (w / 2 + m) * s + v * (d / 2 + m) * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


class HouseParts:
    def __init__(self, buildings, before, T, paving, fences, steps, trees):
        self.T, self.paving, self.count = T, paving, Counter()
        self.boxes, self.places, self.plates, self.slabs = [], {"kit_gas": [], "kit_gset": []}, [], []
        self.rings = [Polygon(b["ring"]) for b in buildings]
        self.walls = [LineString([p[:2] for p in f["pts"]]) for f in fences]
        self.trunks = [Point(t[0], t[1]) for t in trees]
        self.bodies, self.fences, self.trees, self.steps = STRtree(self.rings), STRtree(self.walls), STRtree(self.trunks), steps
        rows, old = read("data/in/wc/houses.json")["houses"], {b["id"]: b["ring"] for b in before}
        for b, ring in zip(buildings, self.rings):
            q = rows.get(str(b["id"]))
            if q and b["id"] in old:
                prepare(ring)
                self.house(b, ring, q, *motion(old[b["id"]], b["ring"]))

    def house(self, b, ring, q, to, turn, same):
        flat = b["roof"] == 0 or (b["roof"] == 5 and same)
        rooms = [[*to(*r[:2]), *r[2:4], r[5] + turn] for r in q.get("rooms", [])] if flat else []
        rooms = [r for r in rooms if all(ring.covers(Point(p)) for p in corners(*r, 0.1))]
        self.count["roof rooms"] += len(rooms)
        if rooms:
            b["rooms"] = [[round(v, 3) for v in r] for r in rooms]
        solar = [[*to(*r[:2]), r[2] + turn] for r in q.get("solar", [])] if flat else []
        solar = [r for r in solar if all(ring.covers(Point(p)) for p in corners(r[0], r[1], 1.02, 1.7, r[2])) and not any(rect(*m).distance(Point(r[:2])) < 1.1 for m in rooms)]
        self.count["solar panels"] += len(solar)
        if solar:
            b["solar"] = [[round(v, 3) for v in r] for r in solar]
        for r in q.get("panels", []):
            self.panel(b, to(r[0], r[1]), to(r[2], r[3]), r[4])
        tables = [[*to(*r[:2]), r[2] + turn] for r in q.get("table", [])]
        for r in q.get("slabs", []):
            self.slab(b, [*to(*r[:2]), *r[2:4], r[4] + turn], r[5], r[6], r[7:], tables)
        for r in q.get("gas", []):
            x, y = to(*r[:2])
            z = self.T.at(x, y)
            if abs(z - b["base"]) < 1 and self.free(Point(x, y).buffer(0.25)):
                self.places["kit_gas"].append([round(x, 2), round(y, 2), round(z + 0.02, 2), round(r[2] + turn, 3), 1])
        if "pergola" in q and b.get("doorAt"):
            self.pergola(b, q["pergola"][2])
        if "number" in q and b.get("doorAt"):
            self.plate(b, *q["number"])

    def free(self, shape, steps=True):
        """No other wall, road, pavement or door step there."""
        return not (self.bodies.query(shape, "intersects").size or self.fences.query(shape, "intersects").size or not self.paving.near(shape).is_empty or (steps and not self.steps.near(shape).is_empty))

    def add(self, surface, x, y, z, l, w, h, yaw, color):
        self.boxes.append((surface, [round(x, 2), round(y, 2), round(z, 2), round(l, 2), round(w, 3), round(h, 2), round(yaw, 3), color]))

    def panel(self, b, p, q, kind):
        """Wood or stone on a free stretch of wall: edge, from, to."""
        R = b["ring"]
        for e, (a, c) in enumerate(zip(R, R[1:] + R[:1])):
            l = math.dist(a, c)
            if l < 1:
                continue
            ux, uy = (c[0] - a[0]) / l, (c[1] - a[1]) / l
            t = sorted((v[0] - a[0]) * ux + (v[1] - a[1]) * uy for v in (p, q))
            off = max(abs((v[1] - a[1]) * ux - (v[0] - a[0]) * uy) for v in (p, q))
            if off > 0.3 or t[0] < -0.2 or t[1] > l + 0.2:
                continue
            t = [max(0.02, t[0]), min(l - 0.02, t[1])]
            busy = [(o[1] - o[3] / 2, o[1] + o[3] / 2) for o in b["openings"] if o[0] == e] + ([(b["door"][1] - 0.7, b["door"][1] + 0.7)] if b.get("door") and b["door"][0] == e else [])
            if t[1] - t[0] > 0.6 and all(hi < t[0] or lo > t[1] for lo, hi in busy):
                b.setdefault("panels", []).append([e, round(t[0], 2), round(t[1], 2), kind, TONE[kind]])
                self.count["wall panels"] += 1
            return

    def slab(self, b, r, kind, color, roof, tables):
        x, y, w, d, yaw = r
        shape = rect(*r)
        if self.bodies.query(shape.buffer(-TUCK), "intersects").size or self.fences.query(shape.buffer(-0.05), "intersects").size or not self.paving.near(shape.buffer(-0.05)).is_empty:
            return
        spots = [(x + (u * w * math.cos(yaw) - v * d * math.sin(yaw)) / 2, y + (u * w * math.sin(yaw) + v * d * math.cos(yaw)) / 2) for u in (-1, 0, 1) for v in (-1, 0, 1)]
        g = [self.T.at(*p) for p in spots]
        lo, hi = min(g), max(g)
        if hi - lo > SLOPE or abs(hi - b["base"]) > DROP:
            return
        self.count[kind + "s"] += 1
        self.slabs.append(shape)
        top = hi + SLAB
        self.add("stone" if kind == "patio" and color != "#8a857b" else "paint", x, y, lo - 0.25, w, d, top - lo + 0.25, yaw, color)
        if roof and not self.trees.query(shape.buffer(0.3), "intersects").size:
            self.shed(b, r, max(hi, b["base"]) + HEAD if kind == "patio" else hi + 2.3, *roof)
        for q in tables:
            if shape.covers(Point(q[:2])) and self.steps.near(Point(q[:2]).buffer(0.9)).is_empty:
                self.places["kit_gset"].append([round(q[0], 2), round(q[1], 2), round(top, 2), round(q[2], 3), 1])

    def shed(self, b, r, z, kind, frame, cover):
        """Four posts, beams all round, and slats or a closed panel on top."""
        x, y, w, d, yaw = r
        c, s = math.cos(yaw), math.sin(yaw)
        at = lambda u, v: (x + u * c - v * s, y + u * s + v * c)
        self.count["roofs over them"] += 1
        for px, py in corners(*r, -0.1):
            foot = self.T.at(px, py) - 0.1
            self.add("paint", px, py, foot, POST, POST, z - foot, yaw, frame)
        for k in (-1, 1):
            self.add("paint", *at(0, k * (d / 2 - 0.1)), z, w + 0.1, *BEAM, yaw, frame)
            self.add("paint", *at(k * (w / 2 - 0.1), 0), z, d + 0.1, *BEAM, yaw + math.pi / 2, frame)
        if kind == "panel":
            self.add("paint", x, y, z + 0.14, w + 0.3, d + 0.3, 0.07, yaw, cover)
            return
        long = w >= d
        l, across = (w, d) if long else (d, w)
        n = round(l / 0.24)
        for k in range(n + 1):
            o = (k / n - 0.5) * l
            self.add("paint", *(at(o, 0) if long else at(0, o)), z + 0.14, across + 0.24, 0.045, 0.09, yaw + (math.pi / 2 if long else 0), cover)

    def pergola(self, b, color):
        """Two posts in front of the door, a beam on the wall and slats over the way in."""
        x, y, nx, ny = b["doorAt"][:4]
        W, D, H, z = PERGOLA["wide"], PERGOLA["deep"], PERGOLA["high"], b["base"]
        at = lambda u, v: (x - ny * u + nx * v, y + nx * u + ny * v)
        feet = [at(k * (W / 2 - 0.08), D - 0.08) for k in (-1, 1)]
        if b["top"] - z < PERGOLA["from"] or any(abs(self.T.at(*p) - z) > PERGOLA["slope"] for p in feet) or not all(self.free(Point(p).buffer(0.2)) for p in feet) or not self.free(Polygon([at(-W / 2, 0.2), at(W / 2, 0.2), at(W / 2, D), at(-W / 2, D)]), False):
            return
        if self.trees.query(Point(at(0, D / 2)).buffer(1.8), "intersects").size:
            return
        self.count["pergolas"] += 1
        b["pergola"] = True
        yaw = math.atan2(nx, -ny)
        for p in feet:
            foot = self.T.at(*p) - 0.1
            self.add("paint", *p, foot, 0.12, 0.12, z + H - foot, yaw, color)
        self.add("paint", *at(0, 0.05), z + H - 0.2, W, 0.08, 0.18, yaw, color)
        self.add("paint", *at(0, D - 0.08), z + H - 0.2, W + 0.3, 0.1, 0.2, yaw, color)
        for k in (-1, 1):
            self.add("paint", *at(k * (W / 2 - 0.08), D / 2 + 0.1), z + H - 0.2, D + 0.2, 0.1, 0.2, yaw + math.pi / 2, color)
        for k in range(8):
            self.add("paint", *at(0, 0.25 + 0.32 * k), z + H, W + 0.25, 0.05, 0.1, yaw, color)

    def plate(self, b, number, street):
        """The number beside the front door, clear of windows; over the door where there is no room."""
        x, y, nx, ny = b["doorAt"][:4]
        e, t0 = b["door"][:2]
        a, c = b["ring"][e], b["ring"][(e + 1) % len(b["ring"])]
        l = math.dist(a, c)
        ux, uy = (c[0] - a[0]) / l, (c[1] - a[1]) / l
        up = PLATE["flat"] if b["kind"] == "apartments" else PLATE["up"]
        busy = [(o[1], o[3] / 2) for o in b["openings"] if o[0] == e and abs(o[2] - up) < o[4] / 2 + 0.25] + [(q[1], 0.15) for q in b.get("parts", []) if q[0] == e and q[2] < up + 0.2]
        for aside in PLATE["aside"]:
            for t in (t0 + aside, t0 - aside):
                if PLATE["half"] + 0.05 < t < l - PLATE["half"] - 0.05 and all(abs(t - o) > half + PLATE["half"] + 0.05 for o, half in busy):
                    return self.nail(a[0] + ux * t, a[1] + uy * t, b["base"] + up, nx, ny, number, street)
        self.nail(x, y, b["base"] + PLATE["over"], nx, ny, number, street)

    def nail(self, x, y, z, nx, ny, number, street):
        self.count["house numbers"] += 1
        self.plates.append({"x": round(x, 2), "y": round(y, 2), "z": round(z, 2), "nx": round(nx, 3), "ny": round(ny, 3), "number": number, "street": street})
