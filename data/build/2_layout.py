"""Step 2: where things stand. Streets from White City, houses moved to where GEY measured them, plots trimmed to the pavement."""
from common import pieces, poly, read, rings, step_in, step_out, union
from shapely import affinity
from shapely.geometry import box
from shapely.strtree import STRtree

MOVE_MAX = 4.0  # a longer move needs a look by eye: the house stays and is listed in the report
HOME = {"house", "apartments", "kindergarten"}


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
        elif affinity.translate(p, dx, dy).intersection(asphalt).area > 0.3:
            report.append({"id": b["id"], "why": "GEY's place is on the road"})
        else:
            move[b["id"]] = (round(dx, 2), round(dy, 2), "gey")
    return move, report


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


def main():
    d = step_in("1_import")
    a = d["area"]
    frame = box(a["x0"] - 60, a["y0"] - 60, a["x1"] + 60, a["y1"] + 60)
    asphalt = union([poly(p) for p in d["wc"]["asphalt"]]).intersection(frame)
    sidewalk = union([poly(p) for p in d["wc"]["sidewalk"]]).intersection(frame).difference(asphalt)
    fixes = read("data/fixes/buildings.json")
    skip = set(fixes["remove"])
    wc = [b for b in d["wc"]["buildings"] if b["id"] not in skip and not (b.get("custom") and b["top"] - b["base"] < 1)]
    move, report = shifts(wc, d["gey"]["buildings"], asphalt, fixes["move"])
    out = []
    for b in wc:
        m = move.get(b.get("annexOf", b["id"]), (0, 0, "wc"))
        q = move_building(b, m[0], m[1])
        q["posSource"] = m[2]
        out.append(q)
    paving = asphalt.union(sidewalk)
    body = union([poly([b["ring"]]) for b in out])
    # pavement never runs under a house
    sidewalk = sidewalk.difference(body.buffer(0.05, join_style=2))
    shapes, homes = [poly([b["ring"]]) for b in out], []
    tree = STRtree(shapes)
    for p in d["gey"]["plots"]:
        whole = poly([p["ring"]] + (p.get("holes") or []))
        inside = [k for k in tree.query(whole) if shapes[k].intersection(whole).area > 0.5 * shapes[k].area and "annexOf" not in out[k]]
        for part in pieces(whole.difference(paving.buffer(0.14, join_style=2)), 40):
            own = [out[k]["id"] for k in inside if shapes[k].intersects(part)]
            kinds = {out[k]["kind"] for k in inside if shapes[k].intersects(part)}
            homes.append({"id": p["id"], "rings": rings(part.simplify(0.08)), "buildings": sorted(own), "home": bool(kinds) and kinds <= HOME})
    step_out("2_layout", {"buildings": out, "plots": homes, "asphalt": [rings(p) for p in pieces(asphalt, 1)], "sidewalk": [rings(p) for p in pieces(sidewalk.simplify(0.03), 0.4)], "report": report})
    moved = [(m[0] ** 2 + m[1] ** 2) ** 0.5 for m in move.values()]
    return f"{len(moved)} houses moved (middle {sorted(moved)[len(moved) // 2]:.1f} m), {len(report)} to look at, {len(homes)} plots"
