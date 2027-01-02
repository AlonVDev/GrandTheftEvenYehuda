# Sources

Log each source here before using it.

Photos used to correct one place each have a record in data/photos.json instead.
The /map page shows the first table.

## The town map

| Source | Link | License | Date | Credit in the game |
|---|---|---|---|---|
| GovMap aerial photo 2026 (`orto2026me`, 0.13 m per pixel), by `tools/govmap_aerial.py` through GovMap's official API | https://www.govmap.gov.il | Permission from the Survey of Israel, confirmed by Alon 2026-12-25; raw tiles stay out of the game and are in git only for the /map page (Alon, 2026-12-27) | photographed 2026-11-11 (as recorded in GEY); first fetched 2026-12-26 | "Aerial photo and map data: Survey of Israel / GovMap" |
| GovMap house numbers (layer 220342) and streets (layer 220344), by GovMap's official API; only numbers, names and points are kept (data/facts/addresses.json, `tools/council_addresses.py`) | https://www.govmap.gov.il | Permission from the Survey of Israel, as above; raw answers stay out of git | read 2026-12-31 and 2027-01-01 | "Aerial photo and map data: Survey of Israel / GovMap" |
| GovMap contour lines (layer `contour`, every 5 m, from heights measured 2007 to 2009), by GovMap's official API: which lines pass near 198 points; only corrections of the old land are kept (data/facts/land.json, `tools/govmap_heights.py`) | https://www.govmap.gov.il | Permission from the Survey of Israel, as above (Amit chose to use it, 2027-01-02); raw answers stay out of git | read 2027-01-02 | "Aerial photo and map data: Survey of Israel / GovMap" |
| Photos of places in Even Yehuda found online, and Alon's and Amit's own | one record each in data/photos.json | per photo, in its record | per photo | per photo, on the /map page |
| White City (Amit), houses, street objects, trees, materials, shop list, ground heights | https://github.com/amitagiv/white-city, commit 491586d (v191); the rooms, doors and windows of Irus HaArgaman 8 and HaHadarim 149 (4 and 78 there) from e63a0d4 (v194), which has them from Amit's videos of a walk through each | our own work; the third-party parts have their own rows here | copied 2026-12-26 and 2026-12-27 | "White City by Amit" |
| Grand Even Yehuda (Alon), play area, road graph, plots, crossings, bus stops, corrected house positions | https://github.com/AlonVDev/GrandEvenYehuda, commit acd86b3 | our own work; the third-party parts have their own rows here | copied 2026-12-26 | "Grand Even Yehuda by Alon" |
| OpenStreetMap, only what was already in the two old maps | https://www.openstreetmap.org/copyright | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), also for the map tiles in public/ | as in the old games | "Map data © OpenStreetMap contributors (ODbL)" |
| Overture Maps, building outlines and shop names already in White City | https://docs.overturemaps.org/attribution/ | ODbL (buildings), CDLA-Permissive-2.0 (places) | as in White City | "Buildings: Overture Maps Foundation" |
| Ground heights already in White City (AWS terrain tiles) | https://registry.opendata.aws/terrain-tiles/ | per source, see the link | as in White City | listed here |
| Tree heights already in White City (Meta and WRI canopy height maps, 1 m) | https://registry.opendata.aws/dataforgood-fb-forestsv2/ | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | as in White City | "Tree heights: Meta and World Resources Institute, CC BY 4.0" |
| KartaView street photos, looked at for White City's garden walls, pavements and house colours; no picture is kept here (places: data/in/wc/photo_spots.json) | https://kartaview.org | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | photographed 2017 to 2026, used by White City in December 2026 | listed here and on the /map page |
| Videos by Amit, looked at for White City's walls, streets, Karaso centre, mall (outside and inside), campus, HaMeyasdim Street beside the library and the inside of Irus HaArgaman 8 (January 2027); no picture is kept here (places: data/in/wc/photo_spots.json) | https://github.com/amitagiv/white-city | our own | December 2026 | "White City by Amit" |
| Drive through Even Yehuda, video by the channel MY LITTLE ISRAEL, given by Alon; looked at for the colours of sky, leaves, asphalt and paving, the kinds of garden walls and street lamps, brick roadways and trees in flower (data/facts/street_look.json); no picture is kept here | file from Alon, no page given | all rights with the channel: only looked at, nothing copied | filmed in early summer 2021, read 2027-01-02 | listed here |

## Models, textures and movement

| Source | Link | License | Date | Credit in the game |
|---|---|---|---|---|
| CARLA simulator car models | https://bitbucket.org/carla-simulator/carla-content | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | taken by White City 2026-12-24 and later | "Cars based on models from the CARLA simulator, CC BY 4.0, modified" |
| VDrift car F40, by Liviu95, imported by asasinuxp | https://github.com/VDrift/vdrift-data | [GPL-2.0](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html) | taken by White City before v191, by us 2026-12-28 | "Racing and classic cars from VDrift (GPL-2.0) and Speed Dreams (Free Art License), modified": every author in public/cars/CREDITS.txt |
| Speed Dreams, 11 racing and classic cars | https://www.speed-dreams.net | [Free Art License 1.3](https://artlibre.org/licence/lal/en/) | the same | the same |
| White City's trucks | amitagiv/white-city, tools/models/iltrucks.py | our own work, CC0 | copied 2026-12-28 | none needed |
| Poly Haven, roof, wood, shutter textures and plant scans, through White City | https://polyhaven.com | CC0 | as in White City | "Poly Haven (CC0)" |
| MakeHuman community assets, the player and the people in the streets, through White City | https://static.makehumancommunity.org | CC0 | as in White City | "MakeHuman community (CC0)" |
| ICT-FaceKit, the shape of the heads of the player and the people in the streets, through White City v191 | https://github.com/ICT-VGL/ICT-FaceKit | MIT, © 2020 USC Institute for Creative Technologies | 2026-12-27 | "ICT-FaceKit, MIT License" |
| Infinite, 3D Head Scan by Lee Perry-Smith, skin pores only, through White City v191 (its townsman M08, made from the scan's face, is not used) | http://www.triplegangers.com | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), changed | 2026-12-27 | "Infinite, 3D Head Scan by Lee Perry-Smith" |
| CMU Graphics Lab Motion Capture Database: walk, run, blows, dodges, being hit, falling, getting up and crouching (public/people/moves.bin), through White City | http://mocap.cs.cmu.edu | free for any use | as in White City | "CMU Graphics Lab Motion Capture Database" |
| Live weather: temperature, clouds, rain of the town, asked by the player's browser | https://open-meteo.com | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), free for non-commercial use, no key | 2027-01-01, named by Amit | "Live weather: Open-Meteo.com, CC BY 4.0" |
