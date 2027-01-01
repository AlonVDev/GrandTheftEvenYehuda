"""Furniture and small structures put together from boxes and loose shapes: benches, decks, steps, fences, boulders. Used by hadassim.py."""
import math

import numpy as np

WOOD, IRON, CONCRETE, SOIL = "#a8682e", "#4a4d50", "#b9b4aa", "#6d5340"


class Kit:
    """Collects boxes and triangles. A part is drawn at u (along), v (to its left) and a height, from the place it stands on, or from `base`, a height over the sea."""

    def __init__(self, ground):
        self.ground, self.base, self.boxes, self.shapes, self.wires = ground, None, [], [], []
        self.x = self.y = self.z = self.yaw = 0

    def at(self, x, y, deg, z=None):
        self.x, self.y, self.yaw = x, y, math.radians(deg)
        self.z = z if z is not None else self.ground(x, y) if self.base is None else self.base

    def point(self, u, v):
        c, s = math.cos(self.yaw), math.sin(self.yaw)
        return self.x + c * u - s * v, self.y + s * u + c * v

    def box(self, surface, u, v, up, l, w, h, color, turn=0, top=None):
        x, y = self.point(u, v)
        self.boxes.append((surface, [round(x, 2), round(y, 2), round(self.z + up, 2), round(l, 3), round(w, 3), round(h, 3), round(self.yaw + turn, 3), color, *([top] if top else [])]))

    def triangles(self, surface, color, tris):
        self.shapes.append((surface, color, np.array(tris, float)))

    def line(self, pts, step):
        """The pieces of a line, none longer than step: middle, length and direction."""
        for a, b in zip(pts, pts[1:]):
            l = math.dist(a, b)
            n = max(1, math.ceil(l / step))
            for k in range(n):
                t = (k + 0.5) / n
                yield a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, l / n, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))


def tone(color, k):
    return "#" + "".join(f"{min(255, round(int(color[i:i + 2], 16) * k)):02x}" for i in (1, 3, 5))


def boards(k, u, v, l, w, high, color, thick=None):
    """A closed platform with planks on it, a dark gap between each two."""
    foot = -0.3 if thick is None else high - thick
    k.box("paint", u, v, foot, l, w, high - 0.03 - foot, tone(color, 0.6))
    n = max(1, round(w / 0.17))
    for i in range(n):
        k.box("paint", u, v - w / 2 + (i + 0.5) * w / n, high - 0.03, l, w / n - 0.015, 0.03, tone(color, 0.94 + 0.12 * (i * 7 % 5) / 4))


# Every part below is one line of data/facts/hadassim.json or mall.json: its name, then its values.

def bench(k, x, y, deg, color, long=1.8):
    """Slats on iron legs, its back on the left."""
    k.at(x, y, deg)
    for i in range(3):
        k.box("paint", 0, -0.18 + i * 0.16, 0.42, long, 0.13, 0.04, color)
        k.box("paint", 0, 0.27 + i * 0.02, 0.52 + i * 0.15, long, 0.035, 0.12, color)
    for u in (-long / 2 + 0.12, long / 2 - 0.12):
        k.box("paint", u, 0, 0, 0.06, 0.42, 0.42, color)
        k.box("paint", u, 0.29, 0, 0.06, 0.06, 0.92, color)
        k.box("paint", u, 0.02, 0.6, 0.06, 0.5, 0.05, color)


def slab(k, x, y, deg, long=1.9, color=WOOD):
    """A thick beam to sit on."""
    k.at(x, y, deg)
    boards(k, 0, 0, long, 0.5, 0.4, color, 0.18)
    for u in (-long * 0.36, long * 0.36):
        k.box("paint", u, 0, 0, 0.2, 0.44, 0.22, color)


def picnic(k, x, y, deg, color=WOOD):
    k.at(x, y, deg)
    for i in range(5):
        k.box("paint", 0, (i - 2) * 0.15, 0.72, 1.8, 0.14, 0.05, tone(color, 0.94 + 0.12 * (i * 3 % 5) / 4))
    for v in (-0.72, 0.72):
        k.box("paint", 0, v, 0.42, 1.8, 0.26, 0.05, color)
    for u in (-0.62, 0.62):
        k.box("paint", u, 0, 0.36, 0.08, 1.6, 0.08, color)
        for v in (-0.5, 0.5):
            k.box("paint", u, v, 0, 0.08, 0.09, 0.72, color)


def deck(k, x, y, deg, long, wide, high, color="#7a3528", hole=0):
    """A low platform of boards, with an opening for a tree where asked."""
    k.at(x, y, deg)
    parts = [(0, 0, long, wide)]
    if hole:
        a, b = (long - hole) / 2, (wide - hole) / 2
        parts = [(-(hole + a) / 2, 0, a, wide), ((hole + a) / 2, 0, a, wide), (0, (hole + b) / 2, hole, b), (0, -(hole + b) / 2, hole, b)]
        k.box("mark", 0, 0, -0.05, hole, hole, high * 0.8, SOIL)
    for u, v, l, w in parts:
        boards(k, u, v, l, w, high, color)


