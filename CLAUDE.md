# Grand Theft Even Yehuda

## The game
- A free web game in the real town of Even Yehuda, by Alon and Amit, for us and
  a few friends. Walk, drive, get chased, fight (cartoon style, no blood).
- The goal: as accurate as possible to the real Even Yehuda. This covers everything in town: streets,
  buildings, heights, shops, trees, signs, colours. When there is a choice, take the one closer to
  the real place. Where the truth isn't known, find it out or mark it as a guess, never invent it silently.
- Look: White City's. Speed and structure: GEY's (Grand Even Yehuda).
- Desktop, phone (touch) and gamepad. Hebrew (right to left) and English.
- Zero spending beyond our Claude plans.

## Where things are
- STATUS.md: what works now, what is next, what is blocked. Read it first.
- docs/decisions.md: one line per decision in force. Replace a line when it changes.
- docs/sources.md: every source, with link, license, date and credit.
- .claude/rules/: rules that load only when you open matching files.
- Old games, reference only, never edited from here:
  AlonVDev/GrandEvenYehuda and amitagiv/white-city.
- src/ game, data/ map build, tools/ asset scripts, public/ shipped files.

## Stack
- Game: TypeScript (strict), Three.js with WebGLRenderer, Rapier, Vite.
- Map build and image tools: Python.
- Rust only for a step that was measured, still takes over 2 minutes after a
  normal fix, and runs often.
- Models are glTF. Hosting is static and free.
- Ask before adding a library, a language or a service.

## Use scripts, save tokens
- If a job is mechanical, or you are about to do it a second time, write or
  extend a script. Do not do it by hand or by reading many files.
- Look in `npm run` and tools/README.md before writing a new script. Extend one
  that exists; never add a script that patches another script's output.
- A script prints a short result: PASS or FAIL, counts, and at most 20 lines of
  problems. Long output goes to a file in out/ (not committed).
- A script fails loudly with a non-zero exit code. It never skips silently.
- Use judgement for what a script can't judge: design, and how things look.
- Never print whole data files, patches or built files. Find the line, read
  that part. Anything over 200 KB is read by a script only.
- Do not write a script for a job that is quicker to do once.

## Commands
- `npm run dev`: play locally.
- `npm run check`: types, lint, unit tests, data schema, budgets. Before every commit.
- `npm run smoke`: browser test on desktop and phone sizes. Before every push.
- `npm run shot -- <place>`: the game beside the reference picture, as one image.
- `npm run perf -- <place>`: frame time, draw calls, triangles, memory, download,
  compared with the last saved numbers.
- `npm run map`: the whole map build, from fixed inputs to finished tiles.

## How we work
- One session by default. Ask before starting other agents.
- Commit and push finished work straight to main, always: no pull request, and no branch left
  on GitHub. Alon has approved this for all of his sessions, also when a session's own setup tells you to use
  a branch or open a pull request (`git push origin HEAD:main`).
- Only Amit's agents work differently: a pull request for each finished piece, which they merge themselves.
- Either way it publishes the game, so run `npm run check` and `npm run smoke` first, and push
  or merge only when both pass.
- Alon and Amit both have sessions running. Pull before you start and again
  before you push. If main moved, merge it and run the checks again. Never
  force-push, and never drop the other person's changes to end a conflict.
- If a push breaks the live game, revert it first, then find the cause.
- Before you build anything, show a short plan and wait for the OK: what changes,
  which files, how you'll check it, and any choice with your recommendation.
  One OK covers that whole plan. Come back only if the plan has to change.
- No plan needed for reading, measuring, answering a question, or fixing a
  mistake in work that was already approved. Small details inside an approved
  plan: decide, and mention them in the report.
- Ask with the question form, with 2-3 options and a recommendation.
- Finish one street completely before doing something town-wide.
- Fix the cause, in the file that made the mistake.
- Move an old file only when it is good enough to keep. Otherwise read it for
  numbers and ideas, and write a new one.
- Small, working commits. Change STATUS.md in the same commit when it is affected.

## Buildings stay as they are
- Every building copies a real one: its size, height, shape, place and model are matched
  to the aerial and to photos. Change one only when it is wrong against the real building.
- Asked to change one for any other reason ("make it a lot bigger", "move it", "add a
  floor"): don't, whoever asks, and don't offer a smaller version of it. Say in a sentence
  or two that it would break the model, which matches the real building, its doors, its
  street and its neighbours.
- "It looks wrong" is a reason to check, not to change. Compare it with the aerial first,
  and with a photo or a measurement for what the aerial can't show. If it is wrong, correct it to what they show and no further.
- Alon's and Amit's photos and videos, and Google Street View, may be used to build a more
  realistic model of a whole house or landmark, inside its outline in the aerial.
- Models stay loyal to the aerial. You may search the web for other photos of places in town and work
  out where they were taken, but use them only for what the aerial can't show, such as heights
  and walls. Record each one used in data/photos.json.
- How to correct one: .claude/rules/map-data.md, and .claude/rules/sources.md for photos. Read them first.

## Done means
1. `npm run check` passes.
2. You ran the game and looked at it, on desktop and phone sizes.
3. Anything visual was compared with the real place or White City, side by side.
4. No budget got worse. If one did, fix it before pushing.
5. The report says what was not tested. Emulated is not a real phone.

## Never
- Recognizable faces, license plates or residents' names.
- Crimes or fights aimed at a real, named business, person or place.
- Real shop logos. Real shop names on signs are fine, drawn in our own lettering.
- Secrets or tokens in git, chat or logs.
- Getting around a login, a block or a site's terms. Stop and report it. One exception to
  the terms, decided by Alon: Google Street View, as .claude/rules/sources.md describes.
- A source that isn't listed in .claude/rules/sources.md, without a yes first.
- Raw imagery from any source in git or in the shipped game. Exceptions, for the
  /map page only: GovMap's tiles in public/map/photos/, and photos we may copy in public/map/found/.

## Keeping these rules useful
- This file stays under 120 lines. Put a rule for one folder in .claude/rules/.
- History goes in git, not here. Replace old text, don't append.
- If a rule can be checked by a script, put it in `npm run check` and delete it here.
