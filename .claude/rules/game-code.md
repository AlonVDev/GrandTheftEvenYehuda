---
paths:
  - "src/**"
---
# Game code

## Structure
- One job per file. Over 400 lines: split it, or say in the commit message why not.
- Use imports and exports. No `window.` globals, except one `window.__test`
  object that exists only in test builds.
- Gameplay asks the world through src/world/query.ts (ground height, hits,
  nearest road, building and door). It never reads map files or meshes.
- The game draws buildings at the size and place the map gives. No scaling, stretching or
  moving of a building in src/ to make it look better.
- net/ and ui/ never touch meshes. ui/ sends actions; it does not change state.
- Types for map data come from data/schema/. Never retype them by hand.

## TypeScript
- strict, no `any`, no `@ts-ignore`. Check data at the edge (files, network,
  saves) and trust the types after that.
- Names say what a thing is, in English: `wheelBase`, not `wB`. Put units in the
  name when they aren't metres, seconds or radians.
- Numbers that tune the feel or the look go in one config object per system.
- Comments say why, not what. No version numbers or history in comments.
- Pure logic (rules, routes, layout, damage) lives apart from Three.js and has a
  unit test beside it. A fixed bug gets a test.

## Speed
- Every system has a phone version from its first day.
- No allocation in code that runs every frame: reuse vectors and arrays.
- Repeated things are instanced. Heavy work goes in the worker, or in steps of a
  few milliseconds. No frame over 50 ms while driving.
- Load near the player, unload behind, and dispose what you unload.
- Starting phone limits: 180 draw calls, 350,000 triangles, 6 MB before Play.
- Starting desktop limits: 600 draw calls, 3 million triangles, 25 MB before Play.
  Both sets are estimates: correct them after the first test on real devices.
- On a phone, only the nearest car uses its light version (about 40,000 triangles).
  Other cars use a version of about 8,000.
  Targets: 60 fps on a desktop, 30 fps on a mid-range phone.
- Measure before and after an optimization. No numbers, no optimization.

## Graphics
- Custom shader code lives only in src/render/. Three.js is moving toward a new
  renderer that can't run `onBeforeCompile`, so keep all of it in one place.
- Few shared materials. Ask before adding one more shader variant.
- When moving a White City look, compare pictures of both. Colours and light
  behave differently between its old Three.js version and ours.

## Text
- Every visible text exists in Hebrew and English, in src/ui/ text files.
- Check the Hebrew layout from right to left on a phone size.
