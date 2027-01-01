"""The places Amit filmed on foot, the Hadassim school, the entrance of the mall and HaMeyasdim Street beside the library: ground, paving, furniture, plants and the look of the buildings, all from PLACES."""
import math

import frontparts
import numpy as np
import shopparts
from common import Cells, pieces, poly, read, union
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from yardparts import PARTS, Kit

PLACES = ["data/facts/hadassim.json", "data/facts/mall.json", "data/facts/meyasdim.json"]
FLOOR = 0.055
KERB = 0.15   # height and width of a kerb stone: a pavement is level with it and stops beside it
TALL = 3      # metres: windows higher than this belong to the upper floor
BAR = 0.02


def facts(key):
    """One list of the facts of every place, joined."""
    return [q for p in PLACES for q in read(p).get(key, [])]


def reshape(cm, x0, y0, step):
    """Corrects the ground grid, in centimetres: a rise, or a level that slopes from west to east, each fading out round its area."""
    for q in facts("ground"):
        area, keep = poly([q["area"]]), poly([q["keep"]]) if "keep" in q else Polygon()
        ax, ay, bx, by = area.buffer(q["fade"]).bounds
        for j in range(math.ceil((ay - y0) / step), int((by - y0) / step) + 1):
            for i in range(math.ceil((ax - x0) / step), int((bx - x0) / step) + 1):
                p = Point(x0 + i * step, y0 + j * step)
                w = 0 if keep.covers(p) else max(0, 1 - area.distance(p) / q["fade"])
                to = cm[j][i] + q["rise"] * 100 if "rise" in q else float(np.interp(p.x, *zip(*q["level"]))) * 100
                cm[j][i] = round(cm[j][i] + (to - cm[j][i]) * w)


def edge(ring, e):
    """Start, direction, outward normal and length of one wall."""
    a, c = ring[e], ring[(e + 1) % len(ring)]
    l = math.dist(a, c)
    ux, uy, s = (c[0] - a[0]) / l, (c[1] - a[1]) / l, 1 if poly([ring]).exterior.is_ccw else -1
    return a, (ux, uy), (uy * s, -ux * s), l


def series(rows):
    """Windows written as a row: the first place, the distance to the next one and how many."""
    for r in rows:
        for i in range(r.get("n", 1)):
            yield {**r, "t": r["t"] + i * r.get("every", 0)}


def houses(out):
    """Walls, windows, heights and roofs corrected from the video, inside the outlines of the aerial."""
    by = {b["id"]: b for b in out}
    for f in facts("houses"):
        b = by.get(f["id"])
        if b is None:  # a part of a building that stands lower than the rest
            b = {**by[f["of"]], "id": f["id"], "annex": True, "openings": [], "numbers": []}
            out.append(b)
        if "ring" in f:
            b["ring"] = f["ring"]
        for k in ("door", "doorAt", "rect", "wings", "pits", "parts"):
            if k not in f.get("stay", []):
                b.pop(k, None)
        b.update({k: v for k, v in f.items() if k in ("base", "top", "roof", "roofColor", "wall", "wings", "panels", "frame", "floors", "material", "low", "annex")})
        drawn = {o["edge"] for o in f["openings"]} | set(f.get("bare", []))
        rest = [] if "ring" in f else [[o[0], o[1], o[2] - (f.get("drop", 0) if o[2] > TALL else 0), *o[3:]] for o in b["openings"] if o[0] not in drawn and o[2] + o[4] / 2 < b["top"] - b["base"] - 0.1]
        b["openings"] = rest + [[o["edge"], round(o["t"], 2), o["up"], o["w"], o["h"], o.get("kit", ""), 0] for o in series(f["openings"])]


