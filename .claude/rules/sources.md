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
| Google Street View | nothing yet: see below |

## Allowed for assets
Our own work first. Then Poly Haven (textures), MakeHuman (people) and the CMU motion
library (movement). No other model or texture sites.

## Old data
- OpenStreetMap is not a source for new work. The data the old games already took from
  it, and from other sources (White City's ground heights, for example), moves over
  once, with its source named and credited. Never fetch from those sources again.
- GovMap wins wherever it has better data. Replace the old data piece by piece.
- Map data that still comes from OpenStreetMap keeps its credit and its open licence
  (ODbL). A corrected outline still counts.
- Leave behind: GlobalBuildingAtlas heights and Overture business listings.

## Google Street View
Alon reports a permission. Its scope is not recorded yet. Until docs/permits/ says what
it allows, agents don't open, capture, measure or copy from Street View. Google's
standard terms forbid screenshots, tracing and making data or textures from it.

## GovMap
- Alon confirmed on 2026-12-25 that this game has permission.
- An API token works only on the website it was issued for, in a browser page.
- One request at a time, at least 2 seconds apart, small batches. Stop on any error or
  slow answer. Never fetch the same thing twice.
- Raw answers and imagery stay in data/raw/, which is not in git. Keep a private backup.
- The API gave land plots and planning plots, but no building or height layer for the
  town (checked 2026-12-19). Check its layer list before counting on it for a new fact.
- Never put an API token in git, chat or logs.
- Credit the Survey of Israel in the game.

A photo or video describes a place. It never becomes a texture.
