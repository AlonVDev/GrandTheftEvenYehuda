# Status

Updated 2026-12-28.

- Play: https://alonvdev.github.io/GrandTheftEvenYehuda/ (`?fps` shows the frame rate,
  `?quality=desktop`, `strong` or `phone` forces a version, `?lang=en` starts in English).
- Works now: the whole town inside GEY's border, from both maps: houses, garden walls,
  fences, streets with their markings, roundabouts, planted medians, speed bumps, guard rails and
  street-name signs, playgrounds, sports courts, the pond, the skate park, footpaths and dirt tracks, trees, shop signs, the Karaso centre with furniture. You walk and drive
  through all of it; squares of the map load on the way and the rest stands in the distance.
  Every door, bonnet, boot, fuel flap and glovebox opens (E), you get in and out, and look out of your own eyes if you like, at the wheel and on foot (N). Other people drive and walk about;
  a car with a driver can be stolen. Cars dent, lose doors, lamps and bonnet and smoke, but always drive and never tip over, and knock over lamps, signs, bins and benches. All have a cabin you can look round in, and light models that get finer as you come near. One player, 44 kinds of cars, 12 of them racing and classic, at the kerbs and in the car parks by the Karaso centre, all of which drive as in White City, on keyboard, touch and gamepad. A mini-map in the corner and a big
  map (M, a tap on the mini-map, or Back on a gamepad) in White City's style, both in 3D or
  flat (switches on the big map). Close up the 3D map shows the game's own world. A debug
  switch there allows flying (V) and teleporting from the map; the border still holds.
- Data map: https://alonvdev.github.io/GrandTheftEvenYehuda/map/ (border, GovMap photos saved
  so far, the ones still to come by priority, and the game's own map, built again with every publish).
  A closed section lists every image and data file the map is made from, and draws them on the map.
  A tapped square offers Google's Street View of the place. New photos
  are added after each night's download, houses first. Alon will make the
  repository private once the running work is finished.
- Light, sky and clouds are our own; cars mirror the real street on a desktop; window panes, and cars on phones, mirror a drawn street, not the real
  surroundings.
- The other surfaces, player, car, garden plants, power poles, wall parts and road cracks are White City v191's.
- Next: the gaps below, then the other menus.
- To look at by eye: 78 houses whose GovMap correction is over 4 m or lands on a road
  (data/report/moves.json).
- Houses in the half of the town with aerial photos were checked by eye: 414 moved, 266 got the outline seen
  in the photo, 22 removed. There too: 226 crossings stand where the photo shows them, 18 roofs and 202
  trees were corrected (tools/photo_read.py), and the Karaso centre is at its real size with its two neighbours back (tools/export/karaso_size.py), and the pavement round it, the streets and car parks west, south and north of it, the junction and park island in front of it, the roundabout west of it, the street and small roundabout 500 m south of it, the community centre's car park, square and roundabout, the road round the school in the east, the retirement home there, the car park beside the playground at 684, 528, the car parks and street of the school in the south-east, the car park at 930, -810, the street beside the park at 344, -292, the junction at 942, -115, the street from Karaso to the mall roundabout, the street and a lane south of the mall and the street and roundabout by the first school, and the street, median, roundabout and car parks by the second school are redrawn, the roundabout by the library park, with the yards, paths and trees of the school in the southeast the campus south of it, and the street, car parks and dirt track round the playground in the southeast, and the boulevard with the planted median from the water tower to the roundabout by the sports courts (data/fixes/streets.json). The rest of
  the photos wait in the order on the /map page (tools/photo_rank.py). Still to decide: 752 the script can't judge (tools/photo_check.py), and houses
  596, 1740, 1817 and 2786, which only Alon or Amit can tell.
- Known gaps: awnings. The strong
  version was not run on a real phone or graphics card here.
- Waiting: a Google key from Alon (repository secret GOOGLE_EMBED_KEY), to show Street View inside the /map page.
- Waiting: GovMap's list of layers (does it have roads and street names?).
- Running: a daily download of GovMap's aerial photo of the whole town (tools/README.md),
  about 1,500 tiles a day until early January.
