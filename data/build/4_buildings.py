"""Step 4: one compact record per building: floor heights, window kits, shutters, shop fronts, steps."""
import math

import hadassim
from common import NEW_ID, Cells, Ground, noise, poly, read, step_in, step_out, union
from scipy.spatial import cKDTree

# width, height of an opening -> the window kit drawn for it (kits come from White City's own models)
KITS = [
    (1.3, 1.35, "house"), (0.7, 0.8, "houseS"), (2.4, 2.25, "houseD"), (1.3, 1.4, "stoneW"), (3.2, 2.55, "modG"),
    (2.2, 1.5, "modW"), (1.0, 1.5, "modS"), (1.05, 1.55, "tus"), (1.0, 1.35, "old"), (1.5, 1.4, "apt"),
    (2.0, 2.25, "balD"), (1.7, 2.0, "pub"), (1.7, 1.9, "sch2"), (2.2, 2.0, "ais"), (2.7, 1.6, "rib"),
]
BARS = {"house", "houseS", "stoneW", "old", "tus", "apt"}   # kits that also exist with window bars
STONE = {"stone", "aptS", "sch2", "com", "pub", "sch", "off"}
WOOD = {"modw"}
DOOR_SIDE = 0.85   # metres from the middle of a front door to the corner of the house


def kit_for(w, h, facade):
    best = min(KITS, key=lambda k: abs(k[0] - w) + abs(k[1] - h))
    if abs(best[0] - w) + abs(best[1] - h) > 0.25:
        return None
    name = best[2]
    if name == "apt" and facade == "aptS":
        return "aptS"
    return name


def openings(b, cx, cy):
    out, share = [], 0.7 if b["kind"] == "apartments" else 0.55
    storey = (b["top"] - b["base"]) / max(1, b["floors"])
    for i, (edge, t, y, w, h, kind) in enumerate(b.get("openings", [])):
        shop = kind == 2 or (b.get("shopFloor") and y < storey and w > 2.5)
        kit = None if shop else kit_for(w, h, b["facade"])
        ground = y - h / 2 < 2.2
        if kit in BARS and ground and noise(cx * 1.37 + i * 0.1, cy * 0.71) < share:
            kit += "B"
        shut = 0 if shop else round(max(0.0, noise(cx + i * 3.1, cy - i) * 1.5 - 0.65), 2)
        out.append([edge, round(t, 2), round(y, 2), round(w, 2), round(h, 2), "shop" if shop else kit or "", min(shut, 1)])
    return out


def shop_row(b, shops):
    """A row of shops without exported openings (the strip): one glass front under every sign."""
    out, R = [], b["ring"]
    for s in shops:
        for e, a in enumerate(R):
            c = R[(e + 1) % len(R)]
            L = math.dist(a, c)
            ux, uy = (c[0] - a[0]) / L, (c[1] - a[1]) / L
            t, off = (s["x"] - a[0]) * ux + (s["y"] - a[1]) * uy, abs((s["x"] - a[0]) * uy - (s["y"] - a[1]) * ux)
            if 1 < t < L - 1 and off < 0.8:
                out.append([e, round(t, 2), 1.45, round(min(s["w"], 6) - 0.4, 2), 2.7, "shop", 0])
                break
    return out


# Facade -> width, height of its window and metres from one to the next. Used only where White City painted its windows on.
PLAIN = {"ind": (2.7, 1.6, 4.4), "sch2": (1.7, 1.9, 2.7), "ais": (2.2, 2.0, 3.4), "kg": (1.7, 1.9, 2.8), "sch": (1.7, 1.9, 2.8), "pub": (1.7, 2.0, 3.0), "modp": (2.2, 1.5, 3.4), "house": (1.3, 1.35, 3.2), "res": (1.3, 1.35, 3.2), "mod": (1.3, 1.35, 3.2), "tus": (1.3, 1.35, 3.2),
         "aptS": (1.6, 1.4, 3.3), "apt": (1.6, 1.4, 3.3)}  # new blocks of flats have no measured windows


