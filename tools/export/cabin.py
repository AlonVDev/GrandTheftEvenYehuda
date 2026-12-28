"""A cabin for the racing cars that came with an empty one: seats, dashboard, doors and steering wheel of a road car, fitted into the body. Used by racing.py."""
import io

import numpy as np
from PIL import Image

from shapes import pieces, read

# Whose cabin the cars get that came with an empty one. The F40 has its own.
CABIN = "tt"
# In an open car: from the driver's eyes to the middle of the steering wheel.
FREE = np.array([0, -0.22, 0.34])


class Room:
    """The space inside a body: how high, how low and how wide it is at every place, read from its outer skin on a grid."""

    STEP = 0.05

    def __init__(self, shapes):
        spots = []
        for pos, tri in shapes:
            a, b, c = (pos[tri[:, i]] for i in range(3))
            for u in np.linspace(0, 1, 13):
                for v in np.linspace(0, 1 - u, max(1, int(round(12 * (1 - u))) + 1)):
                    spots.append(a + (b - a) * u + (c - a) * v)
        self.p = np.vstack(spots)
        self.low = self.p.min(axis=0) - 0.1
        self.size = np.ceil((np.ptp(self.p, axis=0) + 0.2) / self.STEP).astype(int) + 1
        self.top, self.side = self.field(0, 2, self.p[:, 1]), self.field(1, 2, np.abs(self.p[:, 0]))

    def field(self, u, v, value):
        f = np.full((self.size[u], self.size[v]), -np.inf)
        i = ((self.p - self.low) / self.STEP).astype(int)
        np.maximum.at(f, (i[:, u], i[:, v]), value)
        # A gap in the skin takes the height of its neighbours.
        for _ in range(12):
            q = np.pad(f, 1, constant_values=-np.inf)
            near = np.stack([q[:-2, 1:-1], q[2:, 1:-1], q[1:-1, :-2], q[1:-1, 2:]])
            f = np.where(np.isfinite(f), f, near.max(axis=0))
        return f

    def look(self, f, u, v, pos):
        a, b = (pos[:, u] - self.low[u]) / self.STEP - 0.5, (pos[:, v] - self.low[v]) / self.STEP - 0.5
        i, k = np.clip(a.astype(int), 0, f.shape[0] - 2), np.clip(b.astype(int), 0, f.shape[1] - 2)
        return np.minimum.reduce([f[i, k], f[i + 1, k], f[i, k + 1], f[i + 1, k + 1]])

    def fit(self, pos, gap=0.035):
        """Pushes points in until they are `gap` metres inside the skin."""
        pos = pos.copy()
        for _ in range(2):
            wide = self.look(self.side, 1, 2, pos) - gap
            pos[:, 0] = np.where(np.isfinite(wide), np.clip(pos[:, 0], -np.maximum(wide, 0.05), np.maximum(wide, 0.05)), pos[:, 0])
            high = self.look(self.top, 0, 2, pos) - gap
            pos[:, 1] = np.where(np.isfinite(high), np.minimum(pos[:, 1], high), pos[:, 1])
        return pos

    def deep(self, pos, gap=0.09):
        """Which points lie well inside the skin."""
        return (np.abs(pos[:, 0]) < self.look(self.side, 1, 2, pos) - gap) & (pos[:, 1] < self.look(self.top, 0, 2, pos) - gap)


def cabin(src, e, room, floor, bare):
    """The seats, dashboard, doors and steering wheel of a road car, moved to this driver's seat and fitted into this body.
    bare: only the seat and the wheel, for a car with one seat in the middle."""
    j, d = read(f"{src}/car_c_{CABIN}.glb")
    x = j.get("extras") or j["asset"]["extras"]
    eye, own, out = np.array(e["eye"]), np.array(x["eye"]), []
    # A racing car is lower: the cabin is pressed together between the floor and the driver's eyes.
    by = np.array([0.95 if bare else eye[0] / own[0], min(1, (eye[1] - floor) / (own[1] - 0.3)), 1])
    for name, mat, pos, nor, uv, tri in pieces(j, d):
        if not name.startswith(("int_", "steer_")):
            continue
        if bare and name.startswith("int_"):
            m = pos[tri].mean(axis=1)
            tri = tri[(np.abs(m[:, 0] - own[0]) < 0.27) & (m[:, 2] < 0.24) & (m[:, 2] > -0.75) & (m[:, 1] < 1.2)]
            if not len(tri):
                continue
        # The wheel of an open car stands free above the narrow body.
        free = bare and name.startswith("steer_")
        pos = (pos - np.array(x["steer"])) * 0.75 + eye + FREE if free else room.fit((pos - own) * by + eye)
        side = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
        tri = tri[np.linalg.norm(side, axis=1) > 1e-9]
        look = j["materials"][mat]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
        nor = nor / by
        out.append([name, look, pos, nor / np.linalg.norm(nor, axis=1, keepdims=True), uv, tri])
    pics = {}
    for t in {p[1] for p in out}:
        v = j["bufferViews"][j["images"][j["textures"][t]["source"]]["bufferView"]]
        pics[t] = Image.open(io.BytesIO(d[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]])).convert("RGB")
    e["steer"] = (eye + FREE if bare else (np.array(x["steer"]) - own) * by + eye).round(4).tolist()
    e["steerAxis"] = x["steerAxis"]
    return out, pics


def panel(f, room, eye):
    """A dashboard with three round dials, as wide and high as the body is there."""
    z, back = eye[2] + 0.56, [0, 0, -1.0]
    x = np.linspace(-0.3, 0.3, 13)
    top = room.look(room.top, 0, 2, np.column_stack([x, x * 0, x * 0 + z])) - 0.03
    pos = np.vstack([np.column_stack([x, x * 0 + 0.55, x * 0 + z]), np.column_stack([x, top, x * 0 + z])])
    i = np.arange(12)
    f.add("int_panel", f.material("panel", (0.16, 0.15, 0.14), 0.35, 0.6), pos, np.tile(back, (26, 1)), None, np.vstack([np.column_stack([i, i + 13, i + 1]), np.column_stack([i + 1, i + 13, i + 14])]))
    a = np.linspace(0, 2 * np.pi, 25)[:-1]
    for name, color, size, near in (("int_dials", (0.02, 0.02, 0.022), 0.052, 0.006), ("int_dials2", (0.75, 0.73, 0.66), 0.045, 0.009), ("int_dials3", (0.02, 0.02, 0.022), 0.036, 0.012)):
        p, t = [], []
        for k, at in enumerate((-0.12, 0, 0.12)):
            p.append(np.vstack([[at, 0, 0], np.column_stack([at + np.cos(a) * size, np.sin(a) * size, a * 0])]) + [0, float(top[6]) - 0.1, z - near])
            t += [[k * 25, k * 25 + 1 + n, k * 25 + 1 + (n + 1) % 24] for n in range(24)]
        f.add(name, f.material(name, color, 0.4), np.vstack(p), np.tile(back, (75, 1)), None, np.array(t))
