"""Garden walls and fences: along GEY's plots with what White City built there, and White City's own where GEY has no plot."""
import math

from common import Cells, border, lines, pieces, poly, read, rings, union
from treekinds import dice
from shapely import line_merge, prepare
from shapely.geometry import LineString, MultiLineString, Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree

BAY, GATE = 3.0, 1.5
LEAST, SHARE = 2.2, 4.0  # metres of street wall a gate needs; how much further than a gate of its own a shared one may be


def straight_runs(ring):
    """Ring split where it turns more than 25 degrees."""
    n = len(ring)
    turn = []
    for i in range(n):
        a, b, c = ring[i - 1], ring[i], ring[(i + 1) % n]
        d = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
        turn.append(abs((d + math.pi) % (2 * math.pi) - math.pi) > 0.44)
    start = turn.index(True) if True in turn else 0
    run, out = [ring[start]], []
    for k in range(1, n + 1):
        i = (start + k) % n
        run.append(ring[i])
        if turn[i] or k == n:
            out.append(run)
            run = [ring[i]]
    return out


class WallTypes:
    """What White City built along each metre of garden boundary."""

    def __init__(self, d, gardens):
        self.gardens = gardens
        self.kinds, self.colors, self.bays = d["kinds"], d["colors"], d["bays"]
        self.lines = [LineString([b[:2], b[2:4]]) for b in self.bays]
        self.tree = STRtree(self.lines)

    def look(self, a, b, front):
        """Kind and colours of a stretch of wall: what the aerial photo shows there, or else the nearest wall White City built."""
        seen = self.gardens.wall(a, b, front)
        q = self.at(a, b, front) if seen is None else None
        return seen or (self.fields(q) if q else None)

    def at(self, a, b, front):
        """The nearest bay that runs the same way, street walls first on a street front."""
        m, l = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), math.dist(a[:2], b[:2]) or 1
        for reach in (4, 12, 40):
            best = None
            for i in self.tree.query(m.buffer(reach)):
                q = self.bays[i]
                along = abs((q[2] - q[0]) * (b[0] - a[0]) + (q[3] - q[1]) * (b[1] - a[1])) / (l * (self.lines[i].length or 1))
                score = self.lines[i].distance(m) + (0 if along > 0.8 else 3) + (0 if q[5] == front else 2.5)
                if best is None or score < best[0]:
                    best = (score, q)
            if best and best[0] < reach:
                return best[1]
        return None

    def fields(self, q):
        return {**self.kinds[q[4]], "color": self.colors[q[6]], "tint": self.colors[q[7]]}


def open_gate(fronts, door, solid, T, within=None, gates=()):
    """Cut a gate into the street wall in front of a door and lay a path to it. A gate close by does for a second house on the same plot."""
    d, ahead = Point(door[0], door[1]), Point(door[0] + door[2] * 4, door[1] + door[3] * 4)
    f = min((f for f in fronts if f["line"].length > LEAST), key=lambda f: f["line"].distance(ahead), default=None)
    old = min(gates, key=lambda q: math.dist(q["at"][:2], door[:2]), default=None)
    if old and (not f or math.dist(old["at"][:2], door[:2]) < f["line"].distance(d) + SHARE):
        gate, g = None, Point(old["at"][:2])
    elif not f or f["line"].distance(d) > 30:
        return fronts, None, None
    else:
        room = min(1.4, f["line"].length / 2 - 0.5)
        s = min(max(f["line"].project(ahead), room), f["line"].length - room)
        g, a, b = (f["line"].interpolate(v) for v in (s, s - 0.5, s + 0.5))
        gate = {"at": [round(g.x, 2), round(g.y, 2), round(T.at(g.x, g.y), 2)], "angle": round(math.atan2(b.y - a.y, b.x - a.x), 3)}
        hole = g.buffer(GATE / 2)
        fronts = [{**q, "line": LineString(l)} for q in fronts for l in lines(q["line"].difference(hole), 0.3)]
    bend = [(g.x, g.y), (g.x * 0.65 + (door[0] + door[2] * 2.5) * 0.35, g.y * 0.65 + (door[1] + door[3] * 2.5) * 0.35), (door[0] + door[2] * 1.4, door[1] + door[3] * 1.4), (door[0], door[1])]
    walk = LineString(bend).buffer(0.6, cap_style=2)
    if within:
        walk = walk.intersection(within)
    walk = walk.difference(solid.near(walk))
    return fronts, gate, walk if walk.length < 90 else None


