---
paths:
  - "data/**"
---
# Map data

- Base map: White City's. Correct it with GEY's data where GEY was measured
  better: positions, plots and roads.
- One schema in data/schema/. The scripts and the game both use it, and the
  build fails on an unknown word or value. (In GEY, "gable" against "gabled"
  made 184 roofs flat on the live site.)
- Metres, x east, y north, one fixed origin. Keep the building ids
  that the old maps use, so their data still matches.
- Sources in data/sources/ are never edited. Corrections by hand go in data/facts/.
- Winner per fact: our correction, then measured, photo, GovMap aerial, old data
  (such as OpenStreetMap), rule. Store the source with every fact. A guess is marked as a guess.
- Every shop with a real name goes on the protected list, which gameplay checks so
  that no crime, fight or mission targets it. A test proves it.
- Each shop has a `major` flag. The map view shows only major shops.
- Six build steps at most. If a result is wrong, fix the step that made it.
- The build gives the same result every time, and names any missing input.
- Order: outlines and roads first, then ground, buildings, kerbs and walls.
  Trees, lights and furniture last.
- A map change is checked by script (nothing on the road, nothing inside a
  building, no missing tiles) and by eye against the aerial.
