"""Step 5: kerbs, crossings, garden walls with gates and paths, and the wires between the poles."""
import math

from common import Ground, lines, noise, pieces, poly, read, rings, step_in, step_out, union
from drape import Terrain
from shapely.geometry import LineString, Point, box
from shapely.ops import nearest_points
from shapely.strtree import STRtree

DRIVE = {"primary", "secondary", "tertiary", "residential", "living_street", "unclassified", "trunk"}
KERB_W, KERB_H, BLOCK = 0.15, 0.15, 1.0
STRIPE = 0.5
BAY, GATE = 3.0, 1.5


class Roads:
    def __init__(self, roads):
        self.seg, self.info = [], []
        for r in roads:
            for a, b in zip(r["pts"], r["pts"][1:]):
                if a != b:
                    self.seg.append(LineString([a, b]))
                    self.info.append((r, math.atan2(b[1] - a[1], b[0] - a[0])))
        self.tree = STRtree(self.seg)

    def near(self, x, y, only=None, reach=30):
        best, d0 = None, reach
        for k in self.tree.query(Point(x, y).buffer(reach)):
            if only and self.info[k][0]["class"] not in only:
                continue
            d = self.seg[k].distance(Point(x, y))
            if d < d0:
                best, d0 = k, d
        return None if best is None else (self.info[best][0], self.info[best][1], self.seg[best], d0)


def junctions(roads):
    ends = {}
    for r in roads:
        if r["class"] in DRIVE:
            for p in {tuple(r["pts"][0]), tuple(r["pts"][-1])}:
                k = (round(p[0]), round(p[1]))
                ends[k] = ends.get(k, 0) + 1
    return [k for k, n in ends.items() if n > 2]


