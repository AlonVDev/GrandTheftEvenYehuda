#!/usr/bin/env python3
"""Reads roofs and pedestrian crossings from GovMap's aerial photo and compares them with the finished map. No network.

  .venv/bin/python tools/photo_read.py run                          all saved photos, about 5 minutes
  .venv/bin/python tools/photo_read.py colours                      the colour of every flat roof, to data/facts/roofs.json
  .venv/bin/python tools/photo_read.py look <what> [--start 0]      a sheet of pictures in out/photo_read/
  .venv/bin/python tools/photo_read.py apply                        crossings confirmed by eye go to data/fixes/crossings.json

what: tiled (flat in our map, tiles in the photo), grey (tiled in our map and grey in the photo: mostly grey tiles, seldom a flat roof),
new, gone, moved, hidden (crossings), roof-ok, crossing-ok.
Needs the finished map (`npm run map`) and the tiles in public/map/photos/20. The sheets show the photo: never in git.
"""
import argparse
import json
import math
import sys
from collections import Counter

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely import box
from shapely.geometry import Polygon
from shapely.ops import unary_union

import photo_check as pc

OUT, FIXES = pc.ROOT / "out" / "photo_read", pc.ROOT / "data" / "fixes" / "crossings.json"
COLOURS = pc.ROOT / "data" / "facts" / "roofs.json"
WARM, COLD = 0.20, 0.14  # red over blue: from here on tiles, and up to here concrete
DARK, SMOOTH = 95, 0.15  # dark roofs without the clutter of a flat one are slate-coloured tiles
STRONG, SHARE = 0.12, 0.36  # white stripes against the asphalt's brightness, and their share of all contrast there
PERIODS = (0.9, 1.0, 1.1)  # metres from one stripe to the next
SPOT = 1.2  # square metres of such pixels make a crossing
SAME, NEAR = 3.0, 9.0  # metres: the same crossing, and the same one at a wrong place


def roof(photo, ring, inset=1.0):
    """tiled, flat or None (can't say) from the colours inside a house's outline."""
    p = Polygon(ring).buffer(-inset)
    if p.area < 25:
        return None
    x0, y0, x1, y1 = p.bounds
    a, c = photo.px([[x0, y1], [x1, y0]]).astype(int)
    im = Image.new("L", tuple(c - a + 1))
    for g in getattr(p, "geoms", [p]):
        ImageDraw.Draw(im).polygon([tuple(q - a) for q in photo.px(list(g.exterior.coords))], fill=1)
    m, rgb = np.array(im, bool), photo.rgb[a[1]:c[1] + 1, a[0]:c[0] + 1].astype(float)
    light = rgb.mean(-1)
    edges = (ndi.gaussian_gradient_magnitude(light, 1)[m] > 12).mean()
    green = pc.greens(rgb)[m].mean()
    lit = m & (light > 75)
    if green > 0.3:
        return None
    if lit.sum() < 0.35 * m.sum() or np.median(light[m]) < DARK:
        warm = np.median((rgb[..., 0] - rgb[..., 2])[m] / np.maximum(rgb[..., 0][m], 1))
        return "tiled" if warm < 0.05 and edges < SMOOTH else None
    warm = np.median((rgb[..., 0] - rgb[..., 2])[lit] / rgb[..., 0][lit])
    return "tiled" if warm >= WARM else "flat" if warm <= COLD else None


def roofs(town):
    whole = {b["annexOf"] for b in town["buildings"] if "annexOf" in b}
    for b in town["buildings"]:
        if "annexOf" in b or b["kind"] in ("shed", "greenhouse", "sports") or b["id"] in whole or not pc.PHOTO.has(b["ring"]):
            continue
        seen, ours = roof(pc.PHOTO, b["ring"]), "flat" if b["roof"] == 0 else "tiled"
        p = Polygon(b["ring"]).centroid
        yield {"id": b["id"], "at": [round(p.x, 1), round(p.y, 1)], "ring": b["ring"], "ours": ours, "seen": seen, "verdict": "unclear" if seen is None else "roof-ok" if seen == ours else "tiled" if seen == "tiled" else "grey"}


