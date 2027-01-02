"""Step 2: where things stand. Streets from White City, houses moved to where GEY measured them, plots trimmed to the pavement."""
import math

import details
import islands
import outline
from apart import apart
from common import DRIVE, NEW_ID, TRACED_ID, Cells, land, pieces, poly, read, rings, step_in, step_out, union
from scipy.spatial import cKDTree
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import nearest_points
from shapely.strtree import STRtree

MOVE_MAX = 4.0  # a longer move needs a look by eye: the house stays and is listed in the report
GAP = 3.0  # metres between a plot and the pavement that are only a difference between the two maps
SLIT = 1.0  # metres: half the width of a gap in a plot that is closed
SEEN = {"aerial", "photo", "measured"}
STREETSIDE = {"lamp_green", "lamp_modern", "lamp_led", "lamp_walk", "sign_stop", "sign_yield", "sign_pole", "crossing_pole", "hydrant", "elec_cabinet"}
IN_ROAD = {"manhole", "manhole_sq", "drain_grate", "lamp_median"}  # they belong on the asphalt
CLEAR = 0.3  # metres between the road and the middle of a lamp or sign
SEAM = 0.5        # metres
PAVEMENT = 2.2  # metres of pavement beside a street traced from the photo, at least
HUT = 36  # square metres; anything smaller has one floor
LANE = 1.6  # metres a house keeps from the middle of a road with traffic
HOME = {"house", "apartments", "kindergarten"}
SHEDS = {"shed"}  # beside a house they belong to its garden


def shifts(wc, gey, asphalt, fixes):
    """Move per building id: overlap with GEY's outline decides which pairs belong together."""
    G = [poly([b["ring"]]) for b in gey]
    tree, move, report = STRtree(G), {}, []
    for b in wc:
        if b.get("custom") or "annexOf" in b:
            continue
        p, fixed = poly([b["ring"]]), fixes.get(str(b["id"]))
        if fixed:
            move[b["id"]] = (fixed[0], fixed[1], "our correction")
            continue
        best, score = None, 0.3
        for k in tree.query(p):
            s = p.intersection(G[k]).area / p.union(G[k]).area
            if s > score:
                best, score = k, s
        if best is None:
            continue
        dx, dy = G[best].centroid.x - p.centroid.x, G[best].centroid.y - p.centroid.y
        d = (dx * dx + dy * dy) ** 0.5
        if d > MOVE_MAX:
            report.append({"id": b["id"], "why": f"GEY has it {d:.1f} m away: look by eye", "to": [round(dx, 2), round(dy, 2)]})
        elif affinity.translate(p, dx, dy).intersection(asphalt.near(p, MOVE_MAX)).area > 0.3:
            report.append({"id": b["id"], "why": "GEY's place is on the road"})
        else:
            move[b["id"]] = (round(dx, 2), round(dy, 2), "gey")
    return move, report


def extra(d, wc, asphalt):
    """Houses GEY saw on the 2026 aerial that White City doesn't have, as plain houses with a flat roof."""
    shapes, out = [poly([b["ring"]]) for b in wc], []
    tree = STRtree(shapes)
    ground = land()
    for n, b in enumerate(d["gey"]["buildings"]):
        p = poly([b["ring"]])
        if b["heightSource"] not in SEEN or p.area < 30 or p.intersection(asphalt.near(p)).area > 0.3:
            continue
        if any(shapes[k].distance(p) < 0.5 for k in tree.query(p.buffer(0.5))):
            continue
        base = round(max(ground.at(x, y) for x, y in b["ring"]) + 0.15, 2)
        floors = b.get("floors") or 1
        out.append({"id": NEW_ID + n, "kind": "house", "floors": floors, "ring": b["ring"], "base": base, "top": round(base + 3.1 * floors + 0.3, 2), "roof": 0, "facade": "house", "posSource": "gey"})
    return out


def settle(houses):
    """Old houses have the height of their floor from the old land: where that is corrected, a house moves with its highest corner."""
    was, now, main = land(False), land(), {b["id"]: b for b in houses}
    for b in houses:
        ring = main.get(b.get("annexOf"), b)["ring"]
        up = round(max(now.at(*c[:2]) for c in ring) - max(was.at(*c[:2]) for c in ring), 2)
        if abs(up) > 0.02:
            b.update(base=round(b["base"] + up, 2), top=round(b["top"] + up, 2))


