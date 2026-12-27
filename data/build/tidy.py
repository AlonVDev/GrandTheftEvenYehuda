"""What does not fit after walls and doors are placed: walls on a road, two walls side by side, steps that run into something."""
import math

from common import Cells, poly, union
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

DOUBLE = 1.7  # metres: two walls closer than this along each other are one wall
ORDER = {"front": 0, "side": 1, "rear": 2}
LANDING, RISE, RUN = 1.15, 0.17, 0.3  # the same steps as src/world/build/house.ts


def walls(fences, asphalt):
    """Fence records without the bays that stand on asphalt or beside another wall."""
    bays = []
    for k, f in enumerate(fences):
        for i, (a, b) in enumerate(zip(f["pts"], f["pts"][1:])):
            bays.append((k, i, LineString([a[:2], b[:2]]), math.atan2(b[1] - a[1], b[0] - a[0]) % math.pi, f.get("h", 0) + f.get("ph", 0) + f.get("hedge", 0)))
    # Street walls stay before side walls, and of two alike the higher one does.
    rank = sorted(range(len(bays)), key=lambda n: (ORDER[fences[bays[n][0]]["kind"]], -bays[n][4], n))
    place, tree, drop, on_road = {n: r for r, n in enumerate(rank)}, STRtree([b[2] for b in bays]), set(), 0
    for n in rank:
        k, i, line, turn, _ = bays[n]
        if any(asphalt.has(*line.interpolate(t, normalized=True).coords[0]) for t in (0.1, 0.5, 0.9)):
            drop.add((k, i))
            on_road += 1
            continue
        mid = line.interpolate(0.5, normalized=True)
        for m in tree.query(mid.buffer(DOUBLE)):
            o = bays[m]
            turned = abs((o[3] - turn + math.pi / 2) % math.pi - math.pi / 2)
            # beside it, not the next bay of the same line
            if o[0] != k and place[m] < place[n] and (o[0], o[1]) not in drop and turned < 0.26 and o[2].distance(mid) < DOUBLE and 0 < o[2].project(mid) < o[2].length:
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
    return out, on_road, len(drop) - on_road


def steps(buildings, fences, asphalt, T):
    """For every door whose steps run into a wall, a road or a house: which side they turn to (1 or -1), or 2 for a door without room."""
    solid = Cells(union([poly([b["ring"]]) for b in buildings]), 12)
    lines = [LineString([p[:2] for p in f["pts"]]) for f in fences]
    tree, turned = STRtree(lines), {}
    for b in buildings:
        if not b.get("doorAt"):
            continue
        x, y, nx, ny, ground = b["doorAt"][:5]
        n = min(9, math.ceil((b["base"] - ground) / RISE - 0.3))
        if n <= 0:
            continue
        long = n * RUN

        def fits(u0, u1, d0, d1):
            q = Polygon([(x + nx * d - ny * u, y + ny * d + nx * u) for u, d in ((u0, d0), (u1, d0), (u1, d1), (u0, d1))])
            return not any(lines[k].intersects(q) for k in tree.query(q)) and solid.near(q).intersection(q).area < 0.05 and not asphalt.near(q).intersects(q)

        if fits(-0.95, 0.95, 0.1, LANDING + long):
            continue
        # sideways along the wall, from the end of the landing
        turned[b["id"]] = next((s for s in (1, -1) if fits(*sorted((s * 1.05, s * (1.05 + long))), 0.1, LANDING)), 2)
    return turned
