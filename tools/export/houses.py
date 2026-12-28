"""What White City adds round and on its houses, sorted by house, for built.py: patios, covered terraces, carports, roof rooms,
solar fields, wood and stone panels, entrance pergolas, gas cylinders, garden tables and house numbers.
Places are kept beside White City's outline of the house; the map build moves them along with our house."""
import math

from campus import X, Z, css

PATIO_PLAIN, CARPORT = (0.254, 0.235, 0.198), (0.089, 0.082, 0.07)
near = lambda a, b: all(abs(x - y) < 0.002 for x, y in zip(a, b))
r2 = lambda *v: [round(q, 2) for q in v]


def inside(r, x, y, m):
    dx, dy, c, s = x - r[0], y - r[1], math.cos(r[4]), math.sin(r[4])
    return abs(dx * c + dy * s) < r[2] / 2 + m and abs(dy * c - dx * s) < r[3] / 2 + m


def grouped(d):
    by = {}
    for kind in ("box", "face", "push"):
        for r in d[kind]:
            if r[0] and r[0][0] in "hg" and r[0][1:].isdigit():
                by.setdefault(int(r[0][1:]), []).append((kind, r))
    return by


def shed(r, metal, plain):
    """The roof over a patio or carport: posts and frame colour, slats or a panel and its colour; nothing when it is open."""
    here = [m for m in metal if inside(r, m[0], m[1], 0.3)]
    posts = [m for m in here if abs(m[4] - 0.1) < 0.004 and abs(m[6] - 0.1) < 0.004 and m[5] > 1.5]
    if len(posts) < 4:
        return []
    slats = [m for m in here if 0.085 < m[5] < 0.095 and min(m[4], m[6]) < 0.05]
    panel = [p for p in plain if inside(r, p[0], p[1], 0.05) and abs(p[5] - 0.07) < 0.004 and p[4] > r[2]]
    if slats:
        return ["slats", css(posts[0][7:10]), css(slats[0][7:10])]
    return ["panel", css(posts[0][7:10]), css(panel[0][7:10])] if panel else []


def house(rows, number):
    push = lambda k: [[X(v[0]), Z(v[2]), v[1], *v[3:]] for kind, (_, name, v) in ((a, b) for a, b in rows if a == "push") if name == k]
    metal, plain = push("metal"), push("box")
    out = {}
    slabs = [([X(q[2]), Z(q[4]), q[5], q[7], q[8]], "patio", css(q[9])) for kind, q in rows if kind == "box" and q[1] == "hx_pave"]
    slabs += [([p[0], p[1], p[4], p[6], p[3]], "patio" if near(p[7:10], PATIO_PLAIN) else "carport", css(p[7:10])) for p in plain if (near(p[7:10], PATIO_PLAIN) or near(p[7:10], CARPORT)) and p[4] > 2 and p[6] > 2]
    out["slabs"] = [[*r2(*r[:4]), round(r[4], 3), kind, col, *shed(r, metal, plain)] for r, kind, col in slabs]
    out["rooms"] = [[*r2(X(q[2]), Z(q[4]), q[5], q[7], q[6]), round(q[8], 3)] for kind, q in rows if kind == "box" and q[1] == "n_pl"]
    out["solar"] = [[*r2(p[0], p[1]), round(p[3], 3)] for p in push("solar")]
    out["panels"] = [[*r2(X(q[2][0]), Z(q[2][2]), X(q[3][0]), Z(q[3][2])), "stone" if q[1] == "n_st" else "wood"] for kind, q in rows if kind == "face"]
    out["gas"], out["table"] = ([[*r2(p[0], p[1]), round(p[3], 3)] for p in push(k)] for k in ("kit42", "kit43"))
    posts = [q for kind, q in rows if kind == "box" and q[0][0] == "g" and abs(q[6] - 2.65) < 0.01]
    if posts:
        beams = [q for kind, q in rows if kind == "box" and q[0][0] == "g" and abs(q[6] - 0.1) < 0.01]
        out["pergola"] = [round(max(q[5] for q in beams) - 0.25, 2), round(max(q[5] for kind, q in rows if kind == "box" and q[0][0] == "g" and abs(q[6] - 0.18) < 0.01), 2), css(posts[0][9])]
    if number:
        out["number"] = number
    return {k: v for k, v in out.items() if v}


def houses(d):
    numbers, by = {b: [n, d["streets"][s]] for b, s, n in d["numbers"]}, grouped(d)
    out = {str(k): house(by.get(k, []), numbers.get(k)) for k in sorted({*by, *numbers})}
    return {"note": "What stands round and on White City's houses, by tools/export/built.py", "houses": {k: v for k, v in out.items() if v}}
