# Status

Updated 2027-01-01.

- Play: https://alonvdev.github.io/GrandTheftEvenYehuda/ (`?fps` shows the frame rate,
  `?quality=desktop`, `strong` or `phone` forces a version, `?lang=en` starts in English).
- Works now: the whole town inside GEY's border, from both maps: houses, garden walls,
  fences, streets with their markings, roundabouts, planted medians, speed bumps, guard rails and
  street-name signs, playgrounds, sports courts, the pond, the skate park, footpaths and dirt tracks, trees, shop signs, the Karaso centre with furniture. You walk and drive
  through all of it; squares of the map load on the way and the rest stands in the distance.
  Every door, bonnet, boot, fuel flap and glovebox opens (E), you get in and out, and look out of your own eyes if you like, at the wheel and on foot (N). Other people drive and walk about; every driver holds the rim with both hands, takes new holds in a bend, works the pedals and looks where they go;
  a car with a driver can be stolen. Cars have lacquer, lamps that shine (day, tail, brake, reverse, and indicators that blink in a turn), alloys and treads, pressed plates, gaps round doors, bonnet and boot, rubber round the panes and door mirrors that show the street behind, and no wheel cuts its arch. They dent where they are hit, lose doors, bonnet, mirrors, bumpers and wheels, their panes craze and burst, each lamp goes out by itself, tyres go flat and a finished car burns, but they always drive and never tip over; everything a car hits hard enough breaks: walls and fences open, lamps and signs tear off and topple, trees fall, objects fly apart, houses get a crater. Everything is solid. All have a cabin you can look round in, most with live instruments and a moving street map, and light models that get finer as you come near. One player, 188 kinds of cars, 12 of them racing and classic and 144 modelled on real cars of Israel's streets (real sizes, their own lamps, grille and rims; recognisable types, not exact copies), each at least once at the kerbs or in the car parks by the Karaso centre, all of which drive as in White City, on keyboard, touch and gamepad. A mini-map in the corner and a big
  map (M, a tap on the mini-map, or Back on a gamepad) in White City's style, both in 3D or
  flat (switches on the big map). Close up the 3D map shows the game's own world. A debug
  switch there allows flying (V) and teleporting from the map; the border still holds.
- Every house with a front door (2,969) can be entered: a sign on the screen shows when the door can be reached, E (X, or the button on a phone) opens and shuts it, and it gives way to whoever walks into it; inside are rooms, stairs, a kitchen, bathrooms and
  furniture (src/world/home/), lit by the windows, the sun and at night by lamps. Cushions, bedding, books, taps and handles are modelled, and cloth,
  wood, leather, wicker and steel have their own surface. One sees with one's own eyes inside. The rooms are invented, but for
  Irus HaArgaman 8 and HaHadarim 149, which have their real ones (src/world/home/real/): number 8 at true size after a video, with its own furniture, rugs, prints, curtains and window frames; its front door stands on the facade, 2.1 m before the real one, and one room upstairs was not seen. Not yet: blocks of flats, people at home, things that open or move inside.
- 37 shops, cafés and restaurants can be walked into through their glass door, without loading: each sells what its kind sells, somebody stands at the till and greets, and
  E buys from a list, for shekels (500 to begin with; the bank gives more). Only the shop nearby exists (src/game/shops.ts); the way into its building is cut open just for that time. Names, kinds and places are the map's;
  rooms, goods, prices and staff are invented (data/facts/shoprooms.json). Nothing is sold in the Chabad house: a room with books, an ark and a Shabbat table. A door that stands over the pavement gets steps. Not yet: שוק הרצל, whose place in the Karaso model has no front, and shops without a sign on the map.
- One can walk into the HaHadarim mall from the street: its glass doors open by themselves (src/game/mall.ts, src/world/mall/). The hall under the glass pyramid, mosaic floor, columns with seats,
  galleries, corridor, steel stairs and light are built after Amit's video of the inside; ten shops and the cinema's foyer can be entered, have staff and sell. Guesses: which name stands at the pharmacy's,
  barber's, photo shop's and bookshop's fronts, the rooms behind white film (dentist, estate office), all rooms' depth. The halls of the cinema, the upper galleries and the fire stairs stay shut.