def steps(k, x, y, deg, wide, count, tread, color, surface="path", up=0):
    """A flight that goes down along its direction, from the ground at its upper edge to the ground at its foot."""
    k.at(x, y, deg)
    top, bottom = k.ground(*k.point(-0.15, 0)), k.ground(*k.point(count * tread + 0.15, 0))
    k.z = bottom + up
    rise = (top - bottom) / count
    for i in range(count):
        if surface == "boards":
            boards(k, (i + 0.5) * tread, 0, tread + 0.02, wide, top - bottom - i * rise, color)
        else:
            k.box(surface, (i + 0.5) * tread, 0, -0.4, tread + 0.02, wide, 0.4 + (top - bottom) - i * rise, color)


def tiers(k, x, y, deg, long, count, deep, rise, color="#7a3528", surface="boards"):
    """Long seats, each higher than the one before it; they rise to the left."""
    k.at(x, y, deg)
    for i in range(count):
        if surface == "boards":
            boards(k, 0, (i + 0.5) * deep, long, deep + 0.02, (i + 1) * rise, color)
        else:
            k.box(surface, 0, (i + 0.5) * deep, -0.4, long, deep + 0.02, 0.4 + (i + 1) * rise, color)


def wall(k, pts, thick, high, surface, color, top=None, step=3, cap=None):
    """A wall along a line. It follows the ground in steps, or ends level at the height `top`."""
    for x, y, l, deg in k.line(pts, step):
        k.at(x, y, deg)
        lo = min(k.ground(*k.point(u, v)) for u in (-l / 2, 0, l / 2) for v in (-0.5, 0.5))
        hi = max(k.ground(*k.point(u, 0)) for u in (-l / 2, 0, l / 2)) + high if top is None else top
        k.z = 0
        k.box(surface, 0, 0, lo - 0.3, l + thick * 0.5, thick, hi - lo + 0.3, color)
        if cap:
            k.box("paint", 0, 0, hi, l + thick * 0.5, thick + 0.08, 0.07, cap)


def rail(k, pts, high, color, foot=None, gap=0.13, bars=True, slope=False, ramp=None):
    """Iron posts with two rails and thin bars between them. `foot` puts it level on a wall, `ramp` lifts its two ends over the ground."""
    way = list(k.line(pts, 0.8 if slope or ramp else 2))
    for i, (x, y, l, deg) in enumerate(way):
        k.at(x, y, deg, foot)
        k.z += ramp[0] + (ramp[1] - ramp[0]) * (i + 0.5) / len(way) if ramp else 0
        k.box("paint", -l / 2, 0, -0.1, 0.05, 0.05, high + 0.15, color)
        for up in ((0.12, high - 0.05) if bars else (high * 0.5, high - 0.05)):
            k.box("paint", 0, 0, up, l + 0.04, 0.035, 0.04, color)
        n = int(l / gap) if bars else 0
        for i in range(1, n):
            k.box("paint", -l / 2 + i * l / n, 0, 0.12, 0.02, 0.02, high - 0.17, color)
    k.at(*pts[-1], 0, foot)
    k.box("paint", 0, 0, -0.1, 0.05, 0.05, high + 0.15, color)


def kerb(k, pts, color="#c9c0b0", wide=0.14, high=0.09):
    for x, y, l, deg in k.line(pts, 1.2):
        k.at(x, y, deg)
        k.box("paint", 0, 0, -0.2, l + 0.03, wide, 0.2 + high, color)


def rock(k, x, y, size, color="#c9bda6"):
    """A boulder: a lumpy ball, flat at its foot, another one at every place."""
    z, rnd = k.ground(x, y), np.random.default_rng(int(x * 100) * 7919 + int(y * 100))
    rows, n = 4, 7
    ring = [[((0.62 + 0.38 * rnd.random()) * size * math.cos(a) * r, (0.55 + 0.3 * rnd.random()) * size * math.sin(a) * r) for a in np.arange(n) * 2 * math.pi / n] for r in (0.9, 1, 0.8, 0.35)]
    turn, high = rnd.random() * math.pi, (-0.15, 0.18, 0.42, 0.58)
    c, s = math.cos(turn), math.sin(turn)
    p = [[(x + u * c - v * s, y + u * s + v * c, z + high[j] * size * (0.9 + 0.2 * rnd.random())) for u, v in ring[j]] for j in range(rows)]
    top, tris = (x, y, z + 0.62 * size), []
    for j in range(rows - 1):
        for i in range(n):
            a, b, d, e = p[j][i], p[j][(i + 1) % n], p[j + 1][(i + 1) % n], p[j + 1][i]
            tris += [(a, b, d), (a, d, e)]
    tris += [(p[-1][i], p[-1][(i + 1) % n], top) for i in range(n)]
    k.triangles("stone", color, tris)


