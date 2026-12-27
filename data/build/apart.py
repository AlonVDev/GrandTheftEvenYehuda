"""Houses that run into each other after GEY's corrections: they go back to where they fitted, or a little aside."""
import math

from common import poly, union
from shapely import affinity
from shapely.strtree import STRtree

SHARE = 0.8  # square metres two houses may share: walls that touch
ASIDE = 5.0  # metres a small house may step aside
BURIED = 0.5  # share of a small house inside another one from which it is the same house drawn twice


def apart(out, move, asphalt, shift, fixed):
    """Returns the houses, the changed moves, and what still overlaps.

    move: id -> how far a house was moved, shift: moves a record, fixed: ids that stay where they are."""
    groups = {}
    for k, b in enumerate(out):
        groups.setdefault(b.get("annexOf", b["id"]), []).append(k)
    owner = {k: g for g, ks in groups.items() for k in ks}
    shapes = [poly([b["ring"]]) for b in out]
    tree = STRtree([s.buffer(ASIDE + 5) for s in shapes])
    area = {g: sum(shapes[k].area for k in ks) for g, ks in groups.items()}
    done, gone, left = {}, set(), []

    def free(g):
        return g not in fixed and not any(out[k].get("custom") for k in groups[g])

    def clash(g, d, other=None, d2=(0, 0)):
        """Square metres a house shares with all others when it moves by d (and one other by d2); a road counts more."""
        me = union([affinity.translate(shapes[k], *d) for k in groups[g]])
        near = {int(j) for k in groups[g] for j in tree.query(shapes[k])}
        s = sum(me.intersection(affinity.translate(shapes[j], *d2) if owner[j] == other else shapes[j]).area for j in near if owner[j] != g and owner[j] not in gone)
        return s + (20 * me.intersection(asphalt.near(me)).area if d != (0, 0) else 0)

    def go(g, d):
        if d == (0, 0):
            return
        for k in groups[g]:
            out[k], shapes[k] = shift(out[k], *d), affinity.translate(shapes[k], *d)
        done[g] = tuple(round(a + b, 2) for a, b in zip(done.get(g, move.get(g, (0, 0))[:2]), d))

    pairs = lambda: {tuple(sorted((owner[i], owner[int(j)]))) for i, s in enumerate(shapes) for j in tree.query(s) if owner[i] != owner[int(j)] and s.intersection(shapes[int(j)]).area > SHARE / 4}
    shared = lambda a, b: sum(shapes[i].intersection(shapes[j]).area for i in groups[a] for j in groups[b])
    for _ in range(3):  # a step aside may bring a house to its next neighbour
        left.clear()
        for a, b in sorted(pairs(), key=lambda p: (-shared(*p), p)):
            if shared(a, b) < SHARE or a in gone or b in gone:
                continue
            at = {g: done.get(g, tuple(move.get(g, (0, 0))[:2])) for g in (a, b)}
            ways = {g: [(0, 0)] + ([(round(q[0] - at[g][0], 2), round(q[1] - at[g][1], 2)) for q in ((0, 0), at[b if g == a else a]) if q != at[g]] if free(g) else []) for g in (a, b)}
            cost, da, db = min((clash(a, p, b, q) + clash(b, q, a, p) + 0.05 * (math.hypot(*p) + math.hypot(*q)), p, q) for p in ways[a] for q in ways[b])
            if cost < 2 * shared(a, b):
                go(a, da)
                go(b, db)
            if shared(a, b) < SHARE:
                continue
            for g in sorted((q for q in (a, b) if free(q)), key=area.get):
                turns = ((r / 4, w * math.pi / 12) for r in range(1, int(ASIDE * 4) + 1) for w in range(24))
                d = next((d for d in ((round(r * math.cos(w), 2), round(r * math.sin(w), 2)) for r, w in turns) if clash(g, d) < SHARE / 2), None)
                if d:
                    go(g, d)
                    break
            else:
                g = min((q for q in (a, b)), key=area.get)
                if free(g) and shared(a, b) > BURIED * area[g]:
                    gone.add(g)
                else:
                    left.append([a, b, round(shared(a, b), 1)])
    return [b for k, b in enumerate(out) if owner[k] not in gone], done, left, len(gone)
