# People: what makes somebody look real, and what ours had

Written December 2026 for the character upgrade. The yardstick is real people, not games. Made-up adults only: no real person's face, no logos.
Look at people with `npm run people` (the game's own sun, sky and materials in a small room, 15 seconds). Code: src/render/skin.ts, src/render/people.ts,
src/game/alive.ts; files are made by tools/export/person.py.

## What a real person looks like

| What | In real life | In the game |
|---|---|---|
| Body | An adult is 7 to 8 heads tall; hands reach the middle of the thigh; shoulders, belly and posture differ more than faces do | MakeHuman bodies of different build, weight, height and age |
| Skin | Most light goes in and comes out again a few millimetres on, red the furthest (measured by [Jensen and others, 2001](https://www.cs.cornell.edu/courses/cs667/2005sp/readings/jensen01.pdf)). So the edge of a shadow is soft and reddish, never grey | Each colour is softened by a different amount |
| Shine of skin | Oil makes forehead, nose and lips shinier than cheeks; pores break the shine up; sweat and rain make it sharp | Roughness map, oily places, pores, a second sharper shine |
| Colour of skin | Never one colour: blood on cheeks, nose, ears and knuckles, freckles, moles, stubble | Blotches, blood, freckles and moles, different on everybody |
| Eyes | White is really greyish pink and shaded by the lid; iris has threads and a dark rim; a wet front mirrors the sky. Without that small mirror an eye looks dead | Drawn iris, lid shade, mirrored sky and sun |
| Blinking | About 15 to 20 a minute at rest ([overview](https://en.wikipedia.com/wiki/Blink)), some 100 to 400 ms each | Every 2 to 6 seconds, 230 ms |
| Gaze | Eyes jump first, the head follows slowly and not all the way | The same, limits 0.5 rad for eyes |
| Hair | Thousands of cylinders: two bands of shine across the locks, one white and one in the colour of the hair; dark at the roots, soft at the edge | Locks that know which way they grow |
| Clothes | Folds at elbow, waist and knee, seams, threads; cotton glows at a flat angle, denim less, leather shines; wet cloth is darker | Folds and seams from White City's simulated cloth, threads, fuzz, wetness |
| Movement | Nobody stands still: breath, weight from leg to leg, glances | Breath 15 a minute, more after running; lean; glances |

## What we had before, and the weakest point of each

All were light White City versions with one plain shine for everything: skin, cloth, hair and eyes reflected light alike, roughness maps were left out.
Nobody blinked, breathed or looked at anything.

| Model | Used for | Weakest |
|---|---|---|
| player (P1) | the player, his own body in first person | pouting lips, matte eyes, orange skin; never wore his winter jacket, because first person replaced that shader |
| M02 | walkers, shop staff, drivers | glasses of eight corners, hair like spikes |
| M05, M12 | the same | beard a blurred stain |
| M09 | the same | work clothes without folds |
| F02, F04 | the same | angular forehead, pony tail a few boards |
| F06 | the same | skin darker than its texture, no shine |
| F09 | the same | fringe of flat boards |

The game has no police, thugs or shopkeepers of their own: shop staff and drivers come from the same people. Eight faces for the whole town, so the same one often stood twice.

## How people hit, duck and sprint (2027-01-02)

Movement is recorded from real people (CMU, through White City), then fitted to the man's and the woman's own body. The recordings don't say who was a man or a woman, so what differs is taken from studies:

| | What studies found | In the game |
|---|---|---|
| Blow | goes from the legs through hips and trunk to the arm ([1](https://www.frontiersin.org/articles/10.3389/fspor.2024.1441470/full), [2](https://clok.uclan.ac.uk/3757/1/piorkowski-et-al-2011-punch-kinematics.pdf)); men's rear hook 26 % faster ([3](https://ideas.repec.org/a/taf/rpanxx/v24y2024i1p44-57.html)) | heavy blows of women take 1.26 times as long; strength 0.8 is a guess |
| Sprint | men 2.25 m a step and 4.71 steps a second, women 2.08 m and 4.62 ([4](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8315524/)), measured on runners | ordinary people: 7.4 and 6.4 m/s (guesses), steps as long as the legs really go |
| Legs | women's thighs turn in more when running ([5](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8255915/), [6](https://pubmed.ncbi.nlm.nih.gov/34107513/)) | 3.5 degrees closer, elbows 7 degrees closer (guesses) |
| Joints | (our own springs, no study) | spine, head, arms and hands follow the recorded movement a moment later, knees give under a landing or a blow: src/game/loose.ts; stiffness is a guess |
| Ducking | nothing found on men and women | the same crouch, on each one's own legs |

## After the upgrade (2027-01-01)

| | Before | Now |
|---|---|---|
| Player, triangles near / middle / far | 8.0k on phones, one shape | computers 70k / 19k / 7.7k, strong phones 22k / 7.4k / 3.5k, light phones 7.4k / 3.5k |
| Different people in the streets | 8, light phones 4 | computers 18, strong phones 8, light phones 4, each with other colours the second time |
| Skin, eyes, hair, cloth | one plain surface | own light for each (src/render/skin.ts) |
| Life | recorded walk only | breath, weight, blinks, gaze, speech, fear, pain, sweat, rain (src/game/alive.ts) |

Light phones do without pores, threads, the second shine of hair and the finest shape: each is work per pixel or download that those phones don't have to spare.
Still weak: hair of cut-out locks looks a little rough at the edge, clothes swing but don't fold anew, a jacket is the shirt made thicker, and hands have one relaxed pose and a fist.
