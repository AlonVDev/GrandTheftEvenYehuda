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
| GovMap (Survey of Israel) | positions, outlines, roofs, plots, road and sidewalk widths, crossings, trees |
| Photos and videos by Amit, or by Alon | walls, doors, fences, heights, materials |
| Photos found online by Claude | only what the aerial can't show: walls, doors, heights, materials. See "Photos found online" |
| Google Street View | people looking around only: see below |

## Allowed for assets
Our own work first. Then Poly Haven (textures), MakeHuman (people) and the CMU motion
library (movement), and CARLA (cars). No other model or texture sites.

CARLA cars are CC BY 4.0: credit CARLA in the game's credits and in docs/sources.md, with
a link to the license and a note that we changed the models. Remove or cover makers' badges.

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

## Photos found online
Claude may search the web for photos of places in Even Yehuda, work out where each one
was taken, and correct houses, landmarks, other models and heights from it (Alon, 2026-12-28).
- The aerial decides. Models stay loyal to it, and a photo is used only for what the aerial
  can't show: heights, floors, walls, doors, windows, fences, signs, what is under a roof
  or a tree. Outline, position, size on the ground, roof shape and roads come from the aerial.
  If a photo disagrees with it there, the aerial wins.
- Look at public pages only, through normal search. No logins, no bulk downloads, no way
  round a block or a site's terms. Nothing from Google Street View: its own rules are below.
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
- For looking around only (Alon, 2026-12-25). Alon and Amit may browse it to get to
  know a place.
- Nothing from it goes into the game or its data: no screenshots, textures, tracing,
  measurements or lists of what stands where.
- Agents don't open it. If a fact is missing, ask Amit for a photo or video.

## GovMap
- Alon confirmed on 2026-12-25 that this game has permission.
- An API token works only on the website it was issued for, in a browser page.
- One request at a time, at least 2 seconds apart, small batches. Stop on any error or
  slow answer. Never fetch the same thing twice.
- Raw answers and imagery stay in data/raw/, which is not in git. Keep a private backup.
  One exception (Alon, 2026-12-27): the aerial tiles for the /map page are in git, in
  public/map/photos/. The game never loads them.
- The API gave land plots and planning plots, but no building or height layer for the
  town (checked 2026-12-19). Check its layer list before counting on it for a new fact.
- Never put an API token in git, chat or logs.
- Credit the Survey of Israel in the game.

A photo or video describes a place. It never becomes a texture.