def trim(kit, f, b):
    """What stands out of the walls: pillars, slabs, sills and the bars in front of windows."""
    def on(e, t, up, l, h, out, color, surface="paint"):
        a, u, n, _ = edge(b["ring"], e)
        kit.at(a[0] + u[0] * t + n[0] * out / 2, a[1] + u[1] * t + n[1] * out / 2, math.degrees(math.atan2(u[1], u[0])), b["base"])
        kit.box(surface, 0, 0, up, l, out, h, color)

    for r in series(f.get("trim", [])):
        on(r["edge"], r["t"], r["up"], r["w"], r["h"], r["out"], r["color"], r.get("surface", "paint"))
    for o in series(f["openings"]):
        e, t, lo, w, h = o["edge"], o["t"], o["up"] - o["h"] / 2, o["w"], o["h"]
        if "bars" in o:
            n = round(w / 0.24)
            for i in range(n + 1):
                on(e, t - w / 2 + i * w / n, lo, BAR, h, 0.05, o["bars"])
            for up in (0.02, h - 0.05):
                on(e, t, lo + up, w, 0.03, 0.05, o["bars"])
        if "sill" in o:
            on(e, t, lo - 0.08, w + 0.16, 0.08, 0.07, o["sill"])
            on(e, t, lo + h, w + 0.16, 0.08, 0.04, o["sill"])
            for k in (-1, 1):
                on(e, t + k * (w / 2 + 0.04), lo, 0.08, h, 0.04, o["sill"])
        for v in o.get("rungs", []):
            on(e, t, lo + v, w, 0.06, 0.03, "#eeeeea")
        for v in o.get("posts", []):
            on(e, t + v, lo, 0.07, h, 0.03, "#eeeeea")