- The Hadassim school is built after Amit's two walk videos and a photo (data/facts/hadassim.json): paths, yards, steps, benches, planters, rails, trees,
  the lawn, and the houses along the way with their real windows, doors and colours. The mall's entrance is built after Amit's third video (data/facts/mall.json):
  the plaza level with the terrace, pillars, canopy, pyramid and curved front. HaMeyasdim Street from the library to Super Yuda is built after Amit's night walk (data/facts/meyasdim.json): the kerbs,
  parking bays, shops with their lit signs, kiosk, terraces and the goods on the pavement. Places come from the aerial; heights and small things are estimates.
- Data map: https://alonvdev.github.io/GrandTheftEvenYehuda/map/ (border, GovMap photos saved
  so far, the ones still to come by priority, and the game's own map, built again with every publish).
  A closed section lists every image and data file the map is made from, and draws them on the map.
  A tapped square offers Google's Street View of the place, and teleporting there in the game. In debug mode a tap on
  the game's big map picks the satellite tile there, which opens in the data map.
  Street names come from the game's own map file, and a search finds streets, houses by number, shops and places. New photos
  are added after each night's download, Hadassim first, then houses. Alon will make the
  repository private once the running work is finished.
- The day goes round: morning, noon, sunset, night, in about 20 minutes; T (D-pad left, or "Time of day" on the big map) goes on to the next part.
  The sky has the colours that sunlight gets in real air. Clouds are bodies in the air, not a picture: they are lit from the sun, change shape as
  you pass under them, sink behind the horizon of a round earth, shade the ground and let the sun through; low sun sends rays (desktop and strong). At night only the moon, street lamps, windows,
  shops, fire and the lamps of cars give light, each in its own colour: brake lights turn the road red, indicators blink on the kerb, windows light gardens. Trees move in the wind, leaves fall, birds fly. In first person you see your own body, and see as a person does: the head goes with
  steps, falls, bends and brakes, the view stays in your eyes while you get in and out of cars, and on desktop and strong phones the eye focuses on what it
  looks at, gets used to light and dark, loses colours at night and keeps a spot after looking into the sun. At night the street lamp overhead and the nearest headlights throw
  shadows, and indoors furniture and you shade the lamps, windows and sun (neither on simple phones). Shadows are sharp where
  things touch and soft further away (not on simple phones); sunlit ground lights up walls and rooms. Close by, stones, plaster and battens have a real depth.
- Colours, garden walls and lamps follow a drive through the town filmed in 2021: field stone, reed mats, white pickets, grey slats and bougainvillea (which wall has what is a guess), slim green and turquoise
  lamps on the filmed streets, and brick roadways on Beer Ganim, HaAd'ad, HaNurit, Savyon and Ya'ara (data/facts/street_look.json).
- The year goes by the real date, or as picked on the big map: wild grass is green after the rains and straw in summer, meadows bloom in spring, plum, jacaranda and the few
  trees seen bare in the photos change their crowns, people wear jackets in the cold (src/game/climate.ts; the month averages are estimates, to be checked with the Meteorological Service).
  The weather is the real one of this moment (Open-Meteo), or the climate's, or picked: clouds, rain, thunderstorms, dust days, haze. Rain wets and darkens streets, fills puddles that mirror the street
  (desktop and strong), makes roads slippery, and brings out wipers and umbrellas; then it all dries. Rain and thunder can be heard.
- People look and behave like people (docs/people.md): skin that light goes into, with pores, oil, freckles and moles; wet eyes with a drawn iris; hair that shines in two bands; cloth with threads,
  folds and seams. They breathe, blink, look at you, shift their weight, sweat in the heat, get wet in the rain, smile and talk in shops and look frightened or hurt. Computers have 18 different
  ones in three levels of detail, strong phones 8 and light phones 4 in two; the same person a second time wears other colours. Not on light phones: pores, threads, the second shine.
- People hit, kick, dodge, flinch, fall and get up with recorded movement, men and women each in their own way (src/game/brawl.ts, acting.ts): left click or J hits, right click or K kicks, C ducks;
  RB, LB and B on a gamepad; buttons on a phone. 35 blows, each with either hand or foot; joints swing after the body (src/game/loose.ts). By hand walls only get scuffs and hairline cracks, cars faint dents; panes and light things break (Life.struck); inside houses and shops walls don't show it yet. Shift sprints: full speed takes a few seconds and lasts about 14. Not yet: weapons, police.