def shown(photo, ring, inset=0.8):
    """The colour of a roof as the photo has it, 0..255, without shade, tanks and trees; None where too little of it is seen."""
    p = Polygon(ring).buffer(-inset)
    if p.area < 12:
        return None
    x0, y0, x1, y1 = p.bounds
    a, c = photo.px([[x0, y1], [x1, y0]]).astype(int)
    im = Image.new("L", tuple(c - a + 1))
    for g in getattr(p, "geoms", [p]):
        ImageDraw.Draw(im).polygon([tuple(q - a) for q in photo.px(list(g.exterior.coords))], fill=1)
    rgb = photo.rgb[a[1]:c[1] + 1, a[0]:c[0] + 1].astype(float)
    m = np.array(im, bool) & ~pc.greens(rgb).astype(bool)
    if m.sum() < 0.6 * np.array(im, bool).sum():
        return None
    light = rgb.mean(-1)
    # Most of the roof is one surface: what is near the middle brightness of its sunny part.
    sunny = m & (light > 0.6 * np.percentile(light[m], 75))
    near = sunny & (abs(light - np.median(light[sunny])) < 28)
    return np.median(rgb[near], axis=0) if near.sum() > 40 else None


def linear(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def colours():
    """Flat roofs get their own colour. How bright the photo is comes from the tiled roofs, whose colours White City measured."""
    town, both, flat, hidden_ = pc.load(), [], {}, 0
    for b in town["buildings"]:
        if b["kind"] in ("greenhouse", "sports") or not pc.PHOTO.has(b["ring"]):
            continue
        c = shown(pc.PHOTO, b["ring"])
        if c is None:
            hidden_ += b["roof"] == 0
        elif b["roof"] == 0:
            flat[b["id"]] = (c, b)
        elif b.get("roofColor"):
            both.append(linear(c) / np.maximum(linear([int(b["roofColor"][i:i + 2], 16) for i in (1, 3, 5)]), 1e-3))
    # One number for all three channels: the photo's own tint is part of its light, which is nearly white.
    gain, out, red = float(np.median(np.array(both))), {}, 0
    for n, (c, b) in flat.items():
        red += roof(pc.PHOTO, b["ring"]) == "tiled"  # perhaps not a flat roof at all: `look tiled` shows them
        v = np.clip(linear(c) / gain, 0.01, 0.8)
        s = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
        out[str(n)] = "#" + "".join(f"{round(x * 255):02x}" for x in s)
    COLOURS.write_text(json.dumps({"note": "Colours of flat roofs (building id -> colour), read from GovMap's aerial photo by tools/photo_read.py colours. data/fixes/buildings.json wins over them.", "flat": dict(sorted(out.items(), key=lambda q: int(q[0])))}, indent=0) + "\n")
    print(f"PASS colours: {len(out)} flat roofs, {red} of them look tiled, {hidden_} hidden by trees or shade or too small; the photo is {gain:.2f} times as bright as the {len(both)} tiled roofs")


def stripes(rgb, scale):
    """How strongly white stripes a metre apart fill the place round every pixel: their strength against the brightness there,
    their share of all the contrast there, and the direction they follow one another in."""
    from scipy import fft

    light = rgb.mean(-1, dtype=np.float32)
    ground = ndi.gaussian_filter(light, 0.9 * scale)
    x = light - ground
    size = [fft.next_fast_len(n + 64, real=False) for n in x.shape]
    X, XX = fft.fft2(x, size, workers=-1), fft.rfft2(x * x, size, workers=-1)
    r = int(2.6 * scale)
    v, u = np.mgrid[r:-r - 1:-1, -r:r + 1] / scale
    strength, share, angle = (np.zeros(x.shape, np.float32) for _ in range(3))
    crop = lambda full: full[r:r + x.shape[0], r:r + x.shape[1]]
    for a in np.arange(0, math.pi, math.pi / 14):
        along, side = u * math.cos(a) + v * math.sin(a), -u * math.sin(a) + v * math.cos(a)
        w = np.exp(-(along / 1.0) ** 2 / 2 - (side / 0.75) ** 2 / 2)
        w /= w.sum()
        power = crop(fft.irfft2(XX * fft.rfft2(w, size, workers=-1), size, workers=-1))
        for period in PERIODS:
            s = 2 * abs(crop(fft.ifft2(X * fft.fft2(w * np.exp(-2j * math.pi * along / period), size, workers=-1), workers=-1)))
            better = s > strength
            strength[better], angle[better] = s[better], a
            share[better] = (s * s / 2 / np.maximum(power, 4))[better]
    return strength / np.maximum(ground, 25), share, angle


def painted(town):
    """Every zebra crossing in the photo: [x, y, direction the stripes follow one another in, length, strength]."""
    street = unary_union([Polygon(q[0], q[1:]).buffer(0) for q in town["asphalt"]]).buffer(1.0)
    photo, n, edge = pc.PHOTO, 1000, 60
    out = []
    for y in range(0, photo.rgb.shape[0], n):
        for x in range(0, photo.rgb.shape[1], n):
            a, b = photo.metres(x, y), photo.metres(x + n, y + n)
            here = street.intersection(box(min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])))
            if here.is_empty:
                continue
            u0, v0, u1, v1 = here.bounds
            corner, other = photo.px([[u0, v1], [u1, v0]]).astype(int)
            x0, y0 = np.maximum(corner - edge, 0)
            rgb = photo.rgb[y0:other[1] + edge, x0:other[0] + edge]
            if not rgb.any():
                continue
            im = Image.new("L", (rgb.shape[1], rgb.shape[0]))
            d = ImageDraw.Draw(im)
            for g in getattr(here, "geoms", [here]):
                if g.geom_type == "Polygon":
                    for k, ring in enumerate([g.exterior, *g.interiors]):
                        d.polygon([tuple(q - (x0, y0)) for q in photo.px(list(ring.coords))], fill=int(k == 0))
            strength, share, angle = stripes(rgb, photo.scale)
            on = (strength > STRONG) & (share > SHARE) & np.array(im, bool)
            label, count = ndi.label(on, np.ones((3, 3)))
            for k, part in enumerate(ndi.find_objects(label), 1):
                yy, xx = np.nonzero(label[part] == k)
                if len(yy) < SPOT * photo.scale ** 2:
                    continue
                yy, xx = yy + part[0].start, xx + part[1].start
                turn = np.angle(np.exp(2j * angle[yy, xx]).sum()) / 2
                t = (xx * math.cos(turn) - yy * math.sin(turn)) / photo.scale
                p = photo.metres(x0 + xx.mean(), y0 + yy.mean())
                out.append([round(float(p[0]), 1), round(float(p[1]), 1), round(float(turn), 2), round(float(np.ptp(t)) + 1.5, 1), round(float(strength[yy, xx].max()), 2)])
    return out


