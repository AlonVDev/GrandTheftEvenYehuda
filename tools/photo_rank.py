"""Which aerial photos matter most for making the map right: Hadassim, then landmarks and places we
know a lot about. No network.

  python tools/photo_rank.py next [count]          the best photos that are saved and not finished yet, and why
  python tools/photo_rank.py look <x> <y> [reach]  the photo beside the same photo with our map over it, as one picture
                                                   in out/photo_rank/ (x, y and reach in map metres). Needs Pillow and the map build.

The /map page shows the same order. Finished photos are listed in data/report/photo_done.json."""
import json
import sys
from pathlib import Path

from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box

from govmap_geo import tile_to_lonlat
from photo_order import AROUND, NEAR, metres

ROOT = Path(__file__).resolve().parent.parent
GROUPS = ("rank_landmarks", "rank_known", "rank_homes", "rank_open")
START = (828, 205)  # the Karaso centre, where the game starts
FAR = 1800  # metres from START where closeness stops counting
CENTRES = {1115: 40, 1267: 30}  # Karaso and the mall
LANDMARKS = {"school", "public", "kindergarten", "sports"}  # kinds of building
PLACES = {"school", "cemetery"}  # kinds of land
MAIN = {"trunk", "primary", "secondary", "tertiary"}
# What one thing of each kind adds, and how much a kind may add in all.
WORTH = {"landmark": (8, 16), "major": (6, 24), "shop": (4, 16), "play": (3, 9), "facts": (3, 9), "stop": (2, 4), "main": (4, 4), "crossing": (1, 3), "measured": (1, 4)}
CLOSE = 12
FIRST = 50  # Hadassim comes before everything else, as in photo_order.py (Alon, 2026-12-30)
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"


