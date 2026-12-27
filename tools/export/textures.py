"""White City's surface pictures, resized for the game: python3 tools/export/textures.py <white-city> [picture of the road cracks, see wc_details.js]
Every picture gets a desktop version (<name>.webp) and a phone version half as wide (<name>_s.webp)."""
import os
import sys

from PIL import Image

WC, CRACKS = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
EY, EXT = f"{WC}/www/tex/ey", f"{WC}/src/ext/tex"
LIST = {  # name: (file, desktop size, quality)
    "asphalt_c": (f"{EY}/asph4_c.jpg", 1024, 80), "asphalt_n": (f"{EY}/asph4_n.jpg", 1024, 80),
    "roof_c": (f"{EY}/roof3_diff.jpg", 1024, 80), "roof_n": (f"{EY}/roof3_nor.jpg", 1024, 80), "shutter_c": (f"{EY}/shut3_diff.jpg", 512, 80),
    "plaster": (f"{EY}/wx_pl.jpg", 1024, 75), "stone": (f"{EY}/wx_st.jpg", 1024, 75), "wear": (f"{EY}/wx_we.jpg", 1024, 75), "wood_c": (f"{EY}/slat3_diff.jpg", 512, 80),
    "brick": (f"{EY}/pv_face.jpg", 512, 80), "lawn_c": (f"{EY}/hd/lawn_c.jpg", 1024, 78), "lawn_n": (f"{EY}/hd/lawn_n.jpg", 1024, 72), "dry_c": (f"{EY}/hd/dry_c.jpg", 1024, 78),
    "soil_c": (f"{EY}/hd/soil_c.jpg", 512, 80), "sand_c": (f"{EY}/hd/sand_c.jpg", 512, 80), "bark_c": (f"{EXT}/bark3_c.jpg", 512, 80), "bark_n": (f"{EXT}/bark3_n.jpg", 512, 80),
    "rooms": (f"{EY}/rooms.jpg", 1024, 78),
}
SPRIGS = ["fic", "olv", "jac", "cit", "euc", "pin"]  # same order as the tree kinds


def main():
    os.makedirs("public/tex", exist_ok=True)
    total = [0, 0]

    def save(im, name, size, q):
        w, h = size
        for k, (s, d) in enumerate((("", 1), ("_s", 2))):
            p = f"public/tex/{name}{s}.webp"
            im.resize((w // d, h // d), Image.LANCZOS).save(p, "WEBP", quality=q, method=6)
            total[k] += os.path.getsize(p)

    for name, (f, size, q) in LIST.items():
        save(Image.open(f).convert("RGB"), name, (size, size), q)
    # all tree leaves in one picture: three across, two down
    for suffix in ("", "_n"):
        atlas = Image.new("RGBA" if not suffix else "RGB", (1536, 1024), (128, 128, 255) if suffix else (0, 0, 0, 0))
        for k, s in enumerate(SPRIGS):
            im = Image.open(f"{EXT}/sp_{s}{suffix}.webp").convert(atlas.mode)
            atlas.paste(im, (k % 3 * 512, k // 3 * 512))
        save(atlas, "leaves" + suffix, (1536, 1024), 85)
    # garden plants (four cells across and down) and road cracks; the game loads these after its start
    save(Image.open(f"{EY}/flora_c.webp"), "plants", (2048, 2048), 82)
    if CRACKS:
        save(Image.open(CRACKS), "cracks", (1024, 1024), 80)
    mb = [t / 1e6 for t in total]
    ok = mb[0] < 7 and mb[1] < 2.5
    print(f"{'PASS' if ok else 'FAIL'} textures: desktop {mb[0]:.2f} MB, phone {mb[1]:.2f} MB")
    sys.exit(0 if ok else 1)


main()
