"""The council's addresses (data/facts/addresses.json): names of the streets, which house has which numbers, and the signs on the walls."""
import math

from common import Cells, poly, read, union
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

AT, REACH = 3, 12                # metres from the council's point to the wall of its house; the far one only for a house without a number of its own
SIDE_ROOM = 6                    # metres a shed or greenhouse counts as further away than a house
UP, UP_FLATS, OVER = 1.95, 2.35, 2.38  # metres over the floor: beside a door, beside that of a block of flats, over a door
HALF = 0.24                      # half the width of a sign
ASIDE = (1.17, 0.95, 1.4, 1.7, 2.1, 2.6)  # metres from the middle of the door, the best first
STEP, AWAY, APART = 0.25, 8, 0.7  # metres between the places tried; what a wall that looks away from the street costs, in metres; metres between two signs


def rename(roads, signs):
    """Roads and street-name boards with the council's names."""
    names = read("data/facts/addresses.json")["streets"]
    lines = {}
    for r in roads:
        if r["name"] and len(r["pts"]) > 1:
            lines.setdefault(r["name"], []).append((LineString(r["pts"]), names.get(str(r["id"]), r["name"])))
    boards = [[x, y, dx, dy, min(lines[n], key=lambda q: q[0].distance(Point(x, y)))[1] if n in lines else n] for x, y, dx, dy, n in signs]
    return [{**r, "name": names.get(str(r["id"]), r["name"])} for r in roads], boards


def give(buildings):
    """Puts [number, street, x, y] on every building that has them, and returns the numbers without a building. A house whose front door is
    known to belong to one of its numbers (doorNumber in data/fixes/buildings.json) has that one first, with a fifth value."""
    shapes, by, later, alone = [poly([b["ring"]]) for b in buildings], {}, [], []
    tree = STRtree(shapes)
    for street, rows in read("data/facts/addresses.json")["numbers"].items():
        for number, x, y in rows:
            p = Point(x, y)
            far = {k: shapes[k].distance(p) for k in tree.query(p.buffer(REACH))}
            near = [k for k, d in far.items() if d <= REACH]
            k = min(near, key=lambda k: (far[k] + (SIDE_ROOM if buildings[k]["kind"] in ("shed", "greenhouse") else 0), k), default=None)
            if k is not None and far[k] <= AT:
                by.setdefault(k, []).append([number, street, x, y])
            else:
                later.append((k, [number, street, x, y]))
    own = {buildings[k].get("annexOf", buildings[k]["id"]) for k in by}
    for k, q in later:  # the number of an empty plot does not belong to the neighbour
        if k is None or buildings[k].get("annexOf", buildings[k]["id"]) in own:
            alone.append(q)
        else:
            by.setdefault(k, []).append(q)
    of = {b["id"]: k for k, b in enumerate(buildings)}
    for k in sorted(by):
        main = of.get(buildings[k].get("annexOf"))
        if main is not None and main not in by:  # a house with its number on a wing: one sign belongs at the front door
            x, y = shapes[main].centroid.coords[0]
            by[k].sort(key=lambda q: math.dist(q[2:4], (x, y)))
            by[main] = [by[k].pop(0)]
    for k, rows in by.items():
        if rows:
            known = buildings[k].get("doorNumber")
            buildings[k]["numbers"] = sorted(([*q, 1] if q[0] == known else q for q in rows), key=len, reverse=True)
    return alone


class Signs:
    """A sign for every number: the one of the front door beside it, the others on the wall towards their street, nearest to the council's point."""

    def __init__(self, buildings, roads):
        self.out, self.whole = [], Cells(union([poly([b["ring"]]) for b in buildings]))
        self.streets = {}
        for r in roads:
            if r["name"] and len(r["pts"]) > 1:
                self.streets.setdefault(r["name"], []).append(LineString(r["pts"]))
        for b in buildings:
            rows, placed = list(b.get("numbers", ())), []
            if rows and b.get("doorAt"):
                rows.sort(key=lambda q: (-len(q), math.dist(q[2:4], b["doorAt"][:2]), q))
                placed.append(self.beside(b, rows[0]))
                front, rows = rows[0][1], rows[1:]
            for q in rows:
                # the halves of a twin house may look at their street together, or one to each side
                spot = self.on_wall(b, q, placed, b["doorAt"][2:4] if b.get("doorAt") and q[1] == front else (0, 0))
                if spot:
                    placed.append(spot)

    def busy(self, b, e, up):
        return [(o[1], o[3] / 2) for o in b["openings"] if o[0] == e and abs(o[2] - up) < o[4] / 2 + 0.25] + [(q[1], 0.15) for q in b.get("parts", []) if q[0] == e and q[2] < up + 0.2]

    def nail(self, b, x, y, up, nx, ny, q):
        self.out.append({"x": round(x, 2), "y": round(y, 2), "z": round(b["base"] + up, 2), "nx": round(nx, 3), "ny": round(ny, 3), "number": q[0], "street": q[1]})
        return x, y

    def beside(self, b, q):
        """Clear of windows; over the door where there is no room beside it."""
        x, y, nx, ny = b["doorAt"][:4]
        e, t0 = b["door"][:2]
        a, c = b["ring"][e], b["ring"][(e + 1) % len(b["ring"])]
        l = math.dist(a, c)
        up = UP_FLATS if b["kind"] == "apartments" else UP
        busy = self.busy(b, e, up)
        for aside in ASIDE:
            for t in (t0 + aside, t0 - aside):
                if HALF + 0.05 < t < l - HALF - 0.05 and all(abs(t - o) > half + HALF + 0.05 for o, half in busy):
                    return self.nail(b, a[0] + (c[0] - a[0]) / l * t, a[1] + (c[1] - a[1]) / l * t, up, nx, ny, q)
        return self.nail(b, x, y, OVER, nx, ny, q)

    def on_wall(self, b, q, placed, ahead):
        here, R = Point(q[2], q[3]), b["ring"]
        street = min(self.streets.get(q[1], []), key=lambda s: s.distance(here), default=None)
        to = street.interpolate(street.project(here)).coords[0] if street else None
        sign, best = 1 if poly([R]).exterior.is_ccw else -1, None
        for e, a in enumerate(R):
            c = R[(e + 1) % len(R)]
            l = math.dist(a, c)
            n = int((l - 2 * HALF - 0.1) / STEP)
            if l < 2 * HALF + 0.1:
                continue
            ux, uy = (c[0] - a[0]) / l, (c[1] - a[1]) / l
            nx, ny, busy = uy * sign, -ux * sign, self.busy(b, e, UP) + ([(b["door"][1], 0.6)] if b.get("door") and b["door"][0] == e else [])
            for k in range(n + 1):
                t = HALF + 0.05 + k * STEP
                x, y = a[0] + ux * t, a[1] + uy * t
                if any(abs(t - o) <= half + HALF + 0.05 for o, half in busy) or any(math.dist(p, (x, y)) < APART for p in placed) or self.whole.has(x + nx * 0.6, y + ny * 0.6):
                    continue
                far = math.dist(to, (x, y)) if to else 0
                faces = max(ahead[0] * nx + ahead[1] * ny, ((to[0] - x) * nx + (to[1] - y) * ny) / far if far > 0.1 else 1)
                cost = math.dist(q[2:4], (x, y)) + AWAY * (1 - faces)
                if best is None or cost < best[0]:
                    best = cost, x, y, nx, ny
        return self.nail(b, *best[1:3], UP, *best[3:], q) if best else None
