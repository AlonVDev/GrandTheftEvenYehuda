# Decisions in force

One line each. Replace a line when it changes; git keeps the history.

- The game is as accurate as possible to the real Even Yehuda (Alon, 2026-12-30).
- Base map, models and look come from White City, corrected with GEY's map. Move as
  few old files as possible and rewrite the rest (Alon, 2026-12-25).
- Map build and image tools: Python, with Rust only where a step is measured and
  still slow after a fix (Alon, 2026-12-25).
- One session by default, helpers only when asked (Alon, 2026-12-25).
- Finished work always goes straight to main, without a pull request, except for Amit's agents (Alon, 2026-12-25 and 2027-01-01).
- Amit's sessions open a pull request for each finished piece and merge it themselves once `npm run check` and
  `npm run smoke` pass (Amit, 2026-12-28).
- Every plan is approved before building starts (Alon, 2026-12-25).
- Automate mechanical work with scripts, to use fewer tokens (Alon, 2026-12-25).
- Sources for the town: GovMap, photos and videos by Amit or Alon, and since 2026-12-28 photos of places that Claude
  finds online, places with the aerial and records in data/photos.json. Nothing else without a yes (Alon, 2026-12-25 and 2026-12-28).
- Google Street View may be used for building models, not only for looking around. Alon chose this after being told
  that Google's guidelines forbid it; its pictures stay out of git. It follows the /map page's priority
  list, and that page shows it live for a clicked tile, through Google's own embed or link (Alon, 2026-12-28).
- Models stay loyal to the aerial photo. Alon's and Amit's photos and videos, and Street View, may be used to build whole realistic
  models of houses and landmarks inside its outline; photos found online only for what it can't show (Alon, 2026-12-28).
- The /map page lists every image and data source used for the map, in a section hidden at first (Alon, 2026-12-28).
- A square picked on the /map page shows Google's own live Street View of it (Alon, 2026-12-28): inside the page once the
  site has a Google key, a link until then. The page keeps no picture from it.
- Street names and the search on the /map page read the game's own files, so a change in the game shows there too (Alon, 2026-12-29).
- Cars may come from CARLA (CC BY 4.0), with credit in the game (Alon, 2026-12-26).
- Shops keep their real names. The map view shows only the major ones (Alon,
  2026-12-26). No logos: our reading, since Alon mentioned names only.
- OpenStreetMap data already in the old maps stays, with credit, until GovMap data
  replaces it. Nothing new is fetched from it (Alon, 2026-12-25).
- Phases 0 and 1 of the combined plan are approved: setup, then one street by the
  Karaso centre (Alon, 2026-12-26).
- Game stack: TypeScript, Three.js with WebGLRenderer, Rapier, Vite (Alon, 2026-12-26,
  with the plan).
- White City is copied only at v191, commit 491586d, its last update, and GEY only at acd86b3
  (Alon, 2026-12-27). Two houses are newer: Irus HaArgaman 8 (building 2799, White City v194, measured anew since) and HaHadarim 149 (1220 and its wing 211220, v165) have
  their doors, windows and rooms from there, within the aerial's outline. v193 had taken the corner house, 2796, for number 4 (Amit, 2026-12-31).
- White City's tone curve is used on every device, with less brightening of shade and less added
  colour. The light, sky and clouds are our own since 2026-12-28: morning sun, darker shade, muted greens (session, 2026-12-28).
- Seasons and weather hang on two shared shader values, uYear and uWet (src/render/lit.ts), set by src/game/outdoors.ts; no texture or model is downloaded for them. A wet surface writes how much it mirrors
  as a negative fourth value of the picture, and the finishing pass follows the mirrored ray through the picture; simple phones only mirror the drawn sky (Amit, 2027-01-01).