def leftover(out, paths, parts, doors, done, types, solid, T):
    """Garden walls where GEY has no plot: White City's own, with a gate for every house there."""
    # `open` in the street fixes: ground where the aerial shows no wall
    covered = Cells(union([p.buffer(2.5) for p in parts] + [poly([r]) for r in read("data/fixes/streets.json")["open"]]))
    mine, town = [], border()
    prepare(town)
    for front in (1, 0):
        L = [l for q, l in zip(types.bays, types.lines) if q[5] == front and l.length > 0.05 and not covered.has(*l.interpolate(0.5, normalized=True).coords[0]) and town.contains(l)]
        for l in lines(line_merge(MultiLineString(L)), 0.8) if L else []:
            for run in bends(l):
                line = LineString(run)
                mine += [{"kind": "front" if front else "rear", "line": LineString(c), "plot": None} for c in lines(line.difference(solid.near(line, 1)), 0.8)]
    fronts = [f for f in mine if f["kind"] == "front"]
    out += [f for f in mine if f["kind"] != "front"]
    tree, cut = STRtree([f["line"] for f in fronts]), {}
    for b, door in doors.items():
        near = tree.query(Point(door[0], door[1]).buffer(25)) if b not in done and fronts else []
        # only a wall in front of the door, not the neighbour's behind the house
        near = [k for k in near if (lambda p: (p.x - door[0]) * door[2] + (p.y - door[1]) * door[3] > 0.5)(nearest_points(fronts[k]["line"], Point(door[0], door[1]))[0])]
        if near:
            k = min(near, key=lambda k: fronts[k]["line"].distance(Point(door[0], door[1])))
            cut.setdefault(k, []).append(door)
    for k, f in enumerate(fronts):
        now = [f]
        for door in cut.get(k, []):
            now, gate, walk = open_gate(now, door, solid, T)
            if gate:
                now[0].setdefault("gate", gate) if "gate" not in now[0] else out.append({"kind": "gate", "line": None, "gate": gate})
            if walk:
                paths.append(walk)
        out += now


def bends(line):
    """A line split where it turns more than 25 degrees."""
    run, out = [line[0]], []
    for a, b, c in zip(line, line[1:], line[2:]):
        run.append(b)
        d = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
        if abs((d + math.pi) % (2 * math.pi) - math.pi) > 0.44:
            out.append(run)
            run = [b]
    return out + [run + [line[-1]]]


REED, PICKET, ALUMINIUM = "#aca08a", "#efece4", "#8d9194"
FIELD_STONE = ["#b3aa98", "#bdb29c", "#a69e8f"]


def as_filmed(rec, gates):
    """The mix of garden walls the 2021 drive shows, which White City's types lack: field stone, reed mats, white pickets, grey metal slats
    and climbers that hang over the top. Which wall has what is a guess (by place, always the same); heights and lines stay. A gate follows its wall."""
    ends = []
    for f in rec:
        if not f.get("wall"):
            continue
        old, (x, y) = (f["wall"], f["h"], f.get("panel"), f.get("ph")), f["pts"][0][:2]
        r, s, t = (dice(x * 10, y * 10, k) for k in (31, 32, 33))
        stone, panel, new = f["wall"] == "stone", f.get("panel"), {}
        if stone and not panel and not f.get("hedge"):
            new = {"wall": "rubble"} if r < 0.55 else {}
        elif stone and panel == "rail":
            new = {"wall": "rubble", "panel": "picket", "tint": PICKET, "h": 0.75, "ph": 0.85} if r < 0.14 else {"wall": "rubble", "h": max(f["h"], 0.55), "ph": min(f["ph"], 0.95)} if r < 0.42 else {"wall": "rubble", "panel": "reed", "tint": REED, "h": 0.7, "ph": 1.2} if r < 0.52 else {}
        elif stone and panel == "slat":
            new = {"panel": "slat", "tint": ALUMINIUM} if r < 0.34 else {"wall": "rubble", "h": 0.8, "ph": 0.9} if r < 0.55 else {"panel": "reed", "tint": REED} if r < 0.68 else {}
        elif panel == "slat":
            new = {"tint": ALUMINIUM} if r < 0.48 else {"panel": "reed", "tint": REED} if r < 0.6 else {}
        elif panel == "rail":
            new = {"panel": "picket", "tint": PICKET} if r < 0.25 else {}
        elif not panel and not f.get("hedge") and 0.8 < f["h"] < 1.4:
            new = {"panel": "slat", "ph": 0.6, "tint": ALUMINIUM} if r < 0.12 else {"panel": "reed", "ph": 0.9, "tint": REED} if r < 0.2 else {}
        if new.get("wall") == "rubble":
            new["color"] = FIELD_STONE[int(s * 3)]
        f.update(new)
        if f["kind"] == "front" and not f.get("hedge") and f["h"] + f.get("ph", 0) > 1 and t < 0.24:
            f["climber"] = ["leaf", "pink", "leaf", "purple"][int(t / 0.06)]
        ends.append((f, old))
    tree = STRtree([LineString([p[:2] for p in f["pts"]]) for f, _ in ends])
    for g in gates:
        i = tree.nearest(Point(g["at"][:2])) if ends else None
        if i is not None and ends[i][1] == (g.get("wall"), g["h"], g.get("panel"), g.get("ph")):
            g.update({k: ends[i][0][k] for k in ("wall", "h", "panel", "ph", "color", "tint") if k in ends[i][0]})


