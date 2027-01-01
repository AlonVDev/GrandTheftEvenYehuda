// Irus HaArgaman 8 (White City calls it 4), as White City has it (v194) from a video of a walk through it; nothing personal from the video is shown.
// Frame: u to the east, v to the south, the street and the front door at +v. The aerial gives the house 11.7 by 15.4 m, less than White City's drawing:
// downstairs is as drawn, but for a wider dining room; upstairs the rooms on the west side keep their order and lie closer together. Rooms the video doesn't show stay shut.
import { rgb } from '../../build/mesh.ts';
import { FITTINGS } from '../fittings.ts';
import { PIECES } from '../pieces.ts';
import { armchair, bar, basket, bed, board, corner, cupboards, feast, hanging, ledge, library, low, mat, mirror, ovens, pouf, screen, sofa, units, work } from './own.ts';
import type { Real } from './spec.ts';

const W = -6.79, E = 4.88, N = -9.6, S = 5.95, LAM = { c: rgb('#b3a08f'), look: 'planks', gloss: 0.22 } as const, GREY = { c: rgb('#76808e'), look: 'tiles', gloss: 0.4 } as const, TILED = { wall: rgb('#f6f4ee'), floor: GREY };
const WALNUT = '86613c', up = 3.04;

export const IRUS: Real = {
  door: [-0.32, 5.87], along: 1, inward: -1, turn: [0.9938, -0.1114],
  style: { walls: [rgb('#f3f1ec'), rgb('#f3f1ec')], wood: rgb('#7a5a42'), floor: { c: rgb('#d9d7d2'), look: 'tiles', gloss: 0.45 } },
  rooms: [
    [0, 'living', 'main', -1.9, N, E, -3.7, { wall: rgb('#f4eee8') }], [0, 'void', 'shut', W, N, -1.9, -5.8], [0, 'living', 'main', W, -5.8, -1.9, -3.7], [0, 'living', 'main', W, -3.7, 1, 2.2],
    [0, 'hall', 'main', -3, 2.2, -1.2, 4.2], [0, 'bath', 'wc', -4.9, 2.2, -3, 4.2, { wall: rgb('#b9c4b4'), floor: { c: rgb('#cfccc6'), look: 'tiles', gloss: 0.4 } }], [0, 'void', 'shut', W, 2.2, -4.9, S], [0, 'void', 'shut', -4.9, 4.2, -1.2, S],
    [0, 'hall', 'main', -1.2, 2.2, 1, S], [0, 'kitchen', 'main', 1, 1.9, E, S],
    [0, 'stairs', 'stairs', 1, 0.75, 2.4, 1.9, { lid: true }], [0, 'stairs', 'stairs', 2.4, -1.65, 3.5, 1.9], [0, 'stairs', 'stairs', 1, -2.75, 3.5, -1.65],
    [0, 'void', 'shut', 1, -1.65, 2.4, 0.75], [0, 'void', 'shut', 1, -3.7, E, -2.75], [0, 'void', 'shut', 3.5, -2.75, E, 1.9],

    [1, 'kids', 'his', -1.95, N, 1.2, -4.7, { wall: rgb('#c3ccd4'), floor: LAM }], [1, 'kids', 'green', W, N, -1.95, -4.9, { wall: rgb('#f1e9dd'), floor: LAM }],
    [1, 'hall', 'landing', -1.95, -4.7, 1, 1.9], [1, 'study', 'landing', 1, -4.7, 3.5, -2.75], [1, 'hall', 'landing', -3.5, -4.9, -1.95, -3.6], [1, 'void', 'shut', W, -4.9, -3.5, -3.6],
    [1, 'bath', 'bath', W, -3.6, -1.95, -0.95, TILED], [1, 'kids', 'blue', W, -0.95, -1.95, 1.75, { wall: rgb('#eef1f4'), floor: LAM }],
    [1, 'master', 'parents', W, 1.75, -1.95, S, { wall: rgb('#e9ebee'), floor: LAM }], [1, 'hall', 'landing', -1.95, 1.9, -0.9, 3.3], [1, 'laundry', 'closet', -0.9, 1.9, 1.6, 3.3, { floor: LAM }], [1, 'bath', 'bath2', -1.95, 3.3, 1.6, S, { wall: rgb('#b9b8b4'), floor: GREY }],
    [1, 'stairs', 'stairs', 2.4, -1.65, 3.5, 1.9], [1, 'stairs', 'stairs', 1, -2.75, 3.5, -1.65], [1, 'void', 'shut', 1, -1.65, 2.4, 1.9],
    [1, 'void', 'shut', 1.2, N, E, -4.7], [1, 'void', 'shut', 3.5, -4.7, E, 1.9], [1, 'void', 'shut', 1.6, 1.9, E, S],
  ],
  doors: [[0, -3, 3.6, 0.8], [1, -1.2, -4.7, 0.86], [1, -2.7, -4.9, 0.86], [1, -1.95, -2.4, 0.86], [1, -1.95, 0.5, 0.86], [1, -1.95, 2.6, 0.86], [1, -0.9, 2.6, 0.8], [1, -1.95, 4.4, 0.8]],
  gaps: [[0, 1, 1.325, 1.1], [1, 1, -2.2, 1.0]],
  walls: [[0, 1, 4.35, 1, 5.66], [0, -1.2, 4.2, -1.2, 4.2], [0, -1.2, 2.2, -1.2, 3.05], [0, -3, 2.2, -1.2, 2.2]],
  low: [[1, 2.2, -2.75, 1.02]],
  flights: [[1, 0.75, 1.84, 1.9, 1, 0, 3], [1.84, 0.75, 3.5, 1.9, 1, 4, 0], [2.4, -1.49, 3.5, 0.75, 2, 4, 8], [2.4, -2.75, 3.5, -1.49, 2, 13, 0], [1, -2.75, 2.4, -1.65, 3, 13, 5]], rises: 19,
  things: [
    // Living room: the corner sofa looks at the television.
    [0, -1.85, -6.9, 1, cupboards(2.1, 0.55, 0.42, 4, 1, '#white', null)], [0, -1.85, -6.9, 1, screen(1.5), 1.02], [0, 0.0, -6.9, 1, mat(3.4, 2.5, '#cfc8bb', '#8d8579')], [0, 0.75, -6.85, 1, low(1.2, 0.65, 0.42, '#6b4f3a')], [0, 3.45, -6.55, 3, corner(3.3, 1.75, -1, '#81736a')],
    [0, 1.2, -6.8, 1, hanging(0.75, '#d8c8a8', 5, 0.1), up], [0, 4.62, -6.2, 3, board(1.6, 0.8, '#5a4436'), 1.4], [0, -1.0, -9.1, 0, pouf(0.85, 0.62, '#d9c3a0')], [0, 4.2, -9.15, 0, PIECES.lamp], [0, 4.62, -7.95, 3, pouf(0.6, 0.42, '#b9826e')], [0, 4.1, -3.8, 2, library(0.8, 1.7, 0.3, '#745a48', 1, 4)], [0, -1.5, -5.35, 1, PIECES.plant],
    // Dining room, and the wall of books beside the stairs.
    [0, -3.95, -1.4, 1, feast(2.4, 3, '#a07c4e', '#4a3a30')], [0, -2.95, -1.4, 1, hanging(0.95, '#2b2b2d', 4, 0.13), up], [0, 0.95, -1.2, 3, library(3.6, 2.6, 0.34, '#745a48', 5, 7)], [0, -6.5, 1.1, 1, low(1.5, 0.42, 0.46, '#8a6646')], [0, -6.5, -5.2, 1, PIECES.plant], [0, -5.0, -5.75, 0, cupboards(1.5, 0.8, 0.42, 3, 1, '#white')], [0, -5.0, -5.75, 0, mirror(0.9, 0.9), 1.25], [0, 0.3, 0.45, 3, basket('#9a7a50', 0.35)],
    // Front hall, coats, guests' toilet.
    [0, -1.15, 4.95, 1, low(1.1, 0.38, 0.46, '#8a6646')], [0, -1.15, 4.95, 1, mirror(0.9, 1.1), 0.95], [0, -2.1, 2.25, 0, PIECES.hooks], [0, -1.8, 4.15, 2, PIECES.shoes], [0, -4.62, 3.45, 1, FITTINGS.toilet], [0, -3.85, 2.25, 0, FITTINGS.vanity],
    // Kitchen: walnut fronts, a long worktop under the window, stools at the hall side.
    [0, 4.62, 3.75, 3, ovens(WALNUT)], [0, 4.62, 2.7, 3, cupboards(1.45, 2.25, 0.6, 3, 1, WALNUT)], [0, 4.62, 4.68, 3, units(1.2, 'dr', WALNUT)], [0, 2.6, 5.62, 2, units(2.7, 'drshd', '#ece9e2')], [0, 2.75, 3.75, 3, bar(1.9, WALNUT, '#3a3632')], [0, 2.3, 3.75, 3, hanging(0.8, '#2b2b2d', 3, 0.1), up],

    // Landing with the big bookcase, and the study beside the stairs.
    [1, 0.95, -0.35, 3, library(2.3, 2.3, 0.32, '#f0ece2', 3, 6)], [1, 0.95, 1.35, 3, cupboards(0.95, 2.1, 0.4, 2, 1, '#white')], [1, -1.92, -0.7, 1, basket('#4aa3a0')],
    [1, 1.9, -4.65, 0, work(1.6, 1, '#f1efe9', '#eceae5')], [1, 3.45, -3.6, 3, cupboards(1.1, 2.1, 0.42, 2, 1, '#white')],
    // The grey-blue room.
    [1, 0.55, -5.0, 2, bed(1.0, '#4d5a68', '#f0efec', '#24406b')], [1, 1.15, -7.9, 3, ledge(1.5, '#26282b'), 1.5], [1, -1.9, -8.2, 1, work(1.6, 2, '#1d1f22', '#c2202c')], [1, -1.9, -6.0, 1, screen(0.95), 1.3], [1, -1.9, -6.9, 1, ledge(0.9, '#26282b'), 1.5], [1, -0.7, -7.4, 0, mat(1.3, 1.6, '#4a525c')],
    // The room with the green bed.
    [1, -2.85, -9.25, 0, bed(1.2, '#9fb0a0', '#9fb0a0', '#efe6da')], [1, -3.8, -9.25, 0, low(0.45, 0.4, 0.5, '#d9a7ae')], [1, -4.7, -7.9, 0, mat(1.7, 1.9, '#e9dfd2', '#c9a673')], [1, -4.7, -4.95, 2, cupboards(1.6, 2.2, 0.55, 3, 1, '#white')], [1, -6.5, -6.3, 1, work(1.2, 0, '#f1efe9', '#d9a7ae')], [1, -5.7, -9.2, 0, armchair('#c99aa2')], [1, -4.6, -7.2, 0, hanging(0.7, '#c9a673', 1, 0.24), up],
    // Bathroom.
    [1, -4.3, -1.0, 2, FITTINGS.vanity], [1, -5.25, -1.0, 2, cupboards(0.8, 1.7, 0.35, 2, 1, '#white')], [1, -5.0, -3.55, 0, FITTINGS.toilet], [1, -3.7, -3.55, 0, FITTINGS.shower], [1, -6.5, -2.3, 1, basket('#c9b08a', 0.55)],
    // The room with the long white wardrobe.
    [1, -4.35, 1.7, 2, cupboards(3.4, 2.3, 0.58, 6, 1, '#white')], [1, -6.52, -0.3, 1, bed(1.05, '#8d9298', '#77797c', '#d2b48a')], [1, -3.2, -0.9, 0, sofa(1.5, '#5f7a94')], [1, -4.4, -0.2, 0, mat(1.3, 1.1, '#b9b2a6', '#6f7a86')],
    // The parents' room.
    [1, -6.52, 3.85, 1, bed(1.75, '#454b5e', '#54585f', '#8d93a0')], [1, -6.52, 2.6, 1, low(0.45, 0.4, 0.5, '#4a4d52')], [1, -6.52, 5.1, 1, low(0.45, 0.4, 0.5, '#4a4d52')], [1, -3.4, 5.62, 2, cupboards(1.9, 0.85, 0.45, 3, 3, '#f1f0ec')], [1, -3.6, 1.8, 0, work(1.3, 0, '#c49a68', '#3a3d42')], [1, -2.0, 5.2, 3, screen(1.0), 1.35], [1, -4.35, 3.1, 1, mat(1.8, 1.4, '#a9a59c')],
    [1, 0.3, 5.62, 2, FITTINGS.vanity], [1, 1.5, 4.5, 3, FITTINGS.toilet], [1, 0.9, 3.35, 0, FITTINGS.shower], [1, 1.5, 2.6, 3, FITTINGS.store], [1, 0.5, 1.95, 0, cupboards(1.0, 2.1, 0.4, 2, 1, '#white')],
  ],
  curtains: [[0, 1, -7, rgb('#cfc6b2')], [0, -4, -1, rgb('#d6d2c6')], [1, -0.4, -7, rgb('#4a5058')], [1, -4, -7, rgb('#e6ddcf')], [1, -4, 0, rgb('#c9ced2')], [1, -4, 4, rgb('#4a5058')]],
};