def crossings(town):
    """What the photo shows against the crossings the map draws. Two halves with an island between them are one crossing."""
    ours = json.loads((pc.ROOT / "out" / "map" / "5_street.json").read_text())["crossings"]
    seen = []
    for x, y, turn, length, strength in sorted(painted(town), key=lambda q: -q[3]):
        for q in seen:
            along = (x - q["at"][0]) * math.cos(turn) + (y - q["at"][1]) * math.sin(turn)
            far = math.dist((x, y), q["at"])
            if far < 14 and abs(math.sin(turn - q["turn"])) < 0.35 and math.sqrt(max(far * far - along * along, 0)) < 2.5 and abs(along) < (length + q["length"]) / 2 + 4:
                share = length / (length + q["length"])
                q["at"] = [round(q["at"][k] + ((x, y)[k] - q["at"][k]) * share, 1) for k in (0, 1)]
                q["length"] = round(abs(along) + (length + q["length"]) / 2, 1)
                break
        else:
            seen.append({"at": [x, y], "turn": turn, "length": length, "score": strength})
    free = {k for k, q in enumerate(ours) if pc.PHOTO.has([q[:2]])}
    mate = {}
    for far, i, k in sorted((math.dist(q["at"], ours[k][:2]), i, k) for i, q in enumerate(seen) for k in free if math.dist(q["at"], ours[k][:2]) < NEAR):
        if i not in mate and k in free:
            mate[i] = (k, far)
            free.discard(k)
    for i, q in enumerate(seen):
        k, far = mate.get(i, (None, 0))
        yield {**q, "ours": k, "verdict": "new" if k is None else "crossing-ok" if far < SAME else "moved", **({} if k is None else {"from": ours[k][:2]})}
    for k in sorted(free):
        yield {"at": ours[k][:2], "score": 0, "ours": k, "verdict": "hidden" if hidden(ours[k]) else "gone"}


def hidden(at):
    """True when a tree or a dark shadow covers the place in the photo."""
    rgb, _ = pc.PHOTO.cut((at[0], at[1], at[0], at[1]), 3)
    return pc.greens(rgb).mean() > 0.2 or rgb.mean() < DARK


