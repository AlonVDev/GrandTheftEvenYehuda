"""White City's finished garden walls, bay by bay, into data/in/wc/walls.json: python3 tools/export/walls.py <recorded bays>

The input is a list of [ax, az, bx, bz, type, front, plaster, stone, panel colour, type fields], recorded once from
the page of White City dca614b (these walls are the same in 491586d) by wrapping its `piece()` function.
"""
import json
import sys

DX, DZ = -1779.4, 5572.2  # White City world to ours
kinds, colors, bays = [], [], []


def index(items, v):
    if v not in items:
        items.append(v)
    return items.index(v)


for ax, az, bx, bz, _, front, plaster, stone, panel, t in json.load(open(sys.argv[1])):
    x0, y0, x1, y1 = ax + DX, -(az + DZ), bx + DX, -(bz + DZ)
    if not (-900 < x0 < 2100 and -1900 < y0 < 3050):
        continue
    k = {"h": t.get("h", 0)}
    if t.get("w"):
        k["wall"] = "plaster" if t["w"] == "P" else "stone"
    for name in ("rail", "slat", "mesh"):
        if t.get(name):
            k.update(panel=name, ph=t[name])
    if t.get("hedge"):
        k["hedge"] = 1.6 if t["hedge"] == 2 else 1.35
    color = index(colors, (plaster if t.get("w") == "P" else stone) or "#ffffff")
    bays.append([round(v, 2) for v in (x0, y0, x1, y1)] + [index(kinds, k), front, color, index(colors, panel or "#ffffff")])
json.dump({"kinds": kinds, "colors": colors, "bays": bays}, open("data/in/wc/walls.json", "w"), separators=(",", ":"))
print(f"PASS {len(bays)} bays, {len(kinds)} kinds, {len(colors)} colours")
