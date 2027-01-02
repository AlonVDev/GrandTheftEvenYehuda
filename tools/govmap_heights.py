"""Real heights of the land, asked from GovMap's official API (layer "contour", a line every 5 m from heights measured in 2007 to 2009).

    govmap_heights.py ask X Y [HALF]   which lines pass near the points of a grid (every 70 m, HALF steps each way, 2 if left out)
    govmap_heights.py fit              what that says about our land -> data/facts/land.json

GovMap does not give out the lines themselves, so this only checks places where our land looks wrong, never the whole town.
Raw answers stay in data/raw/heights/ (not in git). The token stays in the map page, as in govmap_browser.py.
"""
import asyncio
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "data/build")]
from common import Ground, read  # noqa: E402

RAW, OUT = ROOT / "data/raw/heights", ROOT / "data/facts/land.json"
EVERY, NEAR, LINE = 70, (30, 80), 5   # metres between points, round each point, between two lines
LAND_END = 1840                       # the old map falls into a sea east of this
MOST = 420                            # requests in one run
LAT, LON = math.radians(32.268), math.radians(34.88)


def mercator(x, y):
    """The game's metres to web mercator, the reverse of metres() in council_addresses.py."""
    a, e2, s2, c, t = 6378137, 0.00669437999014, math.sin(LAT) ** 2, math.cos(LAT), math.tan(LAT)
    m, n = a * (1 - e2) / (1 - e2 * s2) ** 1.5, a / math.sqrt(1 - e2 * s2)
    u, v = x / (n * c), y / m
    for _ in range(5):
        u, v = x / (n * c * (1 - t * v)), (y - n * c * c * t * u * u / 2) / m
    return a * (u + LON), a * math.log(math.tan(math.pi / 4 + (LAT + v) / 2))


async def ask(points, kept):
    import govmap_browser as g
    from govmap_store import Store, hide_token
    from playwright.async_api import async_playwright
    queue = g.PoliteQueue(Store(RAW), MOST)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=g._browser_path(), proxy={"server": os.environ["HTTPS_PROXY"]} if "HTTPS_PROXY" in os.environ else None, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        context = await browser.new_context(service_workers="block")
        await context.route("**/*", queue.handle)
        await context.route("https://basemaps.govmap.gov.il/**", lambda route: route.abort())  # no pictures needed
        try:
            page = await context.new_page()
            await g._open_map(page, queue)
            for x, y in points:
                lon, lat = mercator(x, y)
                found = []
                for near in NEAR:
                    q = {"layers": [{"name": "contour", "fields": ["height55"]}], "geometry": f"POINT({lon:.1f} {lat:.1f})", "radius": near / math.cos(LAT)}
                    r = await page.evaluate("(q) => window.gm.getLayerFeaturesByLocation(q)", q)
                    found.append([near, sorted({int(e["attributes"]["height55"]) for e in r["layers"].get("contour", [])})])
                kept[f"{x},{y}"] = found
                (RAW / "answers.json").write_text(json.dumps(kept))
        except Exception as error:  # stop at the first surprise, and report it without the token
            queue.fail(hide_token(f"{type(error).__name__}: {error}"))
        finally:
            await context.unroute_all(behavior="ignoreErrors")
            await browser.close()
    if queue.is_error:
        raise SystemExit(f"FAIL: {queue.stop_reason}")


def offsets(kept):
    """For every point the least and the most our land must move so that the same lines pass near it."""
    g = Ground(read("data/in/wc/ground.json"))
    tries, out = np.arange(-16, 16.01, 0.25), []
    for key, found in kept.items():
        x, y = map(int, key.split(","))
        wrong = np.zeros(len(tries))
        for near, lines in found:
            h = [g.at(x + dx, y + dy) for dx in range(-near, near + 1, 5) for dy in range(-near, near + 1, 5) if dx * dx + dy * dy <= near * near and x + dx < LAND_END]
            low, high = min(h) + tries, max(h) + tries
            for v in range(0, 100, LINE):
                wrong += np.maximum(0, np.maximum(low - v, v - high)) if v in lines else np.maximum(0, np.minimum(v - low, high - v))
        fits = tries[wrong <= wrong.min() + 0.15]
        out.append((x, y, float(fits.min()), float(fits.max())))
    return out


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    kept = json.loads((RAW / "answers.json").read_text()) if (RAW / "answers.json").exists() else {}
    if sys.argv[1] == "ask":
        x, y, half = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 2
        todo = [(x + i * EVERY, y + j * EVERY) for i in range(-half, half + 1) for j in range(-half, half + 1)]
        todo = [p for p in todo if f"{p[0]},{p[1]}" not in kept][: MOST // 3]
        asyncio.run(ask(todo, kept))
        print(f"PASS {len(todo)} points asked, {len(kept)} kept")
        return
    facts, out = read("data/facts/land.json"), []
    for x, y, least, most in offsets(kept):
        if any(abs(x - s[0]) <= s[2] and abs(y - s[1]) <= s[3] for s in facts["spots"]):
            out.append([x, y, round((least + most) / 2 - facts["usual"], 2), round((most - least) / 2, 2)])
    rows = ",\n".join(json.dumps(p) for p in sorted(out))
    OUT.write_text(json.dumps({k: v for k, v in facts.items() if k != "points"}, ensure_ascii=False, indent=1)[:-2] + f',\n "points": [\n{rows}\n]}}\n', encoding="utf-8")
    print(f"PASS {len(out)} points in {len(facts['spots'])} spots, {min(p[2] for p in out)} to {max(p[2] for p in out)} m")


main()