def rocks(k, pts, size, color="#c9bda6"):
    """A row of boulders along a line."""
    for x, y, l, _ in k.line(pts, size * 1.25):
        rock(k, x, y, size, color)


def block(k, x, y, deg, long, wide, high, color, surface="paint", up=0):
    k.at(x, y, deg)
    k.box(surface, 0, 0, up - (0.2 if up == 0 else 0), long, wide, high + (0.2 if up == 0 else 0), color)


def planter(k, x, y, deg, long, wide, high, color, surface="brick"):
    """Four low walls round a bed of soil."""
    k.at(x, y, deg)
    for u, v, l, w in ((0, wide / 2, long, 0.2), (0, -wide / 2, long, 0.2), (long / 2, 0, 0.2, wide), (-long / 2, 0, 0.2, wide)):
        k.box(surface, u, v, -0.2, l, w, high + 0.2, color)
    k.box("mark", 0, 0, -0.2, long - 0.2, wide - 0.2, high + 0.12, SOIL)


def tub(k, x, y, radius, high, color):
    """A round planter of eight sides."""
    for i in range(8):
        k.at(x, y, i * 45)
        k.box("paint", radius * 0.92, 0, -0.1, 0.16, radius * 0.86, high + 0.1, color)
        if i < 4:
            k.box("mark", 0, 0, -0.1, radius * 1.7, radius * 0.7, high, SOIL)


def pit(k, x, y, deg, size=1.1):
    """The bare square a tree stands in."""
    k.at(x, y, deg)
    k.box("mark", 0, 0, -0.1, size, size, 0.115, SOIL)


def lamp(k, x, y, high, color="#6f757a"):
    k.at(x, y, 0)
    k.box("paint", 0, 0, -0.2, 0.17, 0.17, high + 0.2, color)
    for up in (0.9, 1.5, 2.1):
        k.box("paint", 0, 0, up, 0.185, 0.185, 0.16, "#d9d8c8")


def pole(k, x, y, high, color="#5d4a3a"):
    k.at(x, y, 0)
    k.box("wood", 0, 0, -0.3, 0.2, 0.2, high + 0.3, color)


def board(k, x, y, deg, wide, high, up, color="#e8e6de", post="#9aa0a4", frame=None):
    """A board on a post; its front looks to the right of its direction."""
    k.at(x, y, deg)
    k.box("paint", 0, 0.04, -0.2, 0.06, 0.06, up + high + 0.2, post)
    if frame:
        k.box("paint", 0, 0, up - 0.07, wide + 0.14, 0.03, high + 0.14, frame)
    k.box("paint", 0, -0.02, up, wide, 0.03, high, color)


def bin_(k, x, y, color="#a99f8f"):
    """A concrete bin with a black bag."""
    for i in range(3):
        k.at(x, y, i * 60)
        k.box("paint", 0, 0, -0.1, 0.5, 0.29, 0.8, color, top="#1d1d1f")


def flowers(k, x, y, deg, long, up=0, color="#b8482e"):
    """A long flower box; its plants are in the list of plants."""
    k.at(x, y, deg)
    k.box("paint", 0, 0, up, long, 0.3, 0.26, color, top=SOIL)


