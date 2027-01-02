"""Step 5: kerbs, crossings, garden walls with gates and paths, and the wires between the poles."""
import math

import details
import paint
import pools
import tidy
from common import DRIVE, Cells, lines, pieces, poly, read, rings, step_in, step_out, union
from drape import Terrain
from frontdoor import Fronts
from gardens import Gardens
from walls import WallTypes, fences
from scipy.spatial import cKDTree
from shapely import line_merge, prepare
from shapely.geometry import LinearRing, LineString, MultiLineString, Point, box
from shapely.ops import nearest_points
from shapely.strtree import STRtree

KERB_W, KERB_H, BLOCK, LONG = 0.15, 0.15, 1.0, 12.0
STRIPE = 0.5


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


def crossings(marks, fixes, roads, street, asphalt):
    """Zebra stripes from kerb to kerb: the ones seen in the aerial photo where they were seen, White City's marks square to
    the road. street: the asphalt with the islands that a crossing runs over."""
    out, used, lying = [], [], []
    gone = {tuple(g) for g in fixes["gone"]}
    lost = sorted(gone - {(m[0], m[1]) for m in marks})
    if lost:
        raise SystemExit(f"FAIL 5_street: data/fixes/crossings.json 'gone' names no White City mark: {lost[:10]}")
    jobs = [(x, y, a, l / 2 + 1.5) for x, y, a, l in sorted(fixes["seen"], key=lambda q: -q[3])]
    for x, y, *_ in marks:
        n = None if (x, y) in gone else roads.near(x, y, DRIVE, 9)
        if n:
            c = nearest_points(n[2], Point(x, y))[0]
            jobs.append((c.x, c.y, n[1] + math.pi / 2, None))
    for x, y, a, half in jobs:
        # another mark for the same crossing; two seen ones may meet at a corner
        if half is None and any(math.dist((x, y), u) < 8 for u in used):
            continue
        vx, vy, reach = math.cos(a), math.sin(a), half or 9
        across = LineString([(x - vx * reach, y - vy * reach), (x + vx * reach, y + vy * reach)])
        paved = asphalt.near(across, 2)
        across = across.intersection(street.near(across))
        L = [l for l in lines(across) if LineString(l).distance(Point(x, y)) < (1.5 if half else 0.2)]
        if not L:
            continue
        s = sorted((p[0] - x) * vx + (p[1] - y) * vy for p in (L[0][0], L[0][-1]))
        if not (2 if half else 3) < s[1] - s[0] < (20 if half else 15):
            continue
        m = (x + vx * (s[0] + s[1]) / 2, y + vy * (s[0] + s[1]) / 2)
        place = LineString([(x + vx * s[0], y + vy * s[0]), (x + vx * s[1], y + vy * s[1])]).buffer(1.5, cap_style="flat")
        others = [(q, b) for q, b in lying if q.intersects(place)]
        if any(place.intersection(q).area > (0.2 if abs(math.sin(a - b)) < 0.35 else 0.6) * min(place.area, q.area) for q, b in others):
            continue
        used.append(m if half else (x, y))
        lying.append((place, a))
        paved = paved.difference(union([q for q, _ in others])) if others else paved
        n_ = int((s[1] - s[0] - 0.4) // (2 * STRIPE))
        t0 = (s[0] + s[1]) / 2 - (n_ * 2 - 1) * STRIPE / 2
        for k in range(n_):
            t = t0 + k * 2 * STRIPE
            q = [(x + vy * u + vx * w, y - vx * u + vy * w) for u, w in ((-1.5, t), (1.5, t), (1.5, t + STRIPE), (-1.5, t + STRIPE))]
            out.append(poly([q]).intersection(paved))
    return out, used, [q for q, _ in lying]


def nearest(points):
    """Distance to the closest of many points."""
    tree = cKDTree(points) if len(points) else None
    return lambda x, y: tree.query((x, y))[0] if tree else math.inf


def kerbs(asphalt, sidewalk, T, cross, joints, roads, stops, paid, blue):
    """Kerb stones along the pavement edge: red and white near crossings, corners and all along main streets, red and yellow at
    bus stops, blue and white beside paid bays and at the points of `blue`, where that was seen. Plain stretches are joined into long pieces where the line and the ground are straight."""
    out = []
    to_cross, to_joint, to_stop = nearest(cross), nearest(joints), nearest([p[:2] for p in stops])
    to_paid, to_blue = nearest(paid), nearest(blue)
    edge = asphalt.shape.boundary
    prepare(edge)
    for l in lines(line_merge(MultiLineString(lines(edge.intersection(sidewalk.buffer(0.06))))), 0.2):
        s = LineString(l)
        n = max(1, round(s.length / BLOCK))
        P = [s.interpolate(k / n, normalized=True) for k in range(n + 1)]
        side = 0
        for k in range(n):
            a, b = P[k], P[k + 1]
            d = a.distance(b)
            if d < 0.05:
                continue
            nx, ny = -(b.y - a.y) / d, (b.x - a.x) / d
            mx, my = (a.x + b.x) / 2, (a.y + b.y) / 2
            side = side or (-1 if asphalt.has(mx + nx * 0.08, my + ny * 0.08) else 1)
            nx, ny = nx * side, ny * side
            r = roads.near(mx, my, DRIVE, 14)
            red = to_blue(mx, my) >= 2.6 and (to_cross(mx, my) < 9 or to_joint(mx, my) < 15 or (r is not None and r[0]["w"] >= 10))
            paint = (1 + 2 * (k % 2)) if to_stop(mx, my) < 14 else (1 + k % 2) if red else (2 + 2 * (k % 2)) if to_paid(mx, my) < 3 or to_blue(mx, my) < 2.6 else 0
            q = [a.x, a.y, T.at(a.x, a.y), b.x, b.y, T.at(b.x, b.y), nx, ny, paint]
            p = out[-1] if out else None
            if paint == 0 and p and p[8] == 0 and p[3] == q[0] and p[4] == q[1] and p[6] * nx + p[7] * ny > 0.9995:
                long, dz = math.dist(p[:2], (b.x, b.y)), (p[5] - p[2]) / math.dist(p[:2], p[3:5])
                if long < LONG and abs(p[2] + dz * long - q[5]) < 0.03:
                    p[3:6] = q[3:6]
                    p[6:8] = [-(p[4] - p[1]) / long * side, (p[3] - p[0]) / long * side]
                    continue
            out.append(q)
    return [[round(v, 2) for v in q] for q in out]


def island_kerbs(islands, T):
    """Every island has painted stones all round: black and white on a median, red and white elsewhere."""
    out = []
    for i in islands:
        dark = 5 if i["kind"] == "median" else 1
        ring = LineString([*i["shape"][0], i["shape"][0][0]])
        n = max(8, round(ring.length / (1.5 if dark == 5 else 0.75)) // 2 * 2)
        P = [ring.interpolate(k / n, normalized=True) for k in range(n)]
        turn = 1 if LinearRing(i["shape"][0]).is_ccw else -1
        for k in range(n):
            a, b = P[k], P[(k + 1) % n]
            d = a.distance(b)
            if d > 0.05:
                out.append([round(v, 2) for v in (a.x, a.y, T.at(a.x, a.y), b.x, b.y, T.at(b.x, b.y), -(b.y - a.y) / d * turn, (b.x - a.x) / d * turn, 2 if k % 2 else dark)])
    return out


def main():
    a, d, lay = read("data/config/area.json"), step_in("1_import"), step_in("2_layout")
    T, B = Terrain(a, step_in("3_ground")), step_in("4_buildings")
    frame = box(a["x0"], a["y0"], a["x1"], a["y1"])
    asphalt, sidewalk = union([poly(p) for p in lay["asphalt"]]), union([poly(p) for p in lay["sidewalk"]])
    pit = poly([read("data/facts/karaso.json")["pit"]])
    sidewalk = sidewalk.difference(pit)
    roads = Roads(d["wc"]["roads"])
    items, isles = d["wc"]["items"], lay["islands"]
    shapes = [{**i, "shape": poly(i["shape"])} for i in isles]
    small = union([i["shape"] for i in shapes if i["kind"] == "splitter"])
    stripes, used, lying = crossings(d["wc"]["crossings"], read("data/fixes/crossings.json"), roads, Cells(asphalt.union(small)), Cells(asphalt))
    K = kerbs(Cells(asphalt.intersection(frame.buffer(2))), sidewalk.intersection(frame), T, used, junctions(d["wc"]["roads"]), roads, lay["places"].get("bus_stop", []), [q[2:4] for q in items["bays"] if q[5]], read("data/fixes/streets.json")["paid"]) + island_kerbs(isles, T)
    bumps = paint.fit_bumps(items["bumps"], asphalt, used, shapes)
    painted, unpainted = paint.lay(paint.redrawn(items["paint"], read("data/fixes/streets.json")["streets"]), asphalt, shapes, lying, bumps)
    sidewalk = sidewalk.union(union([i["shape"] for i in shapes]))
    gardens = Gardens()
    paving, types, tar, walks = asphalt.union(sidewalk), WallTypes(read("data/in/wc/walls.json"), gardens), Cells(asphalt), Cells(sidewalk)
    deep = Cells(sidewalk.buffer(-0.3))
    # ways without asphalt stay free for a car
    ways = [LineString(r["pts"]).buffer(1.2) for r in d["wc"]["roads"] if r["class"] in DRIVE or r["class"] == "service"]
    # a door that has no room for its steps moves, and the gate and the path go with it
    fronts = Fronts(B, lay["plots"], paving, d["wc"]["roads"], T, lay["trees"] + lay["places"]["palm_trunk"])
    changed, _ = tidy.doors(B, tidy.walls(fences(lay["plots"], B, paving, T, a, types)[0], tar, deep, B)[0], tar, walks, lay["poles"], ways, T, fronts)
    for b in B:
        tidy.put_door(b, changed.get(b["id"], ()))
    F, gates, paths = fences(lay["plots"], B, paving, T, a, types)
    for q in read("data/fixes/buildings.json")["replace"].values():
        F += [{**f, "pts": [[x, y, round(T.at(x, y), 2)] for x, y in f["pts"]]} for f in q.get("fences", [])]
        gates += [{**g, "at": [*g["at"], round(T.at(*g["at"]), 2)]} for g in q.get("gates", [])]
    water = pools.basins(Cells(union([poly([b["ring"]]) for b in B])), Cells(paving))
    F, on_road, double = tidy.walls(F, tar, deep, [*B, *({"ring": list(p.exterior.coords)} for p, _ in water)])
    paths += [p.difference(union([poly([b["ring"]]) for b in B if poly([b["ring"]]).intersects(p)])) for p in gardens.paved()]
    paths = [p.difference(union([q.buffer(pools.RIM) for q, _ in water])) for p in paths]
    last, stairs = tidy.doors(B, F, tar, walks, lay["poles"], ways, T, fronts, settled=True)
    changed.update(last)
    none = sum(q is not None and q[1][5] == 2 for q in changed.values())
    walk = union(paths).difference(asphalt.union(sidewalk)) if paths else box(0, 0, 0, 0)
    solid = [walk, *stairs, *(p.buffer(pools.RIM) for p, _ in water)] + [LineString([p[:2] for p in f["pts"]]).buffer(0.2) for f in F] + [Point(g["at"][:2]).buffer(0.9) for g in gates]
    taken = Cells(solid, 12)
    plants, cut = details.with_room(lay["plants"] + gardens.plants(), taken)
    plants, aside, none_left = details.behind_walls(plants, F, [poly([b["ring"]]) for b in B])
    plants, again = details.with_room(plants, taken)
    step_out("5_street", {"pools": [[[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]], c] for p, c in water], "paint": painted, "bumps": [[*b, round(T.at(b[0], b[1]), 2)] for b in bumps], "crossings": [[round(x, 2), round(y, 2)] for x, y in used], "stripes": [rings(q) for s in stripes for q in pieces(s)], "kerbs": K, "fences": F, "gates": gates,
                          "paths": [rings(q) for q in pieces(walk, 0.2)], "wires": details.cables(lay["poles"], lay["spans"], B, Cells(asphalt), T),
                          "plants": plants, "doors": changed, "steps": [rings(q) for s in stairs for q in pieces(s)], "cracks": details.stand_apart(d["wc"]["details"]["cracks"], Cells(asphalt.difference(pit)), [c[:2] for c in used])})
    return f"{len(used)} crossings, {len(isles)} islands, {len(bumps)} speed bumps, {sum(map(len, painted.values()))} painted shapes ({unpainted} had no room), {len(K)} kerb stones, {len(F)} wall runs, {len(gates)} gates, {len(plants)} plants ({cut + again + none_left} had no room, {aside} moved or cut to stay behind their wall), {on_road} wall bays were on a road or in a house, {double} beside another wall, {len(changed)} doors with turned steps or another place, {none} without room for steps"
