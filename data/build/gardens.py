"""Gardens read from the aerial photo (data/facts/gardens.json): what stands along the plot, driveways, paving and bushes."""
import math

from common import poly, read, union
from shapely.geometry import LineString, Point
from shapely.ops import substring
from shapely.strtree import STRtree

REACH = 1.2  # metres between a wall of ours and the edge the photo was read along
INWARD = 3.5  # metres of a driveway along which no wall crosses it
COLOR, TINT = "#f4f1ea", "#383c40"  # a guess: the pale copings in the photo, and White City's most common metal


class Gardens:
    def __init__(self):
        d = read("data/facts/gardens.json")
        self.plots = {k: {**g, **d["fixed"].get(k, {})} for k, g in d["plots"].items()}
        unknown = set(d["fixed"]) - set(d["plots"])
        if unknown:
            raise SystemExit(f"data/facts/gardens.json: corrections for gardens that were not read: {sorted(unknown)}")
        self.walls = {k: {**w, "color": COLOR, "tint": TINT} for k, w in d["walls"].items()}
        self.bays = [b for g in self.plots.values() for b in g["bays"]]
        self.tree = STRtree([LineString([b[:2], b[2:4]]) for b in self.bays])

    def wall(self, a, b, front):
        """What the photo shows along this stretch: most of the bays beside it decide. None where no garden was read."""
        line = LineString([a[:2], b[:2]])
        near = [self.bays[i] for i in self.tree.query(line, predicate="dwithin", distance=REACH)]
        near = [q for q in near if line.distance(Point((q[0] + q[2]) / 2, (q[1] + q[3]) / 2)) < REACH]
        if not near:
            return None
        hedge = sum(q[4].endswith("hedge") for q in near) * 2 > len(near)
        return self.walls[("front" if front else "side") + ("hedge" if hedge else "")]

    def drives(self):
        """Per driveway: its line from the street inwards, and its width. One without an end only opens the wall."""
        return [(LineString([(x, y), g["to"][k]]) if "to" in g else Point(x, y), w) for g in self.plots.values() for k, (x, y, w) in enumerate(g["open"])]

    def openings(self):
        """Where a driveway crosses the edge of a garden: no wall stands there."""
        return union([(substring(q, 0, INWARD) if q.length else q).buffer(w / 2, cap_style=2 if q.length else 1) for q, w in self.drives()])

    def paved(self):
        """Terraces, and driveways from the opening in the wall to where the cars stand."""
        ways = [q.buffer(w / 2, cap_style=2) for q, w in self.drives() if q.length]
        return [poly([r]) for g in self.plots.values() for r in g["paved"]] + ways

    def plants(self):
        return [[x, y, (k * 2.4) % (2 * math.pi), w, h, row] for g in self.plots.values() for k, (x, y, w, h, row) in enumerate(g["plants"])]