def wedge(k, x, y, deg, long, wide, low, high, color):
    """A ramp that rises along its direction, closed at its sides."""
    k.at(x, y, deg)
    p = lambda u, v, up: (*k.point(u, v), k.z + up)
    a, b, w = -long / 2, long / 2, wide / 2
    lo, hi = [p(a, -w, low), p(a, w, low)], [p(b, -w, high), p(b, w, high)]
    foot = [p(a, -w, -0.4), p(a, w, -0.4), p(b, w, -0.4), p(b, -w, -0.4)]
    quad = lambda q: [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    k.triangles("paint", color, [*quad([lo[0], hi[0], hi[1], lo[1]]), *quad([foot[0], foot[3], hi[0], lo[0]]), *quad([foot[2], foot[1], lo[1], hi[1]]), *quad([foot[3], foot[2], hi[1], hi[0]]), *quad([foot[1], foot[0], lo[0], lo[1]])])


def wire(k, ax, ay, az, bx, by, bz, sag=0.5):
    """An overhead cable between two heights over the ground."""
    k.wires.append([ax, ay, round(k.ground(ax, ay) + az, 2), bx, by, round(k.ground(bx, by) + bz, 2), sag, 0.02])


def solar(k, x, y, deg, long, wide, low, high, color="#1c2535"):
    """Rows of solar panels on a roof, from the height of their right edge to that of their left one, over the sea."""
    k.at(x, y, deg, 0)
    n, m = max(1, round(long / 1.05)), max(1, round(wide / 1.75))
    p = lambda u, v: (*k.point(-long / 2 + long * u, -wide / 2 + wide * v), low + (high - low) * v)
    for i in range(n):
        for j in range(m):
            a, b, c, d = (i + 0.03) / n, (i + 0.97) / n, (j + 0.02) / m, (j + 0.98) / m
            q = [p(a, c), p(b, c), p(b, d), p(a, d)]
            k.triangles("paint", color, [(q[0], q[1], q[2]), (q[0], q[2], q[3])])


def skirt(k, x, y, low, high, wide, color="#8f7c63"):
    """The dry fronds that hang round the trunk of a fan palm: ragged rows, each over the one below."""
    z, rnd, n = k.ground(x, y), np.random.default_rng(int(x * 100) * 7919 + int(y * 100)), 13
    rows = max(3, round((high - low) / 0.75))
    for j in range(rows):
        top, foot, tris = low + (high - low) * (j + 1.35) / rows, low + (high - low) * j / rows, []
        out = wide * (0.55 + 0.45 * math.sin(math.pi * (0.25 + 0.6 * j / rows)))
        for i in range(n):
            a, b, m = (2 * math.pi * (i + q + 0.5 * (j % 2)) / n for q in (0, 1.25, 0.6))
            r, hang = out * (0.8 + 0.4 * rnd.random()), foot - 0.45 * rnd.random()
            tris.append(((x + 0.2 * math.cos(a), y + 0.2 * math.sin(a), z + top), (x + r * math.cos(m), y + r * math.sin(m), z + hang), (x + 0.2 * math.cos(b), y + 0.2 * math.sin(b), z + top)))
            tris.append(((x + r * 0.8 * math.cos(a), y + r * 0.8 * math.sin(a), z + foot + 0.3), (x + r * math.cos(b), y + r * math.sin(b), z + hang - 0.15), (x + 0.22 * math.cos(m), y + 0.22 * math.sin(m), z + top)))
        k.triangles("cloth", tone(color, 0.8 + 0.35 * rnd.random()), tris)


def tennis(k, x, y, deg, color="#66789a", legs="#b5362c"):
    """A table for table tennis on two bent legs."""
    k.at(x, y, deg)
    k.box("paint", 0, 0, 0.72, 2.74, 1.52, 0.05, color)
    k.box("paint", 0, 0, 0.77, 0.02, 1.7, 0.15, legs)
    for u in (-1, 1):
        for v in (-0.5, 0.5):
            for i in range(4):
                k.box("paint", u * (0.32 + 0.24 * i), v, 0.68 * (1 - (1 - i / 3) ** 2), 0.27, 0.06, 0.07, legs)
            k.box("paint", u * 1.0, v, -0.05, 0.06, 0.06, 0.78, legs)


def gym(k, x, y, deg, frame="#2f4f8f", bars="#c8453a"):
    """Climbing bars: four posts, two ladders and rungs between them."""
    k.at(x, y, deg)
    for u in (-1.8, 0, 1.8):
        for v in (-0.7, 0.7):
            k.box("paint", u, v, -0.1, 0.1, 0.1, 2.5, bars)
    for v in (-0.7, 0.7):
        k.box("paint", 0, v, 2.25, 3.6, 0.07, 0.07, frame)
    for i in range(10):
        k.box("paint", -1.6 + i * 0.355, 0, 2.25, 0.04, 1.4, 0.04, frame)
    for i in range(6):
        k.box("paint", -1.8, 0, 0.35 + 0.33 * i, 0.04, 1.4, 0.04, frame)


def mast(k, x, y, high, thick, color="#a9afb3", foot=None, arm=0):
    """A round steel post, on a painted foot where asked, with the flat head of a street lamp where asked."""
    for i in range(4):
        k.at(x, y, i * 45)
        k.box("paint", 0, 0, -0.2, thick, thick * 0.42, high + 0.2, color)
    k.at(x, y, 0)
    if foot:
        k.box("paint", 0, 0, -0.1, 0.8, 0.8, 0.75, foot)
    for u in ((-arm, arm) if arm else ()):
        k.box("paint", u / 2, 0, high - 0.06, arm, 0.09, 0.06, "#2c2f33")


PARTS = {f.__name__.strip("_"): f for f in (bench, slab, picnic, deck, steps, tiers, wall, rail, kerb, rock, rocks, block, planter, tub, pit, lamp, pole, board, bin_, flowers, wedge, wire, solar, skirt, tennis, gym, mast)}