- Live weather comes from Open-Meteo, asked at most every 15 minutes for the middle of the town, with nothing about the player; it can be switched off on the big map ("Weather"), and without an answer the climate goes on. Never in test mode (Amit, 2027-01-01).
- The sky's colour is worked out from light scattered in the air of a round earth (src/render/atmosphere.ts); its brightness follows the table of the day. Clouds have a
  real body (src/render/clouds.ts), painted a few rows a frame into a map of the sky. For the clouds and the horizon the earth is ten times smaller than it is, on purpose:
  the real bend can't be seen from the ground (Amit asked for a round, real sky with real clouds, 2026-12-31).
- The day goes round in about 20 minutes and starts at half past nine (src/render/daylight.ts holds its colours). Night is yellow, and its light comes
  only from things that shine in reality: moon, street lamps, windows, shops and headlamps (Amit, 2026-12-28). Maps are always drawn by day.
- Sky, leaves, asphalt and paving have the colours measured in a drive filmed in 2021, from 15 of its places with the game's camera at the same spot (Alon, 2027-01-02): differences were matched, not
  every shade, since the camera changes colours a little. Lamps and brick roadways follow it on the streets it shows (data/facts/street_look.json). The mix of field stone, reed mats, pickets, grey
  slats and climbers on garden walls is a guess by place in that mix (`as_filmed` in data/build/walls.py); lines and plots stay the aerial's. Golden shower trees are a guess too (treekinds.py).
- The edge of a shadow widens with the distance to what throws it, more than under a clear sky, and sunlit ground throws light back at walls; the sky is a fifth
  darker and the sun stronger, so that shade stands out (Amit asked for softer light and more shadows, 2026-12-31). Simple phones keep one kind of edge.
- Joints, plaster and boards have a real depth close by (src/render/depth.ts), not on simple phones. The grain of the plaster is a guess (session, 2026-12-31).
- All lamps are drawn from above into one small picture that every material reads (src/render/lamps.ts), so any number costs the same, in
  the colour of each (session, 2026-12-28). What moves is in src/render/glow.ts: lamps start one after the other in the dusk and one in 70 is old and flickers (our invention), lit
  windows shine on the garden and shop windows on the pavement, brake lights, reversing lamps and indicators on the road, and fire and sparks round them (Amit, 2027-01-02).
- Two lamps also throw shadows: the nearest street lamp, and the headlights close by or else the second lamp (src/render/lampshade.ts). At night they take turns with the
  moon's shadows, so a night frame draws one map like a day frame. Further lamps throw none. Indoors the shader looks through the furniture as 10 cm cubes (src/world/home/blocks.ts) (Amit, 2026-12-31).
- Cars never stop working: damage shows and smokes, but every car keeps driving, and none tips over (Amit, 2026-12-28).
- Every door, bonnet, boot, fuel flap and glovebox opens with E (X on a gamepad). N is first person, at the wheel and on
  foot, with your own body in view (Amit, 2026-12-28).
- First person is an eye, not a camera (src/game/head.ts, src/render/retina.ts): no dark corners, no sharpening, but focus, pupil, night sight and a moving head. The
  head moves less than a real one and the pupil's blur is half as strong again, both by eye; a device set to less movement gets a calm head (Amit, 2026-12-31).
- Shade is as bright and as grey as in White City, compared at the same spot on HaDekel (Amit asked, 2026-12-28).
  Every car near you has a soft dark patch under it, one draw call for all.
- The map's edge follows GEY's play area. The mini-map and big map follow White City's
  style, other menus a GTA style, both in phase 2 (Alon, 2026-12-26).
- The maps show nothing outside the border, no streets, names or trees; in 3D the edge fades into faint mist. While
  playing the land still goes on (Alon, 2026-12-28).
- Both maps can be 3D or flat, with a switch for each on the big map; 3D is the start value. A debug switch
  there, off at first, allows flying and teleporting; the border holds in debug mode too (Alon, 2026-12-28).
- Hadassim comes first, for downloading aerial photos and for checking the map with them (Alon, 2026-12-30).
- The game's big map (debug mode) and the /map page open each other at one satellite tile (Alon, 2026-12-30). Arriving
  from the /map page turns debug mode on; an open game or map tab is used again (session, 2026-12-30).
