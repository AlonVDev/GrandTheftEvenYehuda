# Decisions in force

One line each. Replace a line when it changes; git keeps the history.

- Base map, models and look come from White City, corrected with GEY's map. Move as
  few old files as possible and rewrite the rest (Alon, 2026-12-25).
- Map build and image tools: Python, with Rust only where a step is measured and
  still slow after a fix (Alon, 2026-12-25).
- One session by default, helpers only when asked (Alon, 2026-12-25).
- Finished work goes straight to main (Alon, 2026-12-25).
- Every plan is approved before building starts (Alon, 2026-12-25).
- Automate mechanical work with scripts, to use fewer tokens (Alon, 2026-12-25).
- Sources for the town: GovMap, and photos and videos by Amit or Alon. Google Street
  View is for people to look around in; nothing from it goes into the game. Nothing else without a yes (Alon, 2026-12-25).
- Cars may come from CARLA (CC BY 4.0), with credit in the game (Alon, 2026-12-26).
- Shops keep their real names. The map view shows only the major ones (Alon,
  2026-12-26). No logos: our reading, since Alon mentioned names only.
- OpenStreetMap data already in the old maps stays, with credit, until GovMap data
  replaces it. Nothing new is fetched from it (Alon, 2026-12-25).

Recommended, not yet confirmed by Alon:
- Game stack: TypeScript, Three.js with WebGLRenderer, Rapier, Vite.
