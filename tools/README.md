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
- `photo_order.py` decides the order: all of Hadassim, then map views with houses, streets and single houses, open land,
  and last what is past the border, each from the town centre out. `plan` prints how many are left of
  each. The /map page shows the same queue. Run only one download at a time.
- `picture` writes one JPEG, and a JSON file with its exact position beside it.

## govmap_heights.py: the land against measured heights

    .venv/bin/python tools/govmap_heights.py ask 1690 -914 2
    .venv/bin/python tools/govmap_heights.py fit

- `ask` looks which 5 m lines of the Survey pass near the points of a grid (25 points, about 4 minutes). GovMap does not
  give out the lines: use it to check a place that looks wrong, never to copy them for the whole town.
- To correct a place, add it under "spots" in data/facts/land.json, run `fit` and then `npm run map`. Floors, roads, trees and fences follow.

## council_addresses.py: house numbers and street names

    .venv/bin/python tools/council_addresses.py /mnt/project-files/govmap-shapes/raw/layers/town

- Turns the council's raw answers (not in git) into data/facts/addresses.json. It asks GovMap for nothing.
- data/build/addresses.py puts them in the map: names on roads and boards, and a sign on the wall for every number.

## photo_check.py: our map against the aerial photo

    .venv/bin/python data/build/run.py 1_import 2_layout
    .venv/bin/python tools/photo_check.py run
    .venv/bin/python tools/photo_check.py look move --shuffle 1 --count 25
    .venv/bin/python tools/photo_check.py apply

- `run` only reports. The proposal for the houses is data/report/photo_check.json (in git), the
  rest and the picture sheets are in out/photo_check/ (not in git: they show the photo).
- Run it again after a new batch of tiles. Decisions made by eye are in
  data/report/photo_seen.json and win over the script.
- `apply` puts the proposal into data/fixes/buildings.json: "move", "shape" (GEY's outline), "gone", and "trace" (id -> corners drawn by eye,
  written into photo_check.json by hand). A house with its own outline, or traced on the photo, gets its corners shifted.
  Two outlines must not overlap: end the smaller one at the other's wall.
  Look at every house first and list the wrong
  ones under "look" in photo_seen.json. Then run the map build and `run` again.
- Checked by eye in samples of 25: "ok" 25 right, "shape" about 23, "move" about 22. Houses
  marked "look" are not decided. Not to be trusted yet: roads (parked cars and brick
  pavements fool it) and missing trees (weeds and crops); about a quarter of the pools are wrong.

## garden_plots.py: plots no source has

    .venv/bin/python tools/garden_plots.py find         after `npm run map`; proposals and sheets in out/gardens/
    .venv/bin/python tools/garden_plots.py apply        into data/fixes/plots.json, without its "wrong" ones

Look at every sheet before `apply`. Then `npm run map`, `garden_read.py read all`, and `npm run map` again.

## garden_read.py: gardens from the aerial photo

    .venv/bin/python tools/garden_read.py read יערה     after `npm run map`; under a minute a street
    .venv/bin/python tools/garden_read.py read all      the whole town, where walls or plants are missing; 2 minutes
    .venv/bin/python tools/garden_read.py look יערה     the photo with what was read on it, in out/gardens/

- `look 24 [seed]`: that many gardens of the town, picked at random.
- Writes data/facts/gardens.json. data/build/gardens.py puts it in the map.
- Good: hedges, walls, terraces, bushes. Not good: driveways (parked cars and shadows fool it). Set those by eye under "fixed".
- A plot that is missing or doesn't follow the walls in the photo is traced in data/fixes/plots.json first.

## photo_read.py: crossings and roofs read from the aerial photo

    .venv/bin/python tools/photo_read.py run        after `npm run map`, about 5 minutes
    .venv/bin/python tools/photo_read.py look new
    .venv/bin/python tools/photo_read.py apply

- Crossings: `run` finds white stripes a metre apart on the asphalt. Look at every "new" one and list it in
  data/report/photo_seen.json as right or wrong (guard rails and cypress shadows fool it). `apply` then
  writes data/fixes/crossings.json. New finds that nobody looked at are not used.
- Roofs: "tiled" is right in about two of three. Good ones go by hand under "roof" in data/fixes/buildings.json.
  "grey" is nearly always a roof of grey tiles, so our map is right.
- `colours` (20 seconds) reads the colour of every flat roof into data/facts/roofs.json, which data/build/2_layout.py uses unless data/fixes/buildings.json names one.
  Compared by eye with 64 roofs it was nearer the photo than the old colours.
- Pools (`photo_check.py run --only pools`): finds blue basins and their outlines; about 6 of 10 are pools, the others shade sails,
  tarpaulins and parking bays, so sort them by eye before they go to data/facts/pools.json.
- Trees on bare ground (`photo_check.py look bare --part trees`): about 9 of 10 right; data/fixes/trees.json.
- Tried and dropped: floors from the length of the shadows. They follow the known heights far too loosely.

## photo_rank.py: which photos to correct the map from first

    .venv/bin/python tools/photo_rank.py next 20
    .venv/bin/python tools/photo_rank.py look 793 193 24

- Order: landmarks, main streets and places we know much about, homes, open land; inside a group by score.
  The same order, with numbers, is on the /map page.
- `look` puts our streets, islands, crossings, houses, walls and trees over the photo. Correct what is wrong in
  data/fixes/, build the map, look again, and only then add the photo to data/report/photo_done.json.
- data/fixes/streets.json: streets, islands and roundabouts drawn from the photo; its note says what each part does.
  data/fixes/trees.json: trees to remove and to add.

## map_page.py: data of the /map page

    python3 tools/map_page.py photos <folder with ortho/>   after each day's download
    python3 tools/map_page.py town                          part of `npm run map`