- Places filmed on foot are described in one facts file each (data/facts/, listed in PLACES of data/build/hadassim.py). One can cut a corner out of
  a White City building and give it a new one: the mall's entrance is level with its plaza and about a metre over the street, as in Amit's video (session, 2026-12-31).
- A shop board with `lit` in the map is a lamp: it glows and lights the pavement before it, white or yellow after its own colour. Boards whose letters can't be read in a video stay blank,
  and telephone numbers, people's names and makers' logos on real signs are left out (session, 2027-01-01).
- Every house can be entered (Amit, with Alon's agreement as Amit reports it, 2026-12-31; was: not in the first version). The outside stays as it is. Rooms and
  furniture are invented for each house from its outline, storeys, windows and front door, and nothing is downloaded for them. Irus HaArgaman 8
  and HaHadarim 149 have their real rooms, from White City, which has them from Amit's videos: no names, faces, pictures or personal things (Amit, 2026-12-31).
- Shops can be walked into (Amit, 2026-12-31). Their rooms are a usual shop of their kind, as deep as the building allows, never a copy claimed to be the real one. The wall is opened by cutting the town's triangles
  (src/world/cut.ts) while one is near, so the map build stays as it is. Goods have no brands, prices are estimates, staff are the same made-up people as in the streets (session, 2027-01-01).
- The inside of the mall is a copy of Amit's video, colours and light measured from it; names seen there are on the signs in our own lettering, the film posters are invented, and an office whose sign can't be read is called משרד.
  It is one building with its own daylight through the glass roof, one piece for the hall and one for each shop; deep inside, the town is not drawn (Amit, 2027-01-02).
- Money is only for shops: ₪500 at the start, kept in the browser, and the bank hands out more, so that nobody is ever stuck (session, 2027-01-01).
- One walking person has a whole face and whole glasses on every device; the rest of the head is simplified (tools/export/person.py; session, 2027-01-01).
- One wall of about 7 in 10 living rooms and main bedrooms is clad in stone or battens, invented like the furniture; not in the two houses whose rooms are known (session, 2026-12-31).
- Furniture is drawn for the storey the eye is on, with the halls and stairs, and from inside a house trees outside use their simpler models.
  Views indoors stay under the triangle budget; on phones the two largest buildings go a little over it (0.51 and 0.46 of 0.45 million) (session, 2026-12-31).
- Origin: 32.2680 N, 34.8800 E. x is east, y is north, z is up, in metres (session, 2026-12-26).
- Three versions: desktop, strong phone (the desktop files and look, 25 MB at most) and simple
  phone (its own small files, `_s`). src/render/quality.ts picks one and steps down when the
  frame rate stays low (session, 2026-12-26).
- Looks come first: a saving that a player can see is not a saving (Alon, 2026-12-26).
- GitHub Pages publishes every push to main after `npm run check` (session, 2026-12-26).
- GovMap's aerial tiles are in git for the /map page only, not for the game. Alon makes the
  repository private after the running work is finished (Alon, 2026-12-27).
- The whole town is built from both maps: White City's streets, houses, trees and street
  objects, moved and trimmed with GEY's houses and plots (Alon, 2026-12-27).
- Beyond the border there are only land and roads, no houses, and the player stops at the
  border, as in GEY (Alon, 2026-12-27).
- The built map (public/world, 55 MB) is not in git: `npm run map` makes it from data/in, here
  and in the publish action (session, 2026-12-27).
- The simple phone may draw 450,000 triangles and 200 calls: the old limits were set for one
  street, and the town in the distance needs the rest (session, 2026-12-27).
- Where GEY's corrections made houses overlap, they step apart (session, 2026-12-27).
- House numbers and street names are the council's, from GovMap (data/facts/addresses.json, made by tools/council_addresses.py). A house with several numbers has a sign for each,
  at its own part of the house (data/build/addresses.py); a house the council has no number for has no sign. A street takes the council's name where the middle of the council's
  street lies on ours or the houses along it have that address; streets outside the council's list keep theirs (Alon, 2027-01-01).
- Irus HaArgaman 8 is the west half of house 2799, and 6 the east half; the rooms and the front door belong to 8 (doorNumber in data/fixes/buildings.json) (Alon, 2027-01-01).
  The outline is traced on the aerial, 13.0 x 14.8 m; number 8 inside is at true size with its real furniture and colours from a video, without people, names, screens or papers. Number 6 mirrors its windows: a guess (Amit, 2027-01-02).
- A front door is on the wall towards the street its plot opens to (on a corner, the street of its address), clear of corners, windows, garden walls, trees and neighbours, with its gate in front
  (data/build/frontdoor.py). It is a rule, and a guess: only doors known from a photo or a video are real, and those stay (Alon asked for better doors, 2026-12-31).
- Small models of which few of a kind are in view (window frames, signs, garden plants) are drawn together in one
  call per material, src/render/batch.ts (session, 2026-12-28).
- Playgrounds, courts and other places White City models piece by piece are one list of floors, boxes and loose
  shapes per tile (data/build/built.py); their equipment loads after Play (session, 2026-12-28).
- A roof has the colour the aerial shows: flat ones from data/facts/roofs.json, tiled ones from White City's measured colours. The tile picture gives only the pattern; before, it
  turned every roof red, also beige and slate ones (session, 2027-01-01). Slopes of roofs traced by hand are estimates.
- Patios, carports, pergolas, roof rooms and solar panels move with their house (data/build/houseparts.py);
  what has no room there is left out. School gates step back until they are off the road (session, 2026-12-28).
- A school or library named after a person carries its name without the person (session, 2026-12-28).
- Building models change only when they are wrong against the real building. A request such as "make it a lot
  bigger" gets a no, because it would break the model (Alon, 2026-12-28).
- Cars drive like real ones (Amit, 2027-01-01, in place of White City's rules of 2026-12-28): real weight, horsepower, air and tyres (src/game/carspecs.ts, estimates from memory), one grip shared by
  braking and bends (src/game/drive.ts), 9.81 m/s² of fall. Wet roads hold 68 %, an estimate. The wheel answers within 0.2 s and slides are caught as with stability control (HANDS in drive.ts; Amit, 2027-01-01). `npm run smoke -- handling` checks it against what real cars of this size do.
- Hands hold the steering wheel's real rim, measured from each car's file (src/game/wheelman.ts, src/render/grip.ts); the wheel shown turns 4 times as far as the road wheels, no faster than hands can.
  Where the gear lever stands is a guess, and the Cybertruck's wheel is our own shape: its file has none (Amit, 2026-12-31).
- Getting in, stealing and damage follow White City (src/game/boarding.ts, moves.ts, car.ts): from the left the driver is dragged out, from the right kicked out,
  nobody bleeds and everybody gets up again.
- Everything a car hits breaks with enough force, and nothing can be driven or walked through (Amit, 2026-12-31): garden walls, fences and hedges open, lamps,
  signs and traffic lights tear off above the foot and fall as heavy bodies, and a lamp's head breaks where it lands (topple.ts, after White City's crashw.js), power poles go over with their wires,
  trees and palms fall, bushes spring partly back, benches come apart, hydrants spray, and whatever else stands about flies apart (crash.ts, walls.ts, street.ts, burst.ts, felling.ts, smash.ts).
  A house gets a crater where it was hit: plaster and panes break, its size, shape and place stay and nobody gets in. Only while playing, never in the map.
  Gravestones, walls that hold earth, pylons, the water tower and the Karaso centre are solid but never break (session, 2026-12-31).
- What breaks on a car depends on where and how hard it is hit (src/game/wreck.ts; Amit, 2026-12-31). One wheel always stays on every axle and a burning car
  still drives: cars never stop working. The fire hurts nobody. The speeds at which things break are our guess.
- The cars' surfaces are made in src/render/carlook.ts from what each file calls its parts. When a car is loaded its arches are cleared for wheels turned 0.5 rad and
  raised 5 cm, and flat racing bodies are rounded (src/render/carfit.ts); the trucks' files have rims only, so their tyres are our own shape (Amit, 2026-12-31).
- Fights (Amit, 2027-01-02): fists, kicks, ducking and sprinting from recorded movement (tools/export/moves.py), cartoon style, no blood, nobody stays down. Only the made-up people in the streets can be hit,
  never staff of a shop. About one in three hits back, the others run or cower. Sprint speeds, breath and strength are guesses, marked in docs/people.md (session).
- After a blow one stands straight and faces forward: fists stay up only against somebody who is still there, and then with the chest at most 11° to the side, not in the side-on stance of the recording (Amit, 2027-01-02).
- Fists and feet leave only small marks on what a person can't break: a scuff and hairline cracks on a wall, a faint dent in a car, a slight bend in a fence; after three blows a spot gets no worse. What a person can break does: window panes and things up to 25 kg (`BY_HAND` in src/game/life.ts) such as pots, chairs and bins (Amit, 2027-01-02).
- People in the streets are White City's made-up ones (MakeHuman), light models only. M08 has a real person's face and the police wait: person.py refuses both.
- On a desktop cars mirror the real street round them (src/render/mirror.ts, as White City does); phones mirror a drawn street, because of the triangles.
  Paint is White City's: metallic, with the light colours as plain lacquer (Amit, 2026-12-28).
- Traffic keeps to the streets of the road graph, never service roads. It is made near the player and goes again out of sight (session, 2026-12-28).
- 144 more cars stand for real ones of Israel's streets (src/game/carbook.ts). None has files of its own: when it is needed one of our detailed cars is bent to its length, width,
  height, wheelbase and tyres (src/render/remake.ts) and gets other rims (src/render/rims.ts). It keeps the real lamps, grille and bumpers of that car: fronts that we drew ourselves looked like paper
  (Amit, 2027-01-01). Sizes are from memory, how often they stand somewhere is a guess. 30 detailed kinds stay in memory, 10 on phones (Amit, 2026-12-31).
- Models travel packed: `vite build` writes a `.z` beside every .glb and fleet file (byte planes, differences, deflate), which src/world/packed.ts undoes bit by bit, about half the download with
  nothing lost; a browser that can't gets the plain file (session, 2027-01-01). The lamps of a car are told apart by CHANNEL (src/render/carlook.ts), numbered as in White City's files. Nobody
  presses a key for the indicators: whoever turns the wheel well at a junction's speed shows them (src/game/signal.ts).
- Every car gets pressed number plates without a number, rubber round its panes and real door mirrors when it is loaded (src/render/cardepth.ts), so no car file grows. The mirrors of the car
  you sit in or stand beside show the street behind, drawn small every second frame (src/render/rearview.ts). Metal, plastic and paint have a fine relief in the shader (Amit, 2027-01-01).
- Doors, bonnet, boot and fuel flap of every car have a real-looking gap round them, and side windows a slot they roll into on computers (src/render/seams.ts, SPLIT in carlook.ts, cardepth.ts; Amit, 2027-01-01).
- The small cars built on `micra` have deep round lamps that we turned ourselves and a black space behind the grille, for the file had them flat and in body colour (`bowl` in tools/export/lift.py, `backing` in cardepth.ts; Amit, 2027-01-01).
- The paint of every car reflects evenly: the directions of its points are smoothed over each panel and real creases stay, baked into the files (tools/export/fair.py; Amit, 2027-01-01).
- The player's car steers the same at any speed, in rain and while braking: full lock turns it about 60° a second within 100 ms, more than real tyres could, and it goes where it points (SURE and HANDS in
  src/game/drive.ts, measured by `npm run smoke -- handling`; Amit, 2027-01-02). Other drivers' cars keep the limits of real tyres.
  The gaps are found from the parts when a car is loaded, so no car file grows; patches under 0.03 m² get none.