class Campus:
    def __init__(self, T, buildings, asphalt):
        self.T, self.facts = T, {k: facts(k) for k in ("level", "floors", "covers", "houses", "parts", "palms", "manholes", "trees", "plants", "beds", "cut", "signs", "flags", "props")}
        self.turns = [(union([poly([r]) for r in (q["areas"] if "areas" in q else [q["area"]])]), math.radians(q["turn"])) for q in map(read, PLACES)]
        self.area = Cells(union([p for p, _ in self.turns]))
        self.strips = [(poly([q["ring"]]), q) for q in self.facts["level"]]
        bodies, taken = union([poly([b["ring"]]) for b in buildings if self.area.shape.intersects(poly([b["ring"]]))]), []
        self.floors, walks, road = {}, [], asphalt.buffer(KERB, join_style=2)
        for q in reversed(self.facts["floors"]):  # what is written later lies on top
            p = (poly([q["ring"]]) if "ring" in q else LineString(q["line"]).buffer(q["width"] / 2, cap_style=2, join_style=2)).difference(union([bodies, *taken]))
            if q.get("walk"):
                p = p.difference(road)
                walks.append(p)
            taken.append(p)
            self.floors.setdefault(q["kind"], []).append(p)
        self.floor, self.walks = Cells(union(taken)), Cells(union(walks))
        self.covers = [(q["kind"], poly([q["ring"]])) for q in self.facts["covers"]]
        self.kit = Kit(self.ground)
        by = {b["id"]: b for b in buildings}
        for f in self.facts["houses"]:
            trim(self.kit, f, by[f["id"]])
        self.places = {"palm_trunk": self.facts["palms"], "manhole": self.facts["manholes"]}
        for name, *q in self.facts["props"]:
            self.places.setdefault(name, []).append(q)
        for name, *values in self.facts["parts"]:
            opts = values.pop() if values and isinstance(values[-1], dict) else {}
            self.kit.base = opts.pop("base", None)
            {**PARTS, **frontparts.PARTS, **shopparts.PARTS}[name](self.kit, *values, **opts)
        self.flags = [[x, y, round(self.ground(x, y) + up, 2), *q] for x, y, up, *q in self.facts["flags"]]
        self.trees = [[*q[:2], 0, *q[2:]] for q in self.facts["trees"]]
        self.plants = [[*q[:2], (i * 2.4) % 6.28, *q[2:5], q[5] if len(q) > 5 else 0] for i, q in enumerate([*self.facts["plants"], *self.beds()])]

    def over(self, x, y):
        """How far a surface lies over the ground grid: behind a retaining wall it is level, the grid slopes there. A strip
        has the height of the ground at its `x` or `y`, or heights of its own along `along`."""
        for p, q in self.strips:
            if p.covers(Point(x, y)):
                to = float(np.interp((x, y)[q["along"]], *zip(*q["z"]))) if "z" in q else self.T.at(q.get("x", x), q.get("y", y))
                return max(0, to - self.T.at(x, y))
        return 0

    def lift(self, x, y):
        return self.over(x, y) + (KERB if self.walks.has(x, y) else FLOOR if self.floor.has(x, y) else 0)

    def ground(self, x, y):
        return self.T.at(x, y) + self.lift(x, y)

    def turn(self, x, y):
        """Direction the paving is laid in."""
        return next((a for p, a in self.turns if p.distance(Point(x, y)) < 1), 0)

    def beds(self):
        """Plants spread over the flower beds, the same ones in every build."""
        for i, q in enumerate(self.facts["beds"]):
            rnd, p = np.random.default_rng(i + 1), poly([q["ring"]])
            x0, y0, x1, y1 = p.bounds
            for x in np.arange(x0, x1, q["every"]):
                for y in np.arange(y0, y1, q["every"]):
                    a, b = x + rnd.random() * q["every"] * 0.7, y + rnd.random() * q["every"] * 0.7
                    kind, s = q["rows"][int(rnd.integers(len(q["rows"])))], 0.8 + 0.4 * rnd.random()
                    if p.covers(Point(a, b)):
                        yield [round(a, 2), round(b, 2), round(q["w"] * s), round(q["h"] * s), kind]

    def clear(self, d):
        """Takes what White City had here out of its list."""
        out = lambda v: not self.area.has(*np.mean(v, 0)[:2])
        d["shells"] = [s for s in d["shells"] if out(s["v"])]
        for s in d["sheets"]:
            idx = np.array(s["idx"]).reshape(-1, 3)
            s["idx"] = [int(k) for t in idx if out([s["v"][k] for k in t]) for k in t]
        d["sheets"] = [s for s in d["sheets"] if s["idx"]]
        for c in d["covers"]:
            c["shapes"] = [[list(r.exterior.coords), *(list(h.coords) for h in r.interiors)] for s in c["shapes"] for r in pieces(poly(s).difference(self.area.shape))]


    def carve(self, d):
        """Cuts a corner out of what White City built, along the upright sides of a convex ring; the new corner is in the facts."""
        for ring in self.facts["cut"]:
            hole = poly([ring])
            sides = [(np.array(p), np.array([q[1] - p[1], p[0] - q[0]])) for p, q in zip(hole.exterior.coords, hole.exterior.coords[1:])]
            if not hole.exterior.is_ccw:
                sides = [(p, -n) for p, n in sides]
            away = lambda x, y: not hole.covers(Point(x, y))
            d["boxes"] = {s: [b for b in v if away(*b[:2])] for s, v in d["boxes"].items()}
            d["signs"] = [s for s in d["signs"] if away(s["x"], s["y"])]
            for s in d["shells"]:
                if not poly([[*map(tuple, (np.array(MultiPoint([p[:2] for p in s["v"]]).buffer(0.01).envelope.exterior.coords)))]]).intersects(hole):
                    continue
                v, parts = [], []
                for surface, color, idx in s["parts"]:
                    faces = [q for t in np.array(s["v"], float)[np.array(idx).reshape(-1, 3)] for q in outside(t, sides)]
                    if faces:
                        parts.append([surface, color, list(range(len(v), len(v) + 3 * len(faces)))])
                        v += [list(p) for q in faces for p in q]
                s["v"], s["parts"] = v, parts
            d["shells"] = [s for s in d["shells"] if s["parts"]]


def outside(tri, sides):
    """The triangles of what is left of one triangle outside a convex ring; a side is a point and its outward normal."""
    out, rest = [], [np.array(p) for p in tri]
    for p, n in sides:
        far = [float((q[:2] - p) @ n) for q in rest]
        if max(far) <= 1e-6:
            continue
        beyond, within = [], []
        for i, q in enumerate(rest):
            j = (i + 1) % len(rest)
            (beyond if far[i] > 0 else within).append(q)
            if (far[i] > 0) != (far[j] > 0):
                m = q + (rest[j] - q) * far[i] / (far[i] - far[j])
                beyond.append(m)
                within.append(m)
        out += [(beyond[0], beyond[i], beyond[i + 1]) for i in range(1, len(beyond) - 1)]
        rest = within
        if len(rest) < 3:
            return out
    return out
