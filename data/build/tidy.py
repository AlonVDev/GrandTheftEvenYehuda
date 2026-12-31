"""What does not fit after walls and doors are placed: walls on a road, two walls side by side, steps that run into something."""
import math

from common import Cells, poly, union
from frontdoor import beside_windows, swap
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

DOUBLE = 2.4  # metres: two walls closer than this along each other are one wall
ORDER = {"front": 0, "side": 1, "rear": 2}
LANDING, RISE, RUN, MOST = 1.15, 0.17, 0.3, 14  # the same steps as src/world/build/house.ts
INDOORS = 0.35  # metres: a wall this far inside a house stands in its rooms
LOOSE = 1.6  # metres: a piece of wall shorter than this that touches nothing goes


def walls(fences, asphalt, sidewalk, buildings):
    """Fence records without the bays that stand on asphalt, well inside a pavement, in a house or beside another wall, and without loose ends."""
    bays, rooms = [], [poly([b["ring"]]).buffer(-INDOORS) for b in buildings]
    houses = STRtree(rooms)
    for k, f in enumerate(fences):
        for i, (a, b) in enumerate(zip(f["pts"], f["pts"][1:])):
            bays.append((k, i, LineString([a[:2], b[:2]]), math.atan2(b[1] - a[1], b[0] - a[0]) % math.pi, f.get("h", 0) + f.get("ph", 0) + f.get("hedge", 0)))
    # Street walls stay before side walls, and of two alike the higher one does.
    rank = sorted(range(len(bays)), key=lambda n: (ORDER[fences[bays[n][0]]["kind"]], -bays[n][4], n))
    place, tree, drop, on_road = {n: r for r, n in enumerate(rank)}, STRtree([b[2] for b in bays]), set(), 0
    for n in rank:
        k, i, line, turn, _ = bays[n]
        if any(asphalt.has(*line.interpolate(t, normalized=True).coords[0]) for t in (0.1, 0.5, 0.9)) or sidewalk.has(*line.interpolate(0.5, normalized=True).coords[0]) or any(rooms[h].intersection(line).length > 0.1 for h in houses.query(line)):
            drop.add((k, i))
            on_road += 1
            continue
        if line.length < 0.01:
            continue
        (x0, y0), (x1, y1) = line.coords
        ux, uy = (x1 - x0) / line.length, (y1 - y0) / line.length
        for m in tree.query(line.buffer(DOUBLE)):
            o = bays[m]
            turned = abs((o[3] - turn + math.pi / 2) % math.pi - math.pi / 2)
            if (o[0] == k and abs(o[1] - i) < 2) or place[m] >= place[n] or (o[0], o[1]) in drop or turned > 0.4:
                continue
            # how much of this bay has the other one beside it, and how far away
            u = sorted((x - x0) * ux + (y - y0) * uy for x, y in o[2].coords)
            off = sum(abs((y - y0) * ux - (x - x0) * uy) for x, y in o[2].coords) / 2
            if off < DOUBLE and min(u[1], line.length) - max(u[0], 0) > 0.4 * line.length:
                drop.add((k, i))
                break
    out = []
    for k, f in enumerate(fences):
        run = []
        for i, p in enumerate(f["pts"]):
            run.append(p)
            if i == len(f["pts"]) - 1 or (k, i) in drop:
                if len(run) > 1:
                    out.append({**f, "pts": run})
                run = []
    shapes = [LineString([p[:2] for p in f["pts"]]) for f in out]
    tree = STRtree(shapes)
    out = [f for f, l in zip(out, shapes) if l.length > LOOSE or len(tree.query(l, predicate="dwithin", distance=0.4)) > 1]
    return out, on_road, len(drop) - on_road