def from_photo(adds, others):
    """Buildings no source has, traced on the aerial. One that lies over another building stops the build."""
    ground, out = land(), []
    shapes = [poly([b["ring"]]) for b in others]
    tree = STRtree(shapes)
    for k, a in adds.items():
        p = poly([a["ring"]])
        if int(k) < TRACED_ID:
            raise SystemExit(f"FAIL buildings.json add {k}: ids start at {TRACED_ID}")
        over = [others[i]["id"] for i in tree.query(p) if shapes[i].intersection(p).area > 1]
        if over:
            raise SystemExit(f"FAIL buildings.json add {k}: lies over {over}")
        # A wing stands on the floor of its house, which it brings along.
        base = a.get("base", round(max(ground.at(x, y) for x, y in a["ring"]) + 0.15, 2))
        out.append({"top": round(base + 3.1 * a["floors"] + 0.3, 2), **{q: v for q, v in a.items() if q != "note"}, "id": int(k), "base": base, "posSource": "aerial"})
    return out


def straight_out(plot):
    """The land up to GAP metres in front of every side of a plot, without reaching past its corners."""
    out, R = [], list(orient(max(pieces(plot, 0), key=lambda p: p.area)).exterior.coords)
    for (ax, ay), (bx, by) in zip(R, R[1:]):
        L = math.dist((ax, ay), (bx, by))
        if L > 0.3:
            nx, ny = (by - ay) / L * GAP, -(bx - ax) / L * GAP
            out.append(poly([[(ax, ay), (bx, by), (bx + nx, by + ny), (ax + nx, ay + ny)]]))
    return union(out)


def move_building(b, dx, dy):
    if dx == 0 and dy == 0:
        return b
    add = lambda q: [round(q[0] + dx, 2), round(q[1] + dy, 2)] + list(q[2:])
    out = {**b, "ring": [add(p) for p in b["ring"]]}
    for k in ("door", "rect"):
        if k in b:
            out[k] = add(b[k])
    for k in ("wings", "pits"):
        if k in b:
            out[k] = [add(w) for w in b[k]]
    return out


def house_wins(out, checked, asphalt, roads):
    """Asphalt whose edge runs under a house that was checked in the photo ends in front of it, unless it is a road with traffic."""
    lanes, cut = union([LineString(r["pts"]) for r in roads if r["class"] in DRIVE]), []
    for b in out:
        p = poly([b["ring"]])
        if b.get("annexOf", b["id"]) in checked and p.intersects(asphalt.near(p)) and p.distance(lanes) > LANE:
            cut.append(p.buffer(0.5, join_style=2))
    return asphalt.shape.difference(union(cut)) if cut else asphalt.shape, len(cut)


def off_the_road(out, asphalt):
    """A house that covers asphalt goes to the nearest free place, or out when there is none."""
    shapes = [poly([b["ring"]]) for b in out]
    tree, gone = STRtree(shapes), set()
    for k, b in enumerate(out):
        if b.get("custom") or shapes[k].intersection(asphalt.near(shapes[k])).area < 1:
            continue
        own = b.get("annexOf", b["id"])
        if "annexOf" in b:
            gone.add(b["id"])
            continue
        others = union([shapes[i] for i in tree.query(shapes[k].buffer(10)) if out[i].get("annexOf", out[i]["id"]) != own])
        for r, w in ((r / 2, w) for r in range(2, 17) for w in range(24)):
            dx, dy = round(r * math.cos(w * math.pi / 12), 2), round(r * math.sin(w * math.pi / 12), 2)
            p = affinity.translate(shapes[k], dx, dy)
            if p.intersection(asphalt.near(p)).area < 0.1 and p.distance(others) > 0.5:
                out[k] = {**move_building(b, dx, dy), "posSource": "off the road"}
                break
        else:
            gone.add(b["id"])
    return [b for b in out if b["id"] not in gone and b.get("annexOf") not in gone], len(gone)


def beside_houses(things, shapes, asphalt, gap):
    """Poles, lamps and trees that ended up in or against a house stand beside it, or go when there is no room."""
    tree, out = STRtree(shapes), []
    for q in things:
        p = Point(q[:2])
        hit = [shapes[k] for k in tree.query(p.buffer(gap)) if shapes[k].distance(p) < gap]
        if hit:
            edge = nearest_points(union(hit).buffer(gap + 0.05).boundary, p)[0]
            if edge.distance(p) > 3 or asphalt.has(edge.x, edge.y) or any(shapes[k].distance(edge) < gap for k in tree.query(edge.buffer(gap))):
                continue
            q = [round(edge.x, 2), round(edge.y, 2), *q[2:]]
        out.append(q)
    return out