- Trees are grown in code (src/render/treegrow.ts): thirteen kinds, each with its own trunk, bark, boughs, leaves, fruit and roots that run into the ground. Lawns and wild grass are
  blades on every device; bare earth and sand have clods, grains and loose stones. Feet and tyres leave prints, press grass flat until it stands up again, and throw grains that fly,
  bounce and lie; dry earth gives dust. Cars have less grip and roll out sooner on soft ground (src/world/soft.ts, src/game/trails.ts; grip is an estimate).
- Cars drive, brake and slide with real weights, power and grip (src/game/carspecs.ts, from memory).
- Light, sky and clouds are our own; cars mirror the real street on a desktop; window panes, and cars on phones, mirror a drawn street, not the real
  surroundings.
- The other surfaces, player, car, garden plants, power poles, wall parts and road cracks are White City v191's.
- Next: the gaps below, then the other menus.
- To look at by eye: 53 houses whose GovMap correction is over 4 m or lands on a road
  (data/report/moves.json).
- The map is fixed from GovMap's aerial photos, in the order on the /map page (tools/photo_rank.py). All 7,444
  saved photos are done: 1,290 house outlines redrawn, 396 false houses removed (pools, lawns, shade sails, parked
  things) and 781 houses and sheds added that were missing (data/fixes/buildings.json, "add": their floors are estimates); streets,
  junctions, roundabouts, car parks and medians (data/fixes/streets.json); crossings (data/fixes/crossings.json). The
  Karaso centre is at its real size (tools/export/karaso_size.py). A second look measured 3,105
  houses and went through every redrawn or added one again. New photos arrive daily until early January.
  All 980 houses tools/photo_check.py doubted were looked at by eye (2027-01-02): 323 moved, 159 redrawn, 1 removed, about
  500 right as they were. Still off: 1104 (modelled by hand), 200489, 2339 and 2704 (our road is in their way), 3302 (its wing fits only the old place). Trees or rubble hide ten more.
  218 swimming pools stand where the photos show them (data/facts/pools.json); their rims and depth are a guess. Pools in deep
  shade or under trees are still missing.
  Hadassim goes first: all its photos are done, with the new flats south of it (17 blocks, 4 floors is a
  guess) and the sports ground north of it (data/fixes/built.json, "again"). Still open there:
  the shed over the path from Amit's walk video (map 489, 2117), whose steps stand under its roof.
  Only Alon or Amit can tell: houses 596, 1740, 1817 and 2786.
- Gardens: in the whole town, where White City had no walls or hardly any plants, 553 plots have their walls, hedges, terraces and bushes from the aerial photo; 125 plots
  no source had were found in it (tools/garden_plots.py). Houses with less than a quarter of a wall round them went from 699 to about 120, most of them farm and school
  buildings. Still open: the estate of terraced houses, 23 buildings on one plot (w805234146); houses that share a plot with a shop; most driveways, as only those the photo shows clearly are cut.
- Front doors look at their street, but the exact place on the wall is a guess (data/build/frontdoor.py). A corner house takes the
  street of its address. 686 of the council's 4,298 house numbers have no house of ours (data/build/addresses.py counts them): empty
  plots, and houses that may be missing. Two streets share road 665, so only המחתרת is written on it and not יסמין.
- Graphics: every device is measured at the start and gets what it can draw; on the big map you can pick high, medium or light yourself (src/render/quality.ts).
  The smoke test drives every kind of car there is.
- On a phone: a stick under one thumb, gas and brake pedals under the other, a finger anywhere else looks round; buttons come when they are of use. The menu stops the game
  and sets steering (stick or arrows), the stick's side, look speed, sound, vibration, screen and graphics (src/input/touch.ts, feel.ts, src/ui/menu.ts, phone.css).
- The game is an app: it can be put on the home screen (public/app.webmanifest), opens over the whole screen, and keeps what it loaded (public/sw.js, files.json from the build),
  so that it starts without a network where one has been before. Not tried on a real phone yet.
- Wrong light: near lit shops, gardens under trees are up to four times as bright at 20:30 as at 9:30; the boards shine 24 m through houses and walls (src/render/lamps.ts).
- Known gaps: which kind a tree is can't be seen in the aerial, so most kinds are a guess by size and shape (data/build/treekinds.py); awnings. The strong
  version was not run on a real phone or graphics card here.
- Waiting: a Google key from Alon (repository secret GOOGLE_EMBED_KEY), to show Street View inside the /map page.
- Running: a daily download of GovMap's aerial photo of the whole town (tools/README.md),
  about 1,500 tiles a day until early January.
