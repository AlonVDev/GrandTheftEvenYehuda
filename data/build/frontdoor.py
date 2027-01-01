"""Where a front door goes: on the wall towards the street its plot opens to, clear of corners, windows and neighbours.

White City put every door 1.4 m from the corner nearest to any road, so most stood at a corner and many on a side or back wall.
Nothing we have shows the real doors of the whole town, so this is a rule, and a guess. A door known from a photo or a video stays: KNOWN and data/fixes."""
import heapq
import math

import hadassim
import shapely
from common import DRIVE, Cells, noise, pieces, poly, read
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

STEP, CORNER = 0.25, 1.1         # metres between the places tried, and from the middle of a door to a corner of the house
EASY = 2.0                       # nearer to a corner than this looks squeezed
AT_STREET = 1.0                  # metres: a side of a plot this close to the pavement is its front
BESIDE = 14                      # metres from the front of a plot to the middle of its street
OPEN = 5.0                       # metres of open air a front door likes to have before it
TURN, FAR, RISE, SQUEEZED, SHUT_IN, WINDOW, SMALL, ROUND, MIDDLE, TREE = 7, 0.12, 4, 3, 6, 0.8, 2, 4, 3, 5  # what each fault costs
LOW = 2.3                        # metres: a window that begins lower is in the way of a door
LESSER = {"service": 8, "pedestrian": 12, "footway": 20, "path": 20, "track": 15}  # metres a way without traffic counts as further
TALL, SHUTTERED, SIDE = ("drain", "drainb", "duct"), ("old", "tus"), 0.55  # parts as high as the wall; window kits with side shutters and their width


def known():
    """Houses whose door was seen in a photo or a video."""
    return {int(k) for k, q in read("data/fixes/buildings.json")["replace"].items() if q.get("door")} | {f["id"] for f in hadassim.facts("houses")}


def on_window(openings, e, t, room):
    return [q for q in openings if q[0] == e and q[2] - q[4] / 2 < LOW and abs(q[1] - t) < q[3] / 2 + room]


def swap(b, e, t, old=None):
    """The windows of a house whose door goes to t on wall e: a shop window there gets narrower, another one goes to where the door was."""
    R, hit, out = b["ring"], on_window(b["openings"], e, t, 0.55), []
    for q in b["openings"]:
        if q in hit:
            if q[5] != "shop":
                continue
            a, c = max(((q[1] - q[3] / 2, t - 0.65), (t + 0.65, q[1] + q[3] / 2)), key=lambda s: s[1] - s[0])
            if c - a < 1:
                continue
            q = [e, round((a + c) / 2, 2), q[2], round(c - a, 2), *q[4:]]
        out.append(q)
    if old:
        long = math.dist(R[old[0]], R[(old[0] + 1) % len(R)])
        for q in hit:
            at, w = min(max(old[1], q[3] / 2 + 0.5), long - q[3] / 2 - 0.5), q[3]
            alone = all(o[0] != old[0] or abs(o[2] - q[2]) > (o[4] + q[4]) / 2 or abs(o[1] - at) > (o[3] + w) / 2 + 0.5 for o in out)
            if q[5] != "shop" and long > w + 1 and alone and (old[0] != e or abs(at - t) > w / 2 + 0.9):
                out.append([old[0], round(at, 2), *q[2:]])
                break
    return out


def beside_windows(parts, ring, holes):
    """Pipes and boxes that would run across a window or its shutters move next to them, or go when the wall has no room."""
    out = []
    for e, t, up, kind in parts:
        a, c = ring[e], ring[(e + 1) % len(ring)]
        long = math.dist(a, c)
        taken = [(q[1] - q[3] / 2 - m, q[1] + q[3] / 2 + m) for q in holes if q[0] == e and (kind in TALL or abs(q[2] - up) < q[4] / 2 + 0.35)
                 for m in [(0.14 if kind in TALL else 0.32) + (SIDE if str(q[5]).startswith(SHUTTERED) else 0)]]
        clear = lambda v: 0.1 < v < long - 0.1 and not any(p < v < q for p, q in taken)
        spots = [v for v in [t, *(x for s in taken for x in s)] if clear(v)]
        if spots:
            out.append([e, round(min(spots, key=lambda v: abs(v - t)), 2), up, kind])
    return out