def one_kind(look, least=3):
    """Stretches of fewer bays than `least` take the type of their longer neighbour, the shortest first."""
    while True:
        runs, k = [], 0
        while k < len(look):
            e = k
            while e + 1 < len(look) and look[e + 1] == look[k]:
                e += 1
            runs.append((k, e + 1))
            k = e + 1
        short = [r for r in runs if r[1] - r[0] < least]
        if len(runs) < 2 or not short:
            return
        i = runs.index(min(short, key=lambda r: r[1] - r[0]))
        a, b = runs[max((j for j in (i - 1, i + 1) if 0 <= j < len(runs)), key=lambda j: runs[j][1] - runs[j][0])]
        look[runs[i][0]:runs[i][1]] = [look[a]] * (runs[i][1] - runs[i][0])


def fences(plots, buildings, paving, T, area, types):
    shapes = {b["id"]: poly([b["ring"]]) for b in buildings}
    doors = {b["id"]: b["doorAt"] for b in buildings if b.get("doorAt")}
    solid = union(list(shapes.values())).buffer(0.05)
    parts = [max(pieces(poly(p["rings"]), 0), key=lambda q: q.area) for p in plots]
    tree, out, paths = STRtree(parts), [], []
    open_ = types.gardens.openings()
    near_paving, solid = Cells(paving.buffer(0.45)), Cells(solid)
    for i, p in enumerate(plots):
        if not p["home"]:
            continue
        others = union([parts[k] for k in tree.query(parts[i].buffer(0.5)) if k != i]).buffer(0.45)
        mine_first = union([parts[k] for k in tree.query(parts[i].buffer(0.5)) if k < i and plots[k]["home"]]).buffer(0.45)
        fronts = []
        for run in straight_runs(rings(parts[i])[0]):
            line = LineString(run).difference(open_)
            if line.is_empty:
                continue
            by_road, body = near_paving.near(line, 1), solid.near(line, 1)
            front = line.intersection(by_road)
            side = line.difference(by_road).intersection(others).difference(mine_first)
            rear = line.difference(by_road).difference(others)
            for kind, geom in (("front", front), ("side", side), ("rear", rear)):
                for l in lines(geom.difference(body) if kind != "front" else geom, 0.8):
                    (fronts if kind == "front" else out).append({"kind": kind, "line": LineString(l), "plot": p["id"]})
        cut = []
        for door in [doors[b] for b in p["buildings"] if b in doors] if fronts else []:
            fronts, gate, walk = open_gate(fronts, door, solid, T, parts[i].buffer(0.6), cut)
            if walk:
                paths.append(walk)
            if gate:
                cut.append(gate)
        out += [{"kind": "gate", "line": None, "gate": g} for g in cut]
        out += fronts
    leftover(out, paths, parts, doors, {b for p in plots if p["home"] for b in p["buildings"]}, types, solid, T)
    rec = []
    for f in out:
        line = f["line"]
        if line is None:
            continue
        inside = lambda x, y: area["x0"] <= x < area["x1"] and area["y0"] <= y < area["y1"]
        m = line.interpolate(0.5, normalized=True)
        if not inside(m.x, m.y):
            continue
        n = max(1, math.ceil(line.length / BAY - 0.2))
        pts = []
        for k in range(n + 1):
            q = line.interpolate(k / n, normalized=True)
            pts.append([round(q.x, 2), round(q.y, 2), round(T.at(q.x, q.y), 2)])
        # One record per stretch of the same type; a short odd stretch follows the longer one beside it.
        look = [types.look(pts[k], pts[k + 1], int(f["kind"] == "front")) for k in range(n)]
        one_kind(look)
        k = 0
        while k < n:
            e = k
            while e + 1 < n and look[e + 1] == look[k]:
                e += 1
            if look[k]:
                rec.append({"kind": f["kind"], **look[k], "pts": pts[k:e + 2]})
            k = e + 1
    gates = {}
    for f in out:
        g = f.get("gate")
        if g:
            x, y, c, s = *g["at"][:2], math.cos(g["angle"]), math.sin(g["angle"])
            q = types.look((x - c, y - s), (x + c, y + s), 1)
            if q:
                gates[tuple(g["at"])] = {**g, **q}
    as_filmed(rec, gates.values())
    return rec, list(gates.values()), paths
