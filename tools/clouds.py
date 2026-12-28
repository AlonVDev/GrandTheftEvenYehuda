"""The clouds of the game's sky: python3 tools/clouds.py

Grows a field of small summer clouds in a box of air, lets the sun shine through it and photographs it from the ground
into public/tex/clouds.webp (strong devices and desktop) and clouds_s.webp (phones). Red: how bright the cloud is, green:
how much of the sky it hides. Across: all round from north through east; up: from the horizon to straight above.
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, zoom

ROOT = Path(__file__).resolve().parent.parent
# The game's own sun: x east, y up, z south.
SUN = np.array([float(v) for v in re.search(r'toSun: new THREE.Vector3\(([^)]*)\)', (ROOT / 'src/render/light.ts').read_text())[1].split(',')])
WIDE, TALL, CELL, BASE = 512, 40, 25.0, 1100.0  # cells across (it repeats), cells up, metres per cell, height of the flat undersides
SIZES = {'': (2048, 512, 84), '_s': (1024, 256, 70)}
LIMIT_KB = {'': 140, '_s': 32}


def noise(rng, period, shape):
    """Smooth noise that repeats, with about `period` cells between its hills."""
    n = [max(2, round(s / period)) for s in shape]
    grid = rng.random(n).astype(np.float32)
    axes = [np.arange(s, dtype=np.float32) * k / s for s, k in zip(shape, n)]
    pad = np.pad(grid, 3, mode='wrap')
    return map_coordinates(pad, np.meshgrid(*[a + 3 for a in axes], indexing='ij', copy=False), order=3 if shape[1] < 100 else 2, prefilter=True).astype(np.float32)


def field():
    """Water per cell. Axes: up, south, east."""
    rng = np.random.default_rng(11)
    flat = sum(noise(rng, p, (WIDE, WIDE)) * a for p, a in ((85, .42), (40, .36), (18, .24)))
    flat = (flat - flat.min()) / (flat.max() - flat.min())
    body = np.clip((flat - np.quantile(flat, .66)) / (1 - np.quantile(flat, .66)), 0, 1) ** .6
    lumps = sum(noise(rng, p, (TALL, WIDE, WIDE)) * a for p, a in ((18, .5), (9, .28), (4.5, .17), (2.4, .1)))
    lumps = (lumps - lumps.mean()) / lumps.std()
    up = (np.arange(TALL, dtype=np.float32) / TALL)[:, None, None]
    # Flat below, and the more water stands over a place, the higher the cloud builds up.
    shape = body[None] * .95 - up * 1.1 + np.minimum(up * 7, 1) * .16 - .16 + lumps * (.09 + up * .16)
    return np.clip(shape * 3.2, 0, 1) * (body[None] > 0)


def light(water, sun):
    """How much sun reaches each cell: walk toward the sun, layer by layer from the top."""
    out, depth = np.empty_like(water), np.zeros_like(water[0])
    dx, dz = sun[0] / sun[1], sun[2] / sun[1]
    ii, jj = np.meshgrid(np.arange(WIDE, dtype=np.float32), np.arange(WIDE, dtype=np.float32), indexing='ij')
    for k in range(TALL - 1, -1, -1):
        depth = map_coordinates(depth, [ii + dz, jj + dx], order=1, mode='grid-wrap')
        out[k] = depth
        depth = depth + water[k] / sun[1]
    return out


def look(water, depth, w, h):
    sun = SUN / np.linalg.norm(SUN)
    az, el = (np.arange(w) + .5) / w * 2 * np.pi, (np.arange(h) + .5) / h
    # More rows near the horizon, where most clouds are seen.
    el = el ** 1.4 * np.pi / 2
    e, a = np.meshgrid(el, az, indexing='ij')
    d = np.stack([np.cos(e) * np.sin(a), np.sin(e), -np.cos(e) * np.cos(a)]).astype(np.float32)
    cos = np.clip(np.tensordot(sun, d, 1), -1, 1)
    # Light scatters mostly forward, so clouds near the sun have bright rims.
    rim = lambda g: (1 - g * g) / (1 + g * g - 2 * g * cos) ** 1.5
    phase = .75 + .35 * rim(.55) * .35 + .12 * rim(.82) * .2
    bright, clear, steps = np.zeros((h, w), np.float32), np.ones((h, w), np.float32), 90
    top = TALL * CELL
    slope = np.maximum(d[1], .05)
    long = np.minimum(top / slope, 5200) / steps
    for i in range(steps):
        t = BASE / slope + (i + .5) * long
        y = d[1] * t - BASE
        at = [y / CELL, d[2] * t / CELL, d[0] * t / CELL]
        flat = [np.clip(at[0], 0, TALL - 1), at[1] % WIDE, at[2] % WIDE]
        q = map_coordinates(water, flat, order=1, mode='grid-wrap')
        if q.max() <= 0:
            continue
        s = map_coordinates(depth, flat, order=1, mode='grid-wrap')
        up = np.clip(y / top, 0, 1)
        # Straight sun, the same light after many bounces, and the blue sky from above.
        lit = phase * (.6 * np.exp(-s * .42) + .4 * np.exp(-s * .07)) * (1 - .45 * np.exp(-q * 3.5)) + .4 + .16 * up
        a = 1 - np.exp(-q * long / CELL * .55)
        bright += clear * a * lit
        clear *= 1 - a
    hide = (1 - clear) * np.clip((np.degrees(e) - 2.2) / 5, 0, 1)
    # Thin veils of ice high above, drawn out by the wind.
    veil = noise(np.random.default_rng(4), 60, (WIDE, WIDE)) * .55 + noise(np.random.default_rng(5), 22, (WIDE, WIDE)) * .3 + noise(np.random.default_rng(6), 9, (WIDE, WIDE)) * .15
    x, z = d[0] / slope * 60, d[2] / slope * 60
    thin = map_coordinates(veil, [(x * .35 + z * 1.3) % WIDE, (x * 1.1 - z * .3) * .28 % WIDE], order=1, mode='grid-wrap')
    thin = np.clip((thin - .5) * 2.6, 0, 1) * .34 * np.clip((np.degrees(e) - 12) / 25, 0, 1)
    bright = bright + clear * thin * 1.25
    clear = clear * (1 - thin)
    return np.clip(bright / np.maximum(1 - clear, 1e-3), 0, 1.6) / 1.6, hide


def main():
    water = field()
    depth = light(water, SUN / np.linalg.norm(SUN))
    bad = 0
    big = SIZES[''][:2]
    bright, hide = look(water, depth, *big)
    # Where there is no cloud the brightness is that of its neighbours, so no dark edge shows between pixels.
    small = [zoom(v, .25, order=1) for v in (bright * hide, hide)]
    fill = zoom(small[0], 4, order=1) / np.maximum(zoom(small[1], 4, order=1), .02)
    bright = np.where(hide > .02, bright, np.where(fill > .05, fill, .6))
    for end, (w, h, quality) in SIZES.items():
        pic = Image.fromarray((np.stack([bright, hide, bright], -1)[::-1].clip(0, 1) * 255 + .5).astype(np.uint8)).resize((w, h), Image.LANCZOS)
        file = ROOT / f'public/tex/clouds{end}.webp'
        pic.save(file, quality=quality, method=6)
        kb = file.stat().st_size / 1000
        bad += kb > LIMIT_KB[end]
        print(f"{'FAIL' if kb > LIMIT_KB[end] else 'PASS'} {file.name}: {w}x{h}, {kb:.0f} KB of {LIMIT_KB[end]}, {hide.mean():.0%} of the sky covered")
    sys.exit(bool(bad))


if __name__ == '__main__':
    main()