def doors(buildings, fences, asphalt, sidewalk, poles, roads, T, fronts, settled=False):
    """Room for the steps of every raised door: straight ahead, turned along the wall, or another place for the door.

    Returns id -> [door, doorAt with the turn at its end, openings] for every door that changes (turn 0 straight, 1 or -1 to a
    side, 2 no steps; `settled`: the gates are cut, so a door that has room stays), None for a door that only opens against a wall, and the ground all steps cover. Steps stand on a pavement only when there is nothing else, and then away from the road."""
    solid = Cells(union([poly([b["ring"]]) for b in buildings]), 12)
    lines = [LineString([p[:2] for p in f["pts"]]) for f in fences] + [Point(p[:2]).buffer(0.35) for p in poles] + roads
    tree, out, ground = STRtree(lines), {}, []

    def patch(x, y, nx, ny, u0, u1, d0, d1):
        return Polygon([(x + nx * d - ny * u, y + ny * d + nx * u) for u, d in ((u0, d0), (u1, d0), (u1, d1), (u0, d1))])

    def room(q, strict):
        if sidewalk.near(q).intersection(q).area > 0.15 and (strict or not asphalt.near(q, 1.3).disjoint(q.buffer(1.2))):
            return False
        return not any(lines[k].intersects(q) for k in tree.query(q)) and solid.near(q).intersection(q).area < 0.05 and not asphalt.near(q).intersects(q)

    def fit(x, y, nx, ny, rise, strict=True):
        """The first way the steps fit at a place, and the ground they need."""
        long = max(0, min(MOST, math.ceil(rise / RISE - 0.3))) * RUN
        landing = patch(x, y, nx, ny, -1.05, 1.05, 0.1, LANDING)
        for turn, q in ((0, patch(x, y, nx, ny, -0.95, 0.95, 0.1, LANDING + long)), (1, patch(x, y, nx, ny, 1.05, 1.05 + long, 0.1, LANDING)), (-1, patch(x, y, nx, ny, -1.05 - long, -1.05, 0.1, LANDING))):
            if room(landing.union(q), strict):
                return turn, landing.union(q)
        return None

    def bare(x, y, nx, ny, rise):
        """A place where a door without steps at least opens into the open."""
        q = patch(x, y, nx, ny, -0.6, 0.6, 0.1, 1.2)
        return (2 if rise > RISE else 0, q) if room(q, False) else None

    def near_walls(b):
        return [lines[k] for k in tree.query(poly([b["ring"]]).buffer(6)) if k < len(fences)]

    for b in buildings:
        if not b.get("doorAt"):
            continue
        x, y, nx, ny, low = b["doorAt"][:5]
        now = [*b["door"], x, y, nx, ny, b["base"] - low]
        free = b["id"] not in fronts.known
        places, seen = (q[1:] for q in fronts.places(b, near_walls(b))) if free else iter(()), []

        def spots():
            """The places in their order; worked out one by one, as the first few nearly always do."""
            yield from [now] if settled or not free else []
            yield from seen
            for q in places:
                seen.append(q)
                yield q
            if not seen and free and not settled:
                yield now

        ways = (fit, lambda *q: fit(*q, strict=False), bare)
        found = next(((q, f) for way in ways for q in spots() for f in [way(*q[2:])] if f), None)
        if not found:
            way = patch(x, y, nx, ny, -0.1, 0.1, 0.3, 1.2)
            if solid.near(way).intersection(way).area > 0.02:
                out[b["id"]] = None
            elif b["base"] - low > RISE:
                out[b["id"]] = [b["door"], [*b["doorAt"][:5], 2], b["openings"]]
            continue
        (e, t, x, y, nx, ny, rise), (turn, q) = found
        ground.append(q)
        moved = [e, round(t, 2)] != list(b["door"])
        if moved or turn or len(b["doorAt"]) > 5:
            place = [round(x, 2), round(y, 2), round(nx, 3), round(ny, 3), round(b["base"] - rise, 2), turn]
            out[b["id"]] = [[e, round(t, 2)], place, swap(b, e, t, b["door"]) if moved else b["openings"]]
    return out, ground


def put_door(b, place):
    """Gives a building the door that doors() found for it: None takes it away, () changes nothing."""
    if place is None:
        b.pop("door", None)
        b.pop("doorAt", None)
    elif place:
        b["door"], b["doorAt"], b["openings"] = place
        if b.get("parts"):  # a window may have moved with the door
            b["parts"] = beside_windows(b["parts"], b["ring"], b["openings"])