def crossings(marks, roads, asphalt):
    """Zebra stripes from kerb to kerb, square to the road."""
    out, used = [], []
    for x, y, *_ in marks:
        n = roads.near(x, y, DRIVE, 9)
        if not n or any(math.dist((x, y), u) < 8 for u in used):
            continue
        a, c = n[1], nearest_points(n[2], Point(x, y))[0]
        ux, uy, vx, vy = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
        across = LineString([(c.x - vx * 9, c.y - vy * 9), (c.x + vx * 9, c.y + vy * 9)]).intersection(asphalt)
        L = [l for l in lines(across) if LineString(l).distance(c) < 0.2]
        if not L:
            continue
        s = sorted((p[0] - c.x) * vx + (p[1] - c.y) * vy for p in (L[0][0], L[0][-1]))
        if not 3 < s[1] - s[0] < 15:
            continue
        used.append((c.x, c.y))
        n_ = int((s[1] - s[0] - 0.4) // (2 * STRIPE))
        t0 = (s[0] + s[1]) / 2 - (n_ * 2 - 1) * STRIPE / 2
        for k in range(n_):
            t = t0 + k * 2 * STRIPE
            q = [(c.x + ux * u + vx * w, c.y + uy * u + vy * w) for u, w in ((-1.5, t), (1.5, t), (1.5, t + STRIPE), (-1.5, t + STRIPE))]
            out.append(poly([q]).intersection(asphalt))
    return out, used


def kerbs(asphalt, sidewalk, T, cross, joints, roads, stops):
    """Kerb stones along the pavement edge: red and white near crossings, corners and all along main streets, red and yellow at bus stops."""
    out = []
    near = lambda pts, x, y, r: any((p[0] - x) ** 2 + (p[1] - y) ** 2 < r * r for p in pts)
    for l in lines(asphalt.boundary.intersection(sidewalk.buffer(0.06)), 0.2):
        s = LineString(l)
        n = max(1, round(s.length / BLOCK))
        P = [s.interpolate(k / n, normalized=True) for k in range(n + 1)]
        for k in range(n):
            a, b = P[k], P[k + 1]
            d = a.distance(b)
            if d < 0.05:
                continue
            nx, ny = -(b.y - a.y) / d, (b.x - a.x) / d
            mx, my = (a.x + b.x) / 2, (a.y + b.y) / 2
            if asphalt.contains(Point(mx + nx * 0.08, my + ny * 0.08)):
                nx, ny = -nx, -ny
            r = roads.near(mx, my, DRIVE, 14)
            red = near(cross, mx, my, 9) or near(joints, mx, my, 15) or (r is not None and r[0]["w"] >= 10)
            stop = near(stops, mx, my, 9)
            out.append([round(a.x, 2), round(a.y, 2), round(T.at(a.x, a.y), 2), round(b.x, 2), round(b.y, 2), round(T.at(b.x, b.y), 2), round(nx, 2), round(ny, 2), (1 + 2 * (k % 2)) if stop else (1 + k % 2) if red else 0])
    return out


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


def fences(plots, buildings, paving, T, area):
    shapes = {b["id"]: poly([b["ring"]]) for b in buildings}
    doors = {b["id"]: b["doorAt"] for b in buildings if b.get("doorAt")}
    solid = union(list(shapes.values())).buffer(0.05)
    parts = [poly(p["rings"]) for p in plots]
    tree, out, paths = STRtree(parts), [], []
    near_paving = paving.buffer(0.45)
    for i, p in enumerate(plots):
        if not p["home"]:
            continue
        c = parts[i].centroid
        h = lambda k, c=c: noise(round(c.x) * 0.731 + k, round(c.y) * 0.173 + k)
        others = union([parts[k] for k in tree.query(parts[i].buffer(0.5)) if k != i]).buffer(0.45)
        mine_first = union([parts[k] for k in tree.query(parts[i].buffer(0.5)) if k < i and plots[k]["home"]]).buffer(0.45)
        door = next((doors[b] for b in p["buildings"] if b in doors), None)
        fronts = []
        for run in straight_runs(rings(parts[i])[0]):
            line = LineString(run)
            front = line.intersection(near_paving)
            side = line.difference(near_paving).intersection(others).difference(mine_first)
            rear = line.difference(near_paving).difference(others)
            for kind, geom in (("front", front), ("side", side), ("rear", rear)):
                for l in lines(geom.difference(solid) if kind != "front" else geom, 0.8):
                    (fronts if kind == "front" else out).append({"kind": kind, "line": LineString(l), "plot": p["id"], "h": h})
        gate = None
        if door and fronts:
            d = Point(door[0], door[1])
            f = min((f for f in fronts if f["line"].length > 3.2), key=lambda f: f["line"].distance(d), default=None)
            if f and f["line"].distance(d) < 30:
                s = min(max(f["line"].project(d), 1.4), f["line"].length - 1.4)
                g = f["line"].interpolate(s)
                a, b = f["line"].interpolate(s - 0.5), f["line"].interpolate(s + 0.5)
                gate = {"at": [round(g.x, 2), round(g.y, 2), round(T.at(g.x, g.y), 2)], "angle": round(math.atan2(b.y - a.y, b.x - a.x), 3)}
                hole = g.buffer(GATE / 2)
                fronts = [{**q, "line": LineString(l)} for q in fronts for l in lines(q["line"].difference(hole), 0.3)]
                bend = [(g.x, g.y), (g.x * 0.65 + (door[0] + door[2] * 2.5) * 0.35, g.y * 0.65 + (door[1] + door[3] * 2.5) * 0.35), (door[0] + door[2] * 1.4, door[1] + door[3] * 1.4), (door[0], door[1])]
                walk = LineString(bend).buffer(0.6, cap_style=2).intersection(parts[i].buffer(0.6)).difference(solid)
                if walk.length < 90:
                    paths.append(walk)
        for q in fronts:
            q["gate"] = gate
        out += fronts
    rec = []
    for f in out:
        line, h = f["line"], f["h"]
        inside = lambda x, y: area["x0"] <= x < area["x1"] and area["y0"] <= y < area["y1"]
        m = line.interpolate(0.5, normalized=True)
        if not inside(m.x, m.y):
            continue
        n = max(1, math.ceil(line.length / BAY - 0.2))
        pts = []
        for k in range(n + 1):
            q = line.interpolate(k / n, normalized=True)
            pts.append([round(q.x, 2), round(q.y, 2), round(T.at(q.x, q.y), 2)])
        pick = h(0) if f["kind"] == "front" else noise(pts[0][0], pts[0][1])
        rec.append({"kind": f["kind"], "pick": round(pick, 3), "tint": round(h(3), 3), "tint2": round(h(5), 3), "pts": pts})
    gates = {tuple(f["gate"]["at"]): {**f["gate"], "tint": round(f["h"](3), 3), "tint2": round(f["h"](5), 3), "pick": round(f["h"](0), 3)} for f in out if f.get("gate")}
    return rec, list(gates.values()), paths


def wires(poles):
    """Neighbouring poles of one street, each joined to its nearest two."""
    pairs = set()
    for i, p in enumerate(poles):
        near = sorted((math.dist(p[:2], q[:2]), j) for j, q in enumerate(poles) if j != i)[:2]
        pairs |= {(min(i, j), max(i, j)) for d, j in near if d < 60}
    return sorted(pairs)


def main():
    a, d, lay = read("data/config/area.json"), step_in("1_import"), step_in("2_layout")
    T, B = Terrain(a, step_in("3_ground")), step_in("4_buildings")
    frame = box(a["x0"], a["y0"], a["x1"], a["y1"])
    asphalt, sidewalk = union([poly(p) for p in lay["asphalt"]]), union([poly(p) for p in lay["sidewalk"]])
    pit = poly([read("data/facts/karaso.json")["pit"]])
    sidewalk = sidewalk.difference(pit)
    roads = Roads(d["wc"]["roads"])
    stripes, used = crossings(d["wc"]["crossings"], roads, asphalt)
    K = kerbs(asphalt.intersection(frame.buffer(2)), sidewalk.intersection(frame), T, used, junctions(d["wc"]["roads"]), roads, d["wc"]["places"].get("bus_stop", []))
    F, gates, paths = fences(lay["plots"], B, asphalt.union(sidewalk), T, a)
    walk = union(paths).difference(asphalt.union(sidewalk)) if paths else box(0, 0, 0, 0)
    poles = [p for p in d["wc"]["places"].get("power_pole", [])]
    step_out("5_street", {"crossings": [[round(x, 2), round(y, 2)] for x, y in used], "stripes": [rings(q) for s in stripes for q in pieces(s)], "kerbs": K, "fences": F, "gates": gates,
                          "paths": [rings(q) for q in pieces(walk, 0.2)], "wires": wires(poles)})
    return f"{len(used)} crossings, {len(K)} kerb stones, {len(F)} wall runs, {len(gates)} gates"