def traced(asphalt, sidewalk, streets):
    """Streets drawn from the aerial photo: their asphalt replaces ours, and what is left of the old street is pavement."""
    # Only the town inside the redrawn places takes part: cutting all of it once for every street took minutes.
    inside = union([poly([s["area"]]) for s in streets])
    rest, asphalt, sidewalk = (asphalt.difference(inside), sidewalk.difference(inside)), asphalt.intersection(inside), sidewalk.intersection(inside)
    for s in streets:
        area, road = poly([s["area"]]), poly([s["road"]])
        old = union([asphalt.intersection(area), sidewalk.intersection(area), road.buffer(PAVEMENT).intersection(area)]).buffer(0.1, join_style=2).buffer(-0.1, join_style=2)
        asphalt, sidewalk = asphalt.difference(area).union(road.intersection(area)), sidewalk.difference(area).union(old.difference(road))
    asphalt, sidewalk = union([rest[0], asphalt]), union([rest[1], sidewalk])
    # closes the hairline that rounding leaves where a redrawn street meets the old one
    return seamless(asphalt.buffer(0.03, join_style=2).buffer(-0.03, join_style=2), sidewalk)


def seamless(asphalt, sidewalk):
    """Where two redrawn streets meet, a strip of pavement narrower than SEAM can be left across the road: it is road too."""
    thin = sidewalk.difference(sidewalk.buffer(-SEAM / 2, join_style=2).buffer(SEAM / 2 + 0.02, join_style=2))
    tar, seams = Cells(asphalt), []
    for g in getattr(thin, "geoms", [thin]):
        edge = g.buffer(0.12, join_style=2).exterior if g.area > 0.05 else None
        if edge is not None and tar.near(edge).intersection(edge).length > 0.7 * edge.length:
            seams.append(g.buffer(0.04, join_style=2))
    return union([asphalt, *seams]), sidewalk.difference(union(seams))


def set_right(places, moved):
    """Bus stops and the like that the aerial photo shows somewhere else (`to`), or not at all."""
    out = {k: list(v) for k, v in places.items()}
    for m in moved:
        k = next((i for i, q in enumerate(out[m["kind"]]) if math.dist(q[:2], m["at"]) < 0.1), None)
        if k is None:
            raise SystemExit(f"data/fixes/streets.json: no {m['kind']} at {m['at']}")
        q = out[m["kind"]].pop(k)
        if m["to"]:
            out[m["kind"]].append([*m["to"], *q[2:]])
    return out


def off_tar(things, asphalt, reach=2.5):
    """Poles on a road or right at its edge step back from it, or go when that is far."""
    out = []
    for q in things:
        p = Point(q[:2])
        if asphalt.tree.query(p, "dwithin", CLEAR).size:
            edge = nearest_points(asphalt.near(p, 2 * reach).buffer(0.35).boundary, p)[0]
            if edge.distance(p) > reach + CLEAR or asphalt.has(edge.x, edge.y):
                continue
            q = [round(edge.x, 2), round(edge.y, 2), *q[2:]]
        out.append(q)
    return out


