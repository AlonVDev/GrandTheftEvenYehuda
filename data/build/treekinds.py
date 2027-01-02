"""Which kind a tree is. White City knows six; the aerial photo shows where a tree stands, how wide and how high it is, not its kind.
So the finer kinds here are a guess: common trees of the coastal plain, by size and shape. What a photo shows goes into data/fixes/trees.json instead."""

from collections import Counter

import numpy as np
from scipy.spatial import cKDTree

FICUS, OLIVE, JACARANDA, CITRUS, EUCALYPTUS, PINE = range(6)
MORE = ["stonepine", "carob", "mulberry", "poinciana", "cassia", "lemon", "pomegranate"]
BLOCK = 45         # metres: big trees of one kind stand together, as they were planted
ORCHARD = (9, 6)   # metres, and citrus trees within them: an orchard has one kind


def dice(x, y, salt):
    """A number from 0 to 1 that a place always gets again."""
    v = (int(x) * 73856093) ^ (int(y) * 19349663) ^ (salt * 83492791)
    return ((v * 2654435761) & 0xFFFFFFFF) / 2**32


def finer(trees, kinds, known):
    """Gives trees of the six kinds a finer one, in place. `known`: trees whose kind a photo shows; they stay. Returns how many of each were given."""
    of = {k: kinds.index(k) for k in MORE}
    lemons = [t for t in trees if t[3] == CITRUS]
    many = [len(q) - 1 for q in cKDTree([t[:2] for t in lemons]).query_ball_point([t[:2] for t in lemons], ORCHARD[0])] if lemons else []
    row = {id(t): n >= ORCHARD[1] for t, n in zip(lemons, many)}
    sure = cKDTree([t[:2] for t in known])
    given = Counter()
    for t in trees:
        x, y, k, w, h = t[0], t[1], t[3], t[4], t[5]
        if sure.query((x, y))[0] < 1.5:
            continue
        block, own, new = dice(np.floor(x / BLOCK), np.floor(y / BLOCK), k), dice(np.floor(x * 10), np.floor(y * 10), k + 7), None
        # Half by the block, half by the tree: rows look planted, gardens mixed.
        r = block if w > 1.1 and own < 0.75 else own
        if k == FICUS:
            new = "carob" if r < 0.24 and h < 1.6 else "mulberry" if r > 0.86 else None
        elif k == JACARANDA:
            new = "poinciana" if r < 0.34 and w / h > 1.3 else "cassia" if r > 0.9 else None
        elif k == PINE:
            new = "stonepine" if r < 0.45 and w / h > 1.5 else None
        elif k == CITRUS and not row[id(t)]:
            new = "lemon" if own < 0.28 else "pomegranate" if own < 0.42 else "mulberry" if own > 0.95 else None
        if new:
            t[3] = of[new]
            given[new] += 1
    return given