- The Porsche 911 is made from the file `boxer`, whose body is nearest to it (src/game/carbook.ts; session, 2027-01-01).
- Small painted things of the streets (packs, fruit, handles: no side over 1 m) are a mesh of their own, drawn as near as other street furniture; lit pavement throws lamp light back at what is turned away (src/world/build/built.ts, src/render/lit.ts; session, 2027-01-01).
- Every car gets black wells over its wheels (src/render/carfit.ts) and Israel's long plates, 52 x 11 cm, where its bumper has room for them (src/render/cardepth.ts; Amit, 2027-01-01).
- Car models are fetched nearest first, two files at once, and up to 40 m ahead at walking pace (src/game/carqueue.ts; session, 2027-01-01).
- White City's 32 road cars are in the game: one of each in the car parks by the Karaso centre, the rest in White City's bays at the kerb.
  Only the nearest are real cars; the others are light models drawn in one go: the finest within 120 m (100 m on strong phones, 60 m on others),
  a middle one, and the lightest far away. Where many cars stand together, only the nearest get the finest (Amit, 2026-12-28).
  Its 12 racing and classic cars (VDrift, Speed Dreams) stand at the bays nearest the start. Marks, sponsors and drivers are taken out,
  the doors are cut free, they borrow a road car's cabin fitted into their body (the F40 has its own), and the two with the wheel on the right are mirrored (Amit, 2026-12-28).
