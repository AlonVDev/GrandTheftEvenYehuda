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
