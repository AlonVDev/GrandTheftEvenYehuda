---
paths:
  - "data/**"
  - "tools/**"
  - "docs/sources.md"
  - "docs/permits/**"
---
# Sources and permits

Only the sources on this list. Anything else needs Alon's or Amit's yes first, with
what it adds that the list can't give. Log each one in docs/sources.md and credit it.

## Allowed for the town
| Source | Use it for |
|---|---|
| GovMap (Survey of Israel) | positions, outlines, roofs, plots, road and sidewalk widths, crossings, trees, house numbers, street names |
| Photos and videos by Amit, or by Alon | whole models of houses, landmarks and anything else: see "Alon's and Amit's photos and videos" |
| Photos found online by Claude | only what the aerial can't show: walls, doors, heights, materials. See "Photos found online" |
| Open-Meteo | the weather of this moment, asked by the game itself (Amit, 2027-01-01) |
| Google Street View | models of houses, landmarks and anything else: see below |

## Allowed for assets
Our own work first. Then Poly Haven (textures), MakeHuman (people) and the CMU motion
library (movement), and CARLA (cars). White City's 12 racing cars from VDrift and Speed Dreams too (Amit, 2026-12-28). No other model or texture sites.

CARLA cars are CC BY 4.0: credit CARLA in the game's credits and in docs/sources.md, with
a link to the license and a note that we changed the models. Remove or cover makers' badges.
VDrift (GPL-2.0) and Speed Dreams (Free Art License) cars: the same, with every author in public/cars/CREDITS.txt.

## Old data
- OpenStreetMap is not a source for new work. The data the old games already took from
  it, and from other sources (White City's ground heights, for example), moves over
  once, with its source named and credited. Never fetch from those sources again.
- GovMap wins wherever it has better data. Replace the old data piece by piece.
- Map data that still comes from OpenStreetMap keeps its credit and its open licence
  (ODbL). A corrected outline still counts.
- Shop names: use the ones White City already has (from Overture and Amit's list), with
  credit. Drop any that is a person's name or a business run from a home. Check new or
  changed names with Amit.
- Leave behind: GlobalBuildingAtlas heights.

## Alon's and Amit's photos and videos
- Use them to build realistic models of whole houses, landmarks and everything else in town,
  not only for small corrections (Alon, 2026-12-28): the shape of the front, floors, balconies,
  roof edges, windows, doors, materials, colours, yard and fence.
- The model still fits the building's outline in the aerial. Position, outline and
  size on the ground come from there, also when a photo seems to show something else.
- Replacing a plain model with one that is closer to the real building is a correction, so
  "Buildings stay as they are" in CLAUDE.md allows it. Compare it with the photo, side by side.
- Record each one used in data/photos.json, as below.

## Photos found online
Claude may search the web for photos of places in Even Yehuda, work out where each one
was taken, and correct houses, landmarks, other models and heights from it (Alon, 2026-12-28).
- The aerial decides. Models stay loyal to it, and a photo is used only for what the aerial
  can't show: heights, floors, walls, doors, windows, fences, signs, what is under a roof
  or a tree. Outline, position, size on the ground, roof shape and roads come from the aerial.
  If a photo disagrees with it there, the aerial wins.
- Look at public pages only, through normal search. No logins, no bulk downloads, no way
  round a block or a site's terms. Google Street View has its own rules below.
- Look for places, not people. Skip photos of people, of the inside of homes, and of
  private albums. Never write down who lives somewhere.
- Find the place from the picture itself: signs, street names, roof shapes, trees and the
  road, compared with the GovMap aerial and our map. Its caption, date and any location
  saved in the file help, but they can be wrong: the picture has to agree with the aerial.
  `sure` is "exact" only when at least two things in it match, "near" when the street is
  certain, "guess" for anything less. A guess changes nothing.
- Check the date. Buildings change: use the newest photo, and one with no
  date only when what the aerial shows of the building still matches it.
- Heights: count floors, and measure against something of known size at the same distance
  (a door, a car, a person). Write the result as an estimate with its error, and use a second photo if
  there is one.
- Record every photo that was used in data/photos.json, also Alon's and Amit's own. The
  format is in data/schema/photos.schema.json, and `npm run check` checks it. The /map page lists
  them. A photo that was only looked at isn't recorded.
- Working copies stay in data/raw/. A copy goes in public/map/found/, for the /map page only, when
  its licence allows copying, or Alon or Amit took it and said yes, and no face or plate
  can be read. Otherwise `copy` is null and the page shows a link and the credit.

## Google Street View
- Alon allows it for building models of houses, landmarks and everything else in town, not
  only for looking around (2026-12-28). He decided this knowing that Google's guidelines forbid
  creating data from Street View images: this is his decision, not Google's permission.
- What it is used for, and the outline: the same as Alon's and Amit's own photos. Prefer
  their photos and videos where both show the place, and check the date of the picture.
- Work through the town in the order of the /map page's priority list
  (`tools/photo_rank.py next`), unless Alon or Amit names a place (Alon, 2026-12-28).
- Look at it as a person does: in the normal viewer, one place at a time. No bulk download, no script
  that collects pictures, no way round a login, a block or a "not a robot" page: stop and report it.
- Its pictures are never saved in git, copied to the /map page or used as a texture. The /map page
  may show Street View live for a clicked tile, only through Google's own embed or a link. In
  data/photos.json: `from` is "web", `page` is the link to the view, `author` and `licence` are
  "Google Street View", and `copy` is null.
- No faces, plates or residents' names.

## GovMap
- Alon confirmed on 2026-12-25 that this game has permission.
- An API token works only on the website it was issued for, in a browser page.
- One request at a time, at least 2 seconds apart, small batches. Stop on any error or
  slow answer. Never fetch the same thing twice.
- Raw answers and imagery stay in data/raw/, which is not in git. Keep a private backup.
  One exception (Alon, 2026-12-27): the aerial tiles for the /map page are in git, in
  public/map/photos/. The game never loads them.
- The API has no building outlines or heights for the town. It does have the council's house numbers and
  streets, as points (checked 2026-12-31). Check its layer list before counting on it for a new fact.
- Never put an API token in git, chat or logs.
- Credit the Survey of Israel in the game.

A photo or video describes a place. It never becomes a texture.