- People come from White City's full models on computers (within 11 m; a middle shape to 24 m, a far one beyond) and its light ones on phones, whose files, points and triangles stay as they were.
  Roughness travels in the blue of the relief picture, and lids, jaw, hair direction and loose cloth in four bytes per point (`_LIVE`), so nothing got heavier (Amit, 2027-01-01).
- Lips, jaw, nose and cheekbones of the younger people are made a little finer (tools/export/face.py), everybody stays an adult and made up. M08 (a real man's face) and the police stay out.
- Computers are measured like phones and get lighter graphics when slow; the player's own choice on the map wins (Amit, 2027-01-01).
- What clothes cover is cut out of a person's model, and hems move with the legs under them; people are judged walking and running, not
  standing (Amit, 2027-01-01).
- On phones the stick is on the left in both languages, as in other games, and the menu can move it; driving has pedals of its own (Amit asked for nicer play on phones, 2027-01-01).
- The app is a web app that is installed from the page, free; the app stores cost money and are not used (Amit asked for an app, 2027-01-01).
- The device keeps a file only when its mark matches files.json of the published game, so old and new never mix; the /map page is never kept (session, 2027-01-01).
- The land is White City's, with three spots put right after the Survey of Israel's measured heights (data/facts/land.json; Amit, 2027-01-02): two swellings of 3 to 4 m in town, and beyond the border in the east (1760, -914) a hill of up to 11 m that is not there.
  Everywhere else it was 2.4 m too high, which can't be seen and stays, and 1 to 3 m off without a pattern, which a line every 5 m can't correct.
- Trees are grown in code, not loaded as models: twelve kinds, no download. Where a tree stands and how big it is stays as in the map; its kind is a guess by size, shape and
  neighbours, unless a photo shows it (data/build/treekinds.py, data/fixes/trees.json; Amit asked for kinds and roots, 2027-01-02).
- Soft ground (lawn, wild grass, sand, earth) is known half a metre fine from the ground mesh and the cover map (src/world/soft.ts). Prints are one small picture round the player
  (src/render/tracks.ts) that ground, grass and stones read; flying grains are a fixed number, oldest first. Nobody else's far-away prints are kept (Amit, 2027-01-02).
- Swimming pools come from the aerial only, each sorted by eye. The water's colour is the photo's; rim, depth and height over the lawn are a guess. A pool that our house or street covers by more than 40 % is left out until that is settled.
- Gardens in the whole town are read from the aerial (tools/garden_read.py) where White City built no walls or hardly any plants; its own stay elsewhere. A plot no source has is found from the walls in the photo and looked at by eye (tools/garden_plots.py). Wall heights and materials and the kinds of bushes are a guess (Amit, 2027-01-02).