def read(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def things():
    """Everything that makes a photo worth more: kind, shape."""
    area = lambda ring: Polygon(ring).buffer(0)
    buildings = {b["id"]: b for b in read("in/wc/buildings.json")["buildings"]}
    for i, b in buildings.items():
        if b["kind"] in LANDMARKS and "annexOf" not in b:
            yield "landmark", area(b["ring"])
    for i in read("in/wc/house_facts.json"):
        if int(i) in buildings:
            yield "facts", area(buildings[int(i)]["ring"])
    for i in CENTRES:
        yield i, area(buildings[i]["ring"]).buffer(12)
    for a in read("in/wc/landuse.json")["areas"]:
        if a["kind"] in PLACES and a["name"]:
            for s in a["shapes"]:
                yield "landmark", Polygon(s[0]).buffer(0)
    for f in read("in/wc/parks.json")["floors"]:
        yield "play", area(f["ring"])
    for s in read("in/shops.json")["shops"]:
        yield "major" if s["major"] else "shop", Point(s["x"], s["y"]).buffer(4)
    for r in read("in/wc/streets.json")["roads"]:
        if r["class"] in MAIN:
            yield "main", LineString(r["pts"]).buffer(r["w"] / 2)
    for s in read("in/gey/bus_stops.json"):
        yield "stop", Point(s[:2]).buffer(4)
    for c in read("fixes/crossings.json")["seen"]:
        yield "crossing", Point(c[:2]).buffer(2)
    for b in read("in/gey/buildings.json"):
        yield "measured", area(b["ring"])
    for b in buildings.values():
        yield "house", area(b["ring"]).buffer(AROUND)
    for p in read("in/wc/streets.json")["asphalt"]:
        yield "street", Polygon(p[0], p[1:]).buffer(0)


def rank(photos):
    """For every photo of the page's grid: None outside the border, else (place in GROUPS, score, what it shows)."""
    border = Polygon(read("in/gey/playarea.json")["ring"])
    hadassim = Polygon(read("in/gey/hadassim.json")["ring"]).buffer(NEAR)
    kinds, shapes = zip(*things())
    tree, out = STRtree(shapes), []
    for j in range(len(photos["rows"])):
        for i in range(len(photos["rows"][0])):
            x0, y1 = metres(*tile_to_lonlat(photos["x0"] + i, photos["y0"] + j, photos["zoom"]))
            x1, y0 = metres(*tile_to_lonlat(photos["x0"] + i + 1, photos["y0"] + j + 1, photos["zoom"]))
            shown = box(x0, y0, x1, y1)
            if not border.intersects(shown):
                out.append(None)
                continue
            count = {}
            for k in tree.query(shown, "intersects"):
                count[kinds[k]] = count.get(kinds[k], 0) + 1
            score = sum(min(count.get(k, 0) * each, most) for k, (each, most) in WORTH.items()) + sum(v for k, v in CENTRES.items() if k in count)
            score += CLOSE * max(0, 1 - shown.centroid.distance(Point(START)) / FAR)
            first = hadassim.intersects(shown)
            score += FIRST * first
            group = 0 if first or count.keys() & {"landmark", "major", "play", *CENTRES} else 1 if count.keys() & {"shop", "facts", "stop", "main"} else 2 if count.keys() & {"house", "street"} else 3
            out.append((group, round(score * 10), count))
    return out


def packed():
    """For the /map page: three signs a photo, the group and the score in base 36; dots outside the border."""
    photos = json.loads((ROOT / "src" / "map" / "data" / "photos.json").read_text())
    marks = [r and f"{r[0]}{DIGITS[min(r[1], 1295) // 36]}{DIGITS[min(r[1], 1295) % 36]}" for r in rank(photos)]
    return {"groups": GROUPS, "marks": "".join(m or "..." for m in marks), "done": read("report/photo_done.json")["done"]}


def following(count):
    photos = json.loads((ROOT / "src" / "map" / "data" / "photos.json").read_text())
    done, w = set(read("report/photo_done.json")["done"]), len(photos["rows"][0])
    name = lambda n: f"{photos['x0'] + n % w}/{photos['y0'] + n // w}"
    ranks = rank(photos)
    left = [n for n, r in enumerate(ranks) if r and photos["rows"][n // w][n % w] == "1" and name(n) not in done]
    left.sort(key=lambda n: (ranks[n][0], -ranks[n][1]))
    print(f"{len(left)} saved photos to go, {len(done)} finished; left in each group: " + ", ".join(f"{g[5:]} {sum(ranks[n][0] == k for n in left)}" for k, g in enumerate(GROUPS)))
    for n in left[:count]:
        x, y = metres(*tile_to_lonlat(photos["x0"] + n % w + 0.5, photos["y0"] + n // w + 0.5, photos["zoom"]))
        print(f"{name(n)} at {x:.0f} {y:.0f}: {GROUPS[ranks[n][0]][5:]} {ranks[n][1] / 10:.0f}, " + " ".join(f"{k}={v}" for k, v in ranks[n][2].items()))


def look(x, y, reach=24.0):
    from PIL import Image, ImageDraw

    from photo_check import TILES, Photo

    photo, side = Photo(TILES), 1000
    layout, street = (json.loads((ROOT / "out" / "map" / f"{n}.json").read_text(encoding="utf-8")) for n in ("2_layout", "5_street"))
    left, top = map(int, photo.px((x - reach, y + reach)))
    right, low = map(int, photo.px((x + reach, y - reach)))
    size = right - left
    plain = Image.new("RGB", (size, size))
    h, w = photo.rgb.shape[:2]
    plain.paste(Image.fromarray(photo.rgb[max(top, 0) : min(low, h), max(left, 0) : min(right, w)]), (max(-left, 0), max(-top, 0)))
    plain = plain.resize((side, side))
    ours = plain.copy()
    draw, by = ImageDraw.Draw(ours), side / size
    at = lambda p: tuple((photo.px(p[:2]) - [left, top]) * by)
    near = lambda p: abs(p[0] - x) < reach * 2 and abs(p[1] - y) < reach * 2

    def ring(points, colour, width=2, closed=True):
        for a, b in zip(points, points[1:] + points[:1] if closed else points[1:]):
            if near(a) or near(b):
                draw.line([at(a), at(b)], fill=colour, width=width)

    for key, colour in (("asphalt", "#00c8ff"), ("sidewalk", "#ff5050")):
        for p in layout[key]:
            for r in p:
                ring(r, colour)
    for i in layout["islands"]:
        for r in i["shape"]:
            ring(r, "#ffff00")
    for b in layout["buildings"]:
        ring(b["ring"], "#ff9de0")
    for s in street["stripes"]:
        for r in s:
            ring(r, "#00ff60", 1)
    for f in street["fences"]:
        ring(f["pts"], "#ff8a00", 1, closed=False)
    for t in layout["trees"]:
        if near(t):
            px, py = at(t)
            draw.ellipse([px - 4, py - 4, px + 4, py + 4], outline="#a0ff30", width=2)
    sheet = Image.new("RGB", (2 * side, side))
    sheet.paste(plain, (0, 0))
    sheet.paste(ours, (side, 0))
    marks, step = ImageDraw.Draw(sheet), 5 if reach < 40 else 20
    for k in range(-int(reach / step), int(reach / step) + 1):
        gx, gy = round(x / step) * step + k * step, round(y / step) * step + k * step
        marks.text((at((gx, y))[0], 2), str(gx), fill="white", stroke_width=1, stroke_fill="black")
        marks.text((2, at((x, gy))[1]), str(gy), fill="white", stroke_width=1, stroke_fill="black")
    out = ROOT / "out" / "photo_rank" / f"{x:.0f}_{y:.0f}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, quality=88)
    print(out)


if __name__ == "__main__":
    if sys.argv[1:2] == ["next"]:
        following(int(sys.argv[2]) if len(sys.argv) > 2 else 20)
    elif sys.argv[1:2] == ["look"] and len(sys.argv) > 3:
        look(*map(float, sys.argv[2:5]))
    else:
        sys.exit(__doc__)