def rows(b, free):
    """Evenly spaced windows per floor on every wall with open air in front of it."""
    if b["facade"] not in PLAIN or b["kind"] in ("shed", "greenhouse", "sports"):
        return []
    w, h, every = PLAIN[b["facade"]]
    out, R, storey = [], b["ring"], (b["top"] - b["base"]) / max(1, b["floors"])
    sign = 1 if poly([R]).exterior.is_ccw else -1
    door = b.get("door")
    for e, a in enumerate(R):
        c = R[(e + 1) % len(R)]
        L = math.dist(a, c)
        n = int((L - 0.9) // every) or int(L > w + 0.9)
        for k in range(n):
            t = L * (k + 0.5) / n
            x, y = a[0] + (c[0] - a[0]) * t / L, a[1] + (c[1] - a[1]) * t / L
            if not free(x + (c[1] - a[1]) / L * 0.6 * sign, y - (c[0] - a[0]) / L * 0.6 * sign):
                continue
            for f in range(b["floors"]):
                if f == 0 and door and math.dist(door[:2], (x, y)) < w / 2 + 0.9:
                    continue
                z = f * storey + min(storey - h / 2 - 0.35, 0.95 + h / 2)
                out.append([e, t, z, w, h, 0])
    return out


def street_door(b, roads):
    """A front door in the middle of the wall that faces the closest street."""
    best = None
    for e, a in enumerate(b["ring"]):
        c = b["ring"][(e + 1) % len(b["ring"])]
        if math.dist(a, c) < 2:
            continue
        m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        d = roads.query(m)[0]
        if best is None or d < best[0]:
            best = (d, e, m)
    if best:
        b["door"], b["doorEdge"] = [round(v, 2) for v in best[2]], best[1]


TALL, SHUTTERED, SIDE = ("drain", "drainb", "duct"), ("old", "tus"), 0.55  # parts as high as the wall; window kits with side shutters and their width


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


def main():
    d = step_in("2_layout")
    g = Ground(read("data/in/wc/ground.json"))
    shops = step_in("1_import")["shops"]
    fixes = read("data/fixes/buildings.json")
    replaced = {int(k) for k in (*fixes["replace"], *fixes["outline"])}  # their walls are not the ones the pipes and boxes were measured on
    out, kits = [], {}
    whole = Cells(union([poly([b["ring"]]) for b in d["buildings"]]))
    free = lambda x, y: not whole.has(x, y)
    roads = cKDTree([p for r in step_in("1_import")["wc"]["roads"] for p in r["pts"]])
    parts = step_in("1_import")["wc"]["details"]["parts"]
    for b in d["buildings"]:
        if b["id"] in (1115,):
            continue
        p = poly([b["ring"]])
        if b["id"] >= NEW_ID:
            street_door(b, roads)
        if not b.get("openings") and "annexOf" not in b:
            b["openings"] = rows(b, free)
        lo = min(g.at(x, y) for x, y in b["ring"])
        o = openings(b, p.centroid.x, p.centroid.y) or shop_row(b, [s for s in shops if p.distance(poly([[[s["x"], s["y"]], [s["x"] + 0.1, s["y"]], [s["x"], s["y"] + 0.1]]])) < 1])
        for q in o:
            kits[q[5]] = kits.get(q[5], 0) + 1
        wall = "stone" if b["facade"] in STONE else "wood" if b["facade"] in WOOD else "plaster"
        r = {"id": b["id"], "kind": b["kind"], "floors": b["floors"], "ring": b["ring"], "low": round(lo - 0.4, 2), "base": b["base"], "top": b["top"],
             "roof": b["roof"], "facade": b["facade"], "material": wall, "wall": b.get("wall") or "#f4f1ea", "roofColor": b.get("roofColor") or ("#c9c3b8" if b["roof"] == 0 else "#9a7e6c"),
             "openings": o, "posSource": b["posSource"]}
        for k in ("frame", "doorColor", "with", "joined"):
            if k in b:
                r[k] = b[k]
        on_walls = [q for q in parts.get(str(b["id"]), []) if q[2] < b["top"] - b["base"] and b["id"] not in replaced]
        if on_walls:
            r["parts"] = beside_windows(on_walls, b["ring"], o)
        if "annexOf" in b:
            r["annex"] = True
        elif b.get("door"):
            e = b.get("doorEdge", 0)
            dx, dy = b["door"][:2]
            a, c = b["ring"][e], b["ring"][(e + 1) % len(b["ring"])]
            L = math.dist(a, c) or 1
            # A door leaf and its frame need room beside the corner of the house.
            t = (dx - a[0]) * (c[0] - a[0]) / L + (dy - a[1]) * (c[1] - a[1]) / L
            shift = min(max(t, min(DOOR_SIDE, L / 2)), max(L - DOOR_SIDE, L / 2)) - t
            dx, dy = dx + (c[0] - a[0]) / L * shift, dy + (c[1] - a[1]) / L * shift
            nx, ny = (c[1] - a[1]) / L, -(c[0] - a[0]) / L
            if p.contains(poly([[[dx + nx * .4, dy + ny * .4], [dx + nx * .5, dy + ny * .4], [dx + nx * .4, dy + ny * .5]]])):
                nx, ny = -nx, -ny
            r["door"] = [e, round((dx - a[0]) * (c[0] - a[0]) / L + (dy - a[1]) * (c[1] - a[1]) / L, 2)]
            r["doorAt"] = [round(dx, 2), round(dy, 2), round(nx, 3), round(ny, 3), round(g.at(dx + nx * 1.2, dy + ny * 1.2), 2)]
        for k in ("rect", "wings", "pits"):
            if b.get(k):
                r[k] = b[k]
        out.append(r)
    hadassim.houses(out)
    step_out("4_buildings", out)
    return f"{len(out)} buildings, {sum(kits.values())} openings, {kits.get('', 0)} without a kit"
