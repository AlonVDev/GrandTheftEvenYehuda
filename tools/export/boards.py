"""School gates, name boards on roofs and in parks, flags and the walls against traffic noise from White City, for built.py."""
import math

from campus import X, Z, css

STONE, CAP, BLUE, GATE, BOOTH, BOOTH_ROOF = "#e6e0d2", "#efe9dc", "#2f6e9e", "#2c4f3a", "#efece4", "#9aa3a6"
STEEL, PARK, POST = "#5d6467", "#2f6b46", "#2b2f31"
# Schools are named by what they are: no person's name in the game
NAMES = {'ביה"ס הממלכתי ע"ש יהודה בכר': "בית הספר הממלכתי"}
ROOFS = ("מרכז קהילתי אבן יהודה", "קהילת השחר")
TALL, SHORT = (0.95, 9), (0.45, 2.3)  # how far below the top of its pole the middle of a flag hangs, and how long the pole is
SLANT = 1.07


def gate(b, sign, land):
    """Two stone pillars, the blue beam that carries the school's name on both sides, the open sliding gate and the guard's booth."""
    lines, w, h, x, y, z, ry = b[:7]
    nx, nz = math.sin(ry), math.cos(ry)
    x, z, foot = x - nx * 0.19, z - nz * 0.19, y - 4.25
    ex, ez, yaw = nz, -nx, round(ry, 3)
    at = lambda u, v: (X(x + ex * u + nx * v), Z(z + ez * u + nz * v))
    box = lambda u, v, up, l, d, tall, *color: [*at(u, v), round(foot + up, 2), land, l, d, tall, yaw, *color]
    stone = [box(k * 4, 0, -0.2, 0.9, 0.9, 3.6, STONE) for k in (-1, 1)]
    paint = [box(k * 4, 0, 3.4, 1.05, 1.05, 0.22, CAP) for k in (-1, 1)] + [box(0, 0, 3.62, 8.9, 0.35, 1.25, BLUE)]
    each = [box(6, 0, 0, 4, 0.08, 1.9, GATE), box(7.5, -5, -0.3, 2.4, 2.4, 2.9, BOOTH, BOOTH_ROOF)]
    name = NAMES.get(lines[0], lines[0])
    signs = [sign(name, lines[1], b[7], b[8], x + k * nx * 0.12, y, z + k * nz * 0.12, k * nx, k * nz, w, h) for k in (1, -1)]
    return {"land": land, "out": [round(nx, 4), round(-nz, 4)], "stone": stone, "paint": paint, "each": each, "signs": signs}


def roof_board(front, back, sign):
    """A board over the edge of a flat roof on a steel support."""
    (name,), w, h, x, y, z, ry, bg, fg = front
    nx, nz = math.sin(ry), math.cos(ry)
    signs = [sign(name, "", bg, fg, q[3] - k * nx * 0.05, y, q[5] - k * nz * 0.05, k * nx, k * nz, w, h) for k, q in ((1, front), (-1, back))]
    return [X(x - nx * 0.45), Z(z - nz * 0.45), round(y - h / 2 - 1.45, 2), 0, round(w * 0.9, 2), 0.15, 1.5, round(ry, 3), STEEL], signs


def boards(d, sign):
    paint, signs, flags = [], [], []
    rows, lands = d["board"], d["under"]["board"]
    gates = [gate(b, sign, lands[k]) for k, b in enumerate(rows) if b[1] == 8.2 and k % 2 == 0]
    roofs = [roof_board(b, rows[k + 1], sign) for k, b in enumerate(rows) if b[0][0] in ROOFS and k % 2 == 0]
    for x, y, z, dx, dz, w, h in d["flag"]:
        below, pole = TALL if w > 2 else SHORT
        land = next(g for f, g in zip(d["flag"], d["under"]["flag"]) if f[0] == x and f[2] == z) if w > 2 else None
        flags.append({"at": [X(x), Z(z), round(y + below - pole, 2)], "land": land, "yaw": round(math.atan2(-dz, dx), 3), "w": w, "h": h, "pole": pole, "tilt": 0})
    flags.append({"at": [36.6, -451.05, 40.75], "land": None, "yaw": 0, "w": 1.1, "h": 0.78, "pole": 1.6, "tilt": SLANT, "wall": 90})
    for name, x, y, z, nx, nz in d["sign"]:
        yaw, land = round(math.atan2(nx, nz), 3), round(y, 2)
        px, py = X(x), Z(z)
        paint.append([px, py, round(y + 1.14, 2), land, 2.3, 0.07, 0.62, yaw, PARK])
        paint += [[round(px + k * 0.95 * nz - nx * 0.05, 3), round(py + k * 0.95 * nx + nz * 0.05, 3), round(y - 0.05, 2), land, 0.08, 0.08, 1.8, yaw, POST] for k in (-1, 1)]
        signs.append({**sign(name, "", PARK, "#ffffff", x, y + 1.45, z, nx, nz, 2.3, 0.62), "land": land})
    walls = [[X(a), Z(c), X(e), Z(g), round(tall, 1)] for a, _, c, e, _, g, tall in d["noise"]]
    return {"note": "School gates, name boards, flags and noise walls from White City, by tools/export/built.py", "boxes": {"paint": paint}, "gates": gates,
            "roofs": [r[0] for r in roofs], "signs": signs + [s for r in roofs for s in r[1]], "flags": flags, "noise": walls}