def apply():
    """Write the crossings into data/fixes/crossings.json: what the photo shows and a look by eye confirmed, and White City's marks that the photo rules out."""
    read = lambda p: json.loads(p.read_text(encoding="utf-8"))
    rows, eye = read(OUT / "crossings.json"), read(pc.SEEN)["crossings"]
    known = lambda at, name: any(math.dist(at, p) < SAME for p in eye[name])
    sure = [q for q in rows if q["score"] and not known(q["at"], "wrong") and (q["verdict"] != "new" or known(q["at"], "right"))]
    waiting = sum(q["verdict"] == "new" and not known(q["at"], "wrong") and not known(q["at"], "right") for q in rows)
    marks = read(pc.ROOT / "data" / "in" / "wc" / "marks.json")["crossings"]
    gone = [m[:2] for m in marks if m[:2] in eye["gone"] or pc.PHOTO.has([m[:2]]) and not hidden(m) and not any(math.dist(m[:2], p) < NEAR for p in eye["keep"])]
    note = "Crossings from the aerial photo (tools/photo_read.py apply, after a look by eye). seen: [x, y, direction across the road, length]. gone: White City's marks that the photo rules out or shows better."
    body = ",\n".join(f' "{k}": {json.dumps(v)}' for k, v in (("note", note), ("seen", sorted([*q["at"], q["turn"], q["length"]] for q in sure)), ("gone", gone)))
    FIXES.write_text("{\n" + body + "\n}\n", encoding="utf-8")
    print(f"PASS {FIXES.relative_to(pc.ROOT)}: {len(sure)} crossings from the photo, {len(gone)} of {len(marks)} old marks dropped, {waiting} new finds wait for a look by eye")


def run():
    town = pc.load()
    OUT.mkdir(parents=True, exist_ok=True)
    for name, job in (("roofs", roofs), ("crossings", crossings)):
        rows = list(job(town))
        (OUT / f"{name}.json").write_text(json.dumps(rows))
        print(f"PASS {name}: {len(rows)}: " + ", ".join(f"{n} {v}" for v, n in Counter(r["verdict"] for r in rows).most_common()))


def look(what, start, count, columns=6, size=300):
    rows = [r for name in ("roofs", "crossings") if (OUT / f"{name}.json").exists() for r in json.loads((OUT / f"{name}.json").read_text()) if r["verdict"] == what][start:start + count]
    if not rows:
        sys.exit(f"FAIL nothing called {what} from {start} on: run first")
    sheet, photo = Image.new("RGB", (columns * size, -(-len(rows) // columns) * size)), pc.PHOTO
    for i, r in enumerate(rows):
        half = max(9, max(math.dist(r["at"], p) for p in r["ring"]) + 2) if "ring" in r else 13
        a, k = photo.px(r["at"]) - half * photo.scale, size / (2 * half * photo.scale)
        x, y, m = int(a[0]), int(a[1]), int(2 * half * photo.scale)
        im = Image.fromarray(photo.rgb).crop((x, y, x + m, y + m)).resize((size, size), 3) if min(x, y) < 0 else Image.fromarray(photo.rgb[y:y + m, x:x + m]).resize((size, size), 3)
        d, to = ImageDraw.Draw(im), lambda p: tuple((photo.px(p) - a) * k)
        if "ring" in r:
            d.line([to(p) for p in [*r["ring"], r["ring"][0]]], fill="#30ff30")
        else:
            for p, colour in ((r["at"], "#30ff30"), (r.get("from"), "#ff3030")):
                if p:
                    u, v = to(p)
                    d.ellipse((u - 9, v - 9, u + 9, v + 9), outline=colour, width=2)
        d.text((4, 3), f"{r.get('id', start + i)}  {r.get('score', '')}", fill="white", stroke_width=2, stroke_fill="black")
        sheet.paste(im, (i % columns * size, i // columns * size))
    path = OUT / f"{what}_{start}.jpg"
    sheet.save(path, quality=85)
    print(f"PASS {path}: {len(rows)} pictures")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("job", choices=["run", "colours", "look", "apply"])
    ap.add_argument("what", nargs="?")
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--count", type=int, default=36)
    a = ap.parse_args()
    pc.PHOTO = pc.Photo(pc.TILES)
    look(a.what, a.start, a.count) if a.job == "look" else {"run": run, "colours": colours, "apply": apply}[a.job]()