def main():
    d = step_in("1_import")
    a = d["area"]
    frame = box(a["x0"] - 60, a["y0"] - 60, a["x1"] + 60, a["y1"] + 60)
    redraw = read("data/fixes/streets.json")
    widened = [poly([r]) for r in redraw["road"]]
    asphalt = union([poly(p) for p in d["wc"]["asphalt"]] + widened).intersection(frame)
    sidewalk = union([poly(p) for p in d["wc"]["sidewalk"]] + [p.buffer(0.6) for p in widened] + [poly([r]) for r in redraw["paving"]]).intersection(frame).difference(asphalt)
    asphalt, sidewalk = traced(asphalt, sidewalk, redraw["streets"])
    sidewalk = sidewalk.difference(union([poly([r]) for r in redraw["green"]]))
    asphalt, sidewalk, inner = islands.carve(asphalt, sidewalk, d["wc"]["items"], d["wc"]["roads"], redraw)
    tar = Cells(asphalt)
    fixes = read("data/fixes/buildings.json")
    skip = set(fixes["remove"])
    wc = [{**b, **fixes["replace"].get(str(b["id"]), {})} for b in d["wc"]["buildings"] if b["id"] not in skip and str(b.get("annexOf")) not in fixes["replace"]]
    settle(wc)
    wc = [b for b in wc if not (b.get("custom") and b["top"] - b["base"] < 1)]
    seen = {g["id"]: g["ring"] for g in d["gey"]["buildings"]}
    traced_ring = lambda q: q if isinstance(q, list) else seen[q]
    wc = [outline.fit(b, traced_ring(fixes["outline"][str(b["id"])])) if str(b["id"]) in fixes["outline"] else b for b in wc if str(b.get("annexOf")) not in fixes["outline"] or str(b["id"]) in fixes["outline"]]
    move, report = shifts(wc, d["gey"]["buildings"], tar, {**fixes["move"], **dict.fromkeys(fixes["outline"], (0, 0))})
    out = [b for b in extra(d, wc, tar) if b["id"] not in skip]
    for b in wc:
        # an annex goes with its house, unless its own outline was drawn from the photo
        m = (0, 0, "eye") if str(b["id"]) in fixes["outline"] else move.get(b.get("annexOf", b["id"]), (0, 0, "wc"))
        q = move_building(b, m[0], m[1])
        q["posSource"] = m[2]
        n = fixes["floors"].get(str(b["id"]), 1 if poly([b["ring"]]).area < HUT else q["floors"])
        if "annexOf" not in b and q["floors"] > n:
            q.update(floors=n, top=round(q["base"] + 3.2 * n + 0.1, 2), openings=[o for o in q.get("openings", []) if o[2] + o[4] / 2 < 3.15 * n - 0.15])
        out.append(q)
    out += from_photo(fixes["add"], out)
    roofs = read("data/facts/roofs.json")["flat"]
    for b in out:
        if b["roof"] == 0 and str(b["id"]) in roofs:
            b["roofColor"] = roofs[str(b["id"])]
        if str(b["id"]) in fixes["roof"]:
            code, color, *wings = fixes["roof"][str(b["id"])]
            b.update(roof=code, roofColor=color or b.get("roofColor"))
            b.pop("wings", None), b.pop("pits", None)
            if wings:
                b["wings"] = wings[0]
    stay = {int(k) for k in (*fixes["move"], *fixes["replace"], *fixes["outline"], *fixes["add"])}
    asphalt, cuts = house_wins(out, stay, tar, d["wc"]["roads"])
    tar = Cells(asphalt)
    out, gone = off_the_road(out, tar)
    out, again, touching, twice = apart(out, move, tar, move_building, stay)
    move.update({g: (*d, "apart") for g, d in again.items()})
    report += [{"id": a, "why": f"shares {s} m2 with house {b}: look by eye"} for a, b, s in touching]
    isles = union([i["shape"] for i in inner])
    paving = Cells(union([asphalt, sidewalk, isles]).buffer(0.14, join_style=2))
    body = union([poly([b["ring"]]) for b in out])
    # pavement never runs under a house
    sidewalk = sidewalk.difference(body.buffer(0.05, join_style=2))
    shapes, homes = [poly([b["ring"]]) for b in out], []
    tree = STRtree(shapes)
    redone = read("data/fixes/plots.json")
    plots = [p for p in d["gey"]["plots"] if p["id"] not in redone["ring"]] + [{"id": k, "ring": r} for k, r in redone["ring"].items()]
    wholes = [poly([p["ring"]] + (p.get("holes") or [])) for p in plots]
    near_plots, road = STRtree(wholes), Cells(union([asphalt, sidewalk, isles]).buffer(GAP, join_style=2))
    for i, p in enumerate(plots):
        whole = wholes[i]
        # the source leaves a hole where a house stands, sometimes only for the second half of a pair: it is in this garden all the same
        full = Polygon(whole.exterior) if whole.geom_type == "Polygon" else whole
        inside = [k for k in tree.query(full) if shapes[k].intersection(full).area > 0.5 * shapes[k].area and "annexOf" not in out[k]
                  and not any(j != i and wholes[j].intersection(shapes[k]).area > 0.5 * shapes[k].area for j in near_plots.query(shapes[k]))]
        # a strip left between the plot and the pavement belongs to the plot, so its wall stands along the pavement
        others = union([wholes[k] for k in near_plots.query(whole.buffer(2 * GAP)) if k != i])
        corners = whole.buffer(GAP, join_style=2).difference(others.buffer(GAP + 0.2))
        strip = union([straight_out(whole), corners]).intersection(road.near(whole, GAP)).difference(others.buffer(0.02))
        whole = (whole if p["id"] in redone["ring"] else whole.union(strip)).difference(paving.near(whole, GAP)).buffer(-0.5, join_style=2).buffer(0.5, join_style=2)
        # a slit in the source's outline is no pair of walls
        closed = whole.buffer(SLIT, join_style=2).buffer(-SLIT, join_style=2).buffer(0).difference(others.buffer(0.05)).difference(paving.near(whole, GAP))
        whole = closed.buffer(-0.05, join_style=2).buffer(0.05, join_style=2) if closed.area > whole.area else whole
        for part in pieces(whole, 40):
            mine = [k for k in inside if shapes[k].distance(part) < 0.6]
            own, kinds = [out[k]["id"] for k in mine], {out[k]["kind"] for k in mine}
            homes.append({"id": p["id"], "rings": rings(part.simplify(0.08)), "buildings": sorted(own), "home": bool(kinds - SHEDS) and kinds - SHEDS <= HOME})
    more = d["wc"]["details"]
    for m in redraw["poles"]:
        k = min(range(len(more["poles"])), key=lambda i: math.dist(more["poles"][i][:2], m["at"]))
        if math.dist(more["poles"][k][:2], m["at"]) > 1:
            raise SystemExit(f"data/fixes/streets.json: no pole at {m['at']}")
        more["poles"][k] = [*m["to"], *more["poles"][k][2:]]
    go = lambda b: (0, 0) if str(b["id"]) in fixes["outline"] else move.get(b.get("annexOf", b["id"]), (0, 0))[:2]
    ruled = [asphalt, sidewalk, body]
    plants, cut = details.fit_plants(more["plants"], [poly([b["ring"]]) for b in wc], [go(b) for b in wc], Cells(ruled, 12))
    poles, spans = details.fit_poles(more["spans"], beside_houses(off_tar([[*p, i] for i, p in enumerate(more["poles"])], tar), shapes, tar, 0.3))
    places = {k: beside_houses(off_tar(v, tar, 12) if k == "traffic_light" else off_tar(v, tar) if k in STREETSIDE else v, shapes, tar, 0.3) for k, v in set_right(d["wc"]["places"], redraw["moved"]).items()}
    trees = beside_houses(d["wc"]["trees"] + read("data/fixes/trees.json")["add"], shapes, tar, 0.6)
    drawn = Cells(union([poly([s["area"]]) for s in redraw["streets"]]))
    aside = lambda v: [t for t in v if not drawn.has(*t[:2])] + off_tar([t for t in v if drawn.has(*t[:2])], tar, 5)
    trees, places = aside(trees), {k: v if k in IN_ROAD else aside(v) for k, v in places.items()}
    bare = cKDTree(read("data/fixes/trees.json")["remove"])
    grown = lambda v: [t for t in v if bare.query(t[:2])[0] > 0.1]
    trees, places = grown(trees), {k: grown(v) if k in ("palm_trunk", "ey_cypress") else v for k, v in places.items()}
    places["palm_trunk"] = places["palm_trunk"] + read("data/fixes/trees.json")["palms"]
    step_out("2_layout", {"islands": islands.store(inner), "plants": plants, "poles": poles, "spans": spans, "buildings": out, "plots": homes, "asphalt": [rings(p) for p in pieces(asphalt, 1)], "sidewalk": [rings(p) for p in pieces(sidewalk.simplify(0.03), 0.4)], "report": report,
                            "places": places, "trees": trees})
    moved = [(m[0] ** 2 + m[1] ** 2) ** 0.5 for m in move.values()]
    return f"{len(d['wc']['buildings'])} houses, {sum(b['id'] >= NEW_ID for b in out)} added, {len(moved)} moved (middle {sorted(moved)[len(moved) // 2]:.1f} m), {len(report)} to look at, {gone} dropped on the road, {cuts} where the road gave way, {len(again)} set apart, {twice} drawn twice, {len(touching)} still touch, {len(homes)} plots, {len(plants)} plants ({cut} had no room), {len(poles)} poles"
