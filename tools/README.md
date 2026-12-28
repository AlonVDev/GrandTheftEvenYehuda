# Tools

Set up once: `python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt`,
then `.venv/bin/playwright install chromium` (not needed in Claude's cloud machine).
Tests: `.venv/bin/pytest tools`.

## govmap_aerial.py: GovMap's aerial photo

    .venv/bin/python tools/govmap_aerial.py plan council_street
    .venv/bin/python tools/govmap_aerial.py fetch council_street
    .venv/bin/python tools/govmap_aerial.py picture council_street

- An area is a name from `govmap_areas.json`, or `south,west,north,east` in degrees.
- One request at a time, 2 seconds apart, 1,500 a day at most. The first error or slow
  answer stops it. Run the same command again to go on: nothing is fetched twice.
- It opens the old game's developer page, because the token was issued for that site
  and is built into that page. The page has to stay online. No token is needed here.
- Tiles go to `data/raw/govmap/`, which is not in git. A cloud machine's disk is deleted,
  so there give the project's shared folder: `--store /mnt/project-files/govmap-backup`.
- It starts at the town centre and works outwards. Run only one download at a time.
- `picture` writes one JPEG, and a JSON file with its exact position beside it.

## map_page.py: data of the /map page

    python3 tools/map_page.py photos <folder with ortho/>   after each day's download
    python3 tools/map_page.py town                          after a change in data/in/

- `photos` writes which tiles are saved (src/map/data/photos.json, in git) and copies the
  photos, with smaller joined ones for zooming out, to public/map/photos/. Commit
  both together, one commit per batch. The game never loads that folder. Without it the
  page shows blue squares.
- `town` packs the border, buildings, streets, plots, walls and trees into town.json.

## The game's commands

| Command | What it does |
|---|---|
| `npm run dev` | play on this computer, reloads on every save |
| `npm run check` | types, unit tests, map data against its schema, lint, download size |
| `npm run smoke` | starts the game in all three versions (or one: `-- phone`), checks that trees stay while moving, walks, drives, both languages, and the /map page (`-- map`) |
| `npm run shot -- street` | the game beside White City's picture, in out/. Places: data/config/places.json. The White City pictures are in out/reference/, not in git |
| `npm run perf -- street` | draw calls, triangles, download and frame time beside the saved numbers; `--save` keeps the new ones |
| `npm run map` | the whole map build, from data/in/ to public/world/, in about two minutes. The result is not in git: run it once after cloning and whenever data/ changed |

## clouds.py: the clouds of the sky

    .venv/bin/python tools/clouds.py

Run it again after moving the sun in src/render/light.ts: the clouds are lit from there. It writes
public/tex/clouds.webp and clouds_s.webp in half a minute.

## export/: files taken from the old games

Run once each; the results are in git. Only needed again to change a model.

- `old_data.mjs`: map data of both old games into data/in/.
- `wc_page.js`: runs inside White City's page and returns its finished houses and objects.
- `wc_open.mjs`: opens White City's page (v191, served on port 8191) and keeps it running on port 8192, where
  the scripts below ask it for things. `wc_street.js` with `street_items.py`: road paint, islands, bumps,
  bays, signs and guard rails to data/in/wc/street_items.json. `wc_built.js` with `built.py`: what White City builds from boxes,
  faces and floors (playgrounds, courts, the pond) to data/in/wc/parks.json, and the park models. `plates.py`: our own traffic signs, as flat shapes.
- `walls.py`: White City's garden wall bays to data/in/wc/walls.json.
- `wc_details.js`: runs in White City's page and records plants, poles, wires, wall parts and cracks
  (data/in/wc/details.json). `plants.mjs`: the sizes of the plant models (data/facts/plants.json).
- `models.py`, `karaso.py`, `furniture.py`: raw models to GLB files. They read out/export/*.json, which is
  not in git; a copy is in the project's files (gtey-export/white_city_raw.tgz).
- `cars.py`: the cars. Phones get theirs without the parts they never draw.
- `person.py`, `textures.py`: the person and the surface pictures.