- `photos` writes which tiles are saved (src/map/data/photos.json, in git) and copies the
  photos, with smaller joined ones for zooming out, to public/map/photos/. Commit
  both together, one commit per batch. The game never loads that folder. Without it the
  page shows blue squares.
- `town` packs the finished map of the game (houses, streets, plots, walls, trees, objects) and the
  download queue into town.json. That file is not in git: every publish builds it again.
- `town` also writes find.json for the page's search: the house numbers, shops and place names of the finished tiles.
  The street names on the page come straight from the game's plan.json.
- `town` also runs `map_sources.py`, which fills the page's closed section "Images and data the map is made
  from": every file in data/in, data/fixes and data/facts, the photos in data/photos.json (copies in
  public/map/found/) and the table "The town map" of docs/sources.md. It fails on a data file it doesn't
  know: add the file to `FILES` there, and its name in both languages to src/ui/text.used.ts.

## The game's commands

| Command | What it does |
|---|---|
| `npm run dev` | play on this computer, reloads on every save |
| `npm run check` | types, unit tests, map data against its schema, lint, download size |
| `npm run smoke` | starts the game in all three versions (or one: `-- phone`), checks that trees stay while moving, walks, drives, both languages, and the /map page (`-- map`), and compares the car on a flat plate with real ones: speed, brakes on dry and wet roads, bends, lean (`-- handling`) |
| `npm run shot -- street` | the game beside White City's picture, in out/. Places: data/config/places.json. The White City pictures are in out/reference/, not in git |
| `npm run perf -- street` | draw calls, triangles, download and frame time beside the saved numbers; `--save` keeps the new ones |
| `npm run map` | the whole map build, from data/in/ to public/world/, in about two minutes. The result is not in git: run it once after cloning and whenever data/ changed |

## export/: files taken from the old games

Run once each; the results are in git. Only needed again to change a model.

- `old_data.mjs`: map data of both old games into data/in/.
- `wc_page.js`: runs inside White City's page and returns its finished houses and objects.
- `wc_open.mjs`: opens White City's page (v191, served on port 8191) and keeps it running on port 8192, where
  the scripts below ask it for things. `wc_street.js` with `street_items.py`: road paint, islands, bumps,
  bays, signs and guard rails to data/in/wc/street_items.json. `wc_built.js` with `built.py`: what White City builds from boxes,
  faces and floors (playgrounds, courts, the pond) to data/in/wc/parks.json, the outside of the mall with its signs to data/in/wc/mall.json, Hadassim's paths and Irus HaArgaman (`campus.py`), gravestones, bins and pylons (yard.json), patios, carports, roof rooms, solar panels and house numbers (`houses.py`, houses.json), school gates, name boards, flags and noise walls (`boards.py`, boards.json), and the park models. `plates.py`: our own traffic signs, as flat shapes.
- `walls.py`: White City's garden wall bays to data/in/wc/walls.json.
- `wc_details.js`: runs in White City's page and records plants, poles, wires, wall parts and cracks
  (data/in/wc/details.json). `plants.mjs`: the sizes of the plant models (data/facts/plants.json).
- `models.py`, `karaso.py`, `furniture.py`: raw models to GLB files. They read out/export/*.json, which is
  not in git. The Karaso recording is lost; what those two scripts made of it (out/export/full) and the shops'
  strip_raw.json are in the project's files (gtey-export).
- `karaso_size.py`: the Karaso centre from out/export/full to its real size, into public/landmarks. Needs strip_raw.json too.
- `cars.py`: the cars. Phones get theirs without the parts they never draw. `<kind>_in.glb` is what shows behind open doors, bonnet, boot and flaps; `<kind>_in_s.glb` is the same with fewer triangles, for phones.
- `lift.py`: moves trims that flicker in the paint of five cars out or in by a few millimetres, and turns deep round lamps for a car whose lamps came out flat (`BOWL`); `cars.py` calls it.
- `fair.py`: takes the bumps out of the paint of car files and of the light models in fleet*.bin; `cars.py`, `racing.py` and `fleet.py` call it. Run it once on a fresh file, not again on its own result.
- `npm run cars -- out/x.jpg desktop r_yaris,leon front,tail` (tools/cars.mjs, tools/studio/carshots.ts): cars from close by in one sheet, without the town; also base or book for all of them, hour, wet and size.
- `carbase.py`: measures the detailed cars that the 144 cars of src/game/carbook.ts are bent from, into data/config/carbase.json. Run it when one of those files changes.
- `racing.py`: the 12 racing and classic cars: paints over makers' marks, takes out drivers, cuts the doors, lends wheels and, with `cabin.py`, a cabin fitted into the body. `shapes.py` reads the shapes of a model file for both. Run it before `cars.py` and `fleet.py`.
- `shoprooms.py`: where the front of each shop is and how much room lies behind it, from the finished map and the Karaso model; writes data/facts/shoprooms.json and names shops without a place.
- `moves.py <White City>`: recorded blows, reactions, falls, crouch and everybody's own jog into public/people/moves.bin (`python3 tools/export/moves.py ../amitagiv/white-city`).
  Look at them as film strips with `npm run people`, e.g. `cross1/0.24`, `duck=1/0.5`, `go=7/0.25` after a person.
- `person.py`: the player, with `walk M07 F02 ...` the people in the streets, and with `computer ...` those who only walk on computers. `face.py` finds lids, jaw and lips for it.
  Look at them with `npm run people` (tools/people.mjs and tools/studio: the game's light and materials in a small room), always with `walk` and `run` too; cars with `car=r_corolla,leon front:0:10`.
- `textures.py`: the surface pictures.
- `node tools/icon.mjs`: draws the app's icons into public/app/. `npm run smoke -- app`: real touches on a phone, and the app started without a network.