class Fronts:
    """The street side of every house, and the best places for its door."""

    def __init__(self, buildings, plots, paving, roads, T, trees):
        self.T, self.known = T, known()
        self.shapes = [poly([b["ring"]]) for b in buildings]
        self.own = {b["id"]: k for k, b in enumerate(buildings)}
        self.tree = STRtree(self.shapes)
        self.trees = cKDTree([t[:2] for t in trees])
        roads = [r for r in roads if r["class"] in DRIVE or r["class"] in LESSER]
        self.ways, self.names = [(LineString(r["pts"]), 0 if r["class"] in DRIVE else LESSER[r["class"]]) for r in roads], [r.get("name") for r in roads]
        self.lines = STRtree([w for w, _ in self.ways])
        pave, self.fronts = Cells(paving.buffer(AT_STREET)), {}
        for p in plots:
            edge = max(pieces(poly(p["rings"]), 0), key=lambda q: q.area).exterior
            front = edge.intersection(pave.near(edge, 1))
            for i in p["buildings"]:
                if front.length > 2:
                    self.fronts[i] = front

    def goal(self, b):
        """What the door should look at: the side of the plot along the street of the house, or that street itself. Of a corner plot the street of the address counts, or else the nearer one."""
        shape, front = self.shapes[self.own[b["id"]]], self.fronts.get(b["id"])
        near = [k for k in self.lines.query(shape.buffer(90)) if front is None or self.ways[k][0].distance(front) < BESIDE]
        streets = {q[1] for q in b.get("numbers", ())}
        near = [k for k in near if self.names[k] in streets] or near
        k = min(near, key=lambda k: (self.ways[k][0].distance(shape) + self.ways[k][1], k), default=None)
        if k is None:
            return front
        way = self.ways[k][0]
        if front is None:
            return way
        mine = front.intersection(way.buffer(front.distance(way) + 4))
        return mine if mine.length > 1.5 else front

    def places(self, b, fences=()):
        """Every place for the door as (cost, edge, metres along it, x, y, nx, ny, rise), the best first."""
        k, R, goal, spots = self.own[b["id"]], b["ring"], self.goal(b), []
        if goal is None:
            return
        shape, turn = self.shapes[k], 1 if poly([R]).exterior.is_ccw else -1
        others = [self.shapes[j] for j in self.tree.query(shape.buffer(OPEN + 1)) if j != k]
        for e, a in enumerate(R):
            c = R[(e + 1) % len(R)]
            L = math.dist(a, c)
            if L < 2 * CORNER:
                continue
            ux, uy = (c[0] - a[0]) / L, (c[1] - a[1]) / L
            n = int((L - 2 * CORNER) / STEP)
            # not every door in the exact middle: each house has its own favourite place
            like = L * (0.35 + 0.3 * noise(R[0][0], R[0][1]))
            for i in range(n + 1):
                t = CORNER + (L - 2 * CORNER) * (i / n if n else 0.5)
                spots.append((e, t, a[0] + ux * t, a[1] + uy * t, uy * turn, -ux * turn, SQUEEZED * max(0, EASY - min(t, L - t)) + (SMALL if L < 3 else 0) + MIDDLE * abs(t - like) / L))
        ends = shapely.get_coordinates(shapely.shortest_line(shapely.points([s[2:4] for s in spots]), goal)).reshape(-1, 2, 2)[:, 1].tolist() if spots else []
        # a tree in the photo stays, so the steps and the first metres of the path keep clear of it
        ways = [[(x + nx * d, y + ny * d) for d in (1, 2.5, 4)] for _, _, x, y, nx, ny, _ in spots]
        heap, trees = [], (self.trees.query(ways)[0] < 1.5).any(axis=1) if spots else []
        for (e, t, x, y, nx, ny, cost), (gx, gy), tree in zip(spots, ends, trees):
            far = math.dist((x, y), (gx, gy)) or 0.01
            rise = b["base"] - self.T.at(x + nx * 1.2, y + ny * 1.2)
            cost += TURN * (1 - ((gx - x) * nx + (gy - y) * ny) / far) + FAR * far + RISE * max(0, rise - 0.5) + (WINDOW if on_window(b["openings"], e, t, 0.55) else 0)
            cost += TREE * bool(tree)
            heap.append((cost, 0, e, t, x, y, nx, ny, rise, gx, gy))
        heapq.heapify(heap)
        # what stands in front of a place is looked at only when nothing cheaper is left
        while heap:
            cost, seen, e, t, x, y, nx, ny, rise, gx, gy = heapq.heappop(heap)
            if seen:
                yield cost, e, t, x, y, nx, ny, rise
                continue
            here, ahead = Point(x, y), LineString([(x + nx * 0.2, y + ny * 0.2), (x + nx * OPEN, y + ny * OPEN)])
            sight = min((s.distance(here) for s in others if s.intersects(ahead)), default=OPEN)
            if ahead.intersects(shape):
                sight = min(sight, ahead.intersection(shape).distance(here))
            for f in fences:
                if f.intersects(ahead):
                    sight = min(sight, f.intersection(ahead).distance(here) + 2)
            if sight > 0.5:
                walk = LineString([(x + nx * 0.3, y + ny * 0.3), (gx, gy)])
                cost += SHUT_IN * (1 - min(sight, OPEN) / OPEN) + (ROUND if walk.intersection(shape).length > 0.5 else 0)
                heapq.heappush(heap, (cost, 1, e, t, x, y, nx, ny, rise, gx, gy))

    def best(self, b, now):
        """The door and the windows of a house with its door in the best place, before garden walls are known. `now` is the old door."""
        spot = None if b["id"] in self.known and now else next(iter(self.places(b)), None)
        if not spot:
            return now
        _, e, t, x, y, nx, ny, rise = spot
        return {"door": [e, round(t, 2)], "doorAt": [round(x, 2), round(y, 2), round(nx, 3), round(ny, 3), round(b["base"] - rise, 2)], "openings": swap(b, e, t, now.get("door"))}
