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
  (such as OpenStreetMap), rule. Photos count only for what the aerial can't show; for
  everything it does show (outline, place, roof shape, roads), the aerial beats them. Inside
  that outline, Alon's and Amit's photos and videos and Google Street View may shape the whole model. Store the source with every fact. A guess is marked as a guess.
- A building's size, height, outline, place, roof and model change only when they are
  wrong against the aerial, a photo or a measurement, never for taste (CLAUDE.md,
  "Buildings stay as they are"). To correct one:
  1. Write down what is wrong, by how much, and what shows it. No proof, no change. Missing
     proof can be searched for: "Photos found online" in .claude/rules/sources.md.
  2. Change only that building and only that fact, in data/fixes/buildings.json or its
     file in data/facts/. Never scale a model or a group of buildings to make it fit.
     Change a build step only when the step itself is the mistake.
  3. Run `npm run map`, then look at it beside the aerial: walls, doors, shop fronts,
     pavement and the houses next to it must still meet.
  4. Record each photo used in data/photos.json. Put the proof in the commit message, with the old and new size or place.
- Every shop with a real name goes on the protected list, which gameplay checks so
  that no crime, fight or mission targets it. A test proves it.
- Each shop has a `major` flag. The map view shows only major shops.
- Six build steps at most. If a result is wrong, fix the step that made it.
- The build gives the same result every time, and names any missing input.
- Order: outlines and roads first, then ground, buildings, kerbs and walls.
  Trees, lights and furniture last.
- A map change is checked by script (nothing on the road, nothing inside a
  building, no missing tiles) and by eye against the aerial.
