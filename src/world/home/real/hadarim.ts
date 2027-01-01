// HaHadarim 149 (White City calls it 78), as White City has it (v165) from a video of a walk through it; nothing personal from the video is shown.
// Frame: u to the west, v to the north, the front door at -v; the living room is the one-storey wing at -u, under a roof of boards.
// The office, the laundry and the second bedroom are not in the video: a guess, White City's. The map's main house is narrower than White City's, so the rooms upstairs are too.
import { rgb } from '../../build/mesh.ts';
import { FITTINGS } from '../fittings.ts';
import { PIECES } from '../pieces.ts';
import { armchair, basket, bed, board, cupboards, feast, fridge, hanging, library, low, mat, pouf, racer, sofa, units, uppers, work } from './own.ts';
import type { Real } from './spec.ts';

const S = -9, N = 4.2, E = -8.4, W = 7.7, ORANGE = '#d4893a', GREY = '#65706f', up = 2.98;

export const HADARIM: Real = {
  door: [-0.6, -6.756], along: -1, inward: 1, turn: [0.9704, -0.2415],
  ring: [[1080.82, 528.5], [1079.15, 521.79], [1083.59, 516.76], [1087.2, 515.92], [1087.71, 518.69], [1093.82, 517.17], [1095.68, 524.62], [1087.48, 526.66], [1087.53, 527.15]],
  style: { walls: [rgb('#f1ede4'), rgb('#f1ede4')], wood: rgb('#7a5b3e'), floor: { c: rgb('#d9b98f'), look: 'planks', gloss: 0.25 } },
  rooms: [
    [0, 'living', 'main', E, S, -2.35, N, { vault: { pitch: 0.35, at: 0 } }], [0, 'hall', 'main', -2.35, S, 1.2, -1.31], [0, 'hall', 'main', -2.35, -1.31, 0, -0.21], [0, 'kitchen', 'main', -2.35, -0.21, W, N],
    [0, 'stairs', 'stairs', 0, -1.31, 0.85, -0.21, { lid: true }], [0, 'stairs', 'stairs', 0.85, -1.31, 5, -0.21], [0, 'study', 'office', 1.2, S, 5, -1.31], [0, 'laundry', 'laundry', 5, S, W, -0.21, { floor: { c: rgb('#d5d0c6'), look: 'tiles', gloss: 0.4 } }],
    [1, 'void', 'shut', E, S, 0.85, N], [1, 'kids', 'games', 0.85, -0.21, 5, N], [1, 'stairs', 'stairs', 0.85, -1.31, 5, -0.21], [1, 'master', 'bedroom', 0.85, S, 5, -1.31], [1, 'hall', 'landing', 5, S, W, 1.1], [1, 'bath', 'bath', 5, 1.1, W, N, { wall: rgb('#d9783f'), floor: { c: rgb('#c98a62'), look: 'small', gloss: 0.3 } }],
  ],
  doors: [[0, 1.2, -2.3, 0.86], [0, 6.65, -0.21, 0.86], [1, 5, 0.45, 0.86], [1, 5, -2.4, 0.86], [1, 5.6, 1.1, 0.8]],
  gaps: [[0, 0, -0.76, 1.0], [1, 5, -0.76, 1.0], [0, -2.35, -0.475, 1.45, 1.05, 2.12]],
  walls: [[0, -2.35, -1.75, -2.35, 0.75], [0, -2.35, 1.75, -2.35, 3.72, 0.98], [0, 3.06, -0.15, 3.06, 0.47]],
  low: [[0, 0.6, -1.31, 1.05]],
  flights: [[0, -1.31, 4.59, -0.21, 1, 0, 17], [4.59, -1.31, 5, -0.21, 1, 18, 0]], rises: 18,
  things: [
    // Living room: two sofas face each other over a low table.
    [0, -4.95, -1.55, 0, mat(3.5, 2.4, '#a9473a', '#3f3a44')], [0, -4.95, -0.75, 0, low(1.25, 0.75, 0.42, '#6b4a30')], [0, -4.75, 2.2, 2, sofa(2.3, GREY)], [0, -5.1, -3.65, 0, sofa(2.3, GREY)], [0, -3.2, -1.6, 0, pouf(0.62, 0.44, GREY)], [0, -7.7, 0.1, 1, armchair('#d9d5cb')], [0, -6.4, 0.5, 0, pouf(0.5, 0.4, '#d3d0c8')],
    [0, -7.2, -3.6, 0, PIECES.lamp], [0, -5.4, 3.68, 2, cupboards(1.7, 0.6, 0.4, 3, 1, '8a5836')], [0, -7.3, 3.7, 2, PIECES.plant], [0, -2.45, 2.75, 3, cupboards(1.5, 0.72, 0.36, 3, 1, '33261f')], [0, -3.0, 3.65, 2, basket('#a5814f')], [0, -4.8, 0, 0, hanging(0.7, '#3a3026', 5, 0.09), 3.7],
    // Hall: a long runner, shoes, coats.
    [0, -1.3, -4.4, 0, mat(0.9, 3.3, '#8f3f35', '#d8c39a')], [0, 1.15, -4.3, 3, PIECES.hooks], [0, 1.15, -5.4, 3, PIECES.shoes], [0, 0.55, -1.36, 2, low(1.0, 0.32, 0.45, '#4a3426')],
    // Dining room, its back wall of dark boards.
    [0, 1.45, -0.155, 0, board(2.9, 2.98, '#8d6a48')], [0, 0.6, 1.1, 0, feast(1.9, 2, '#8f6a4b', '#5b4636')], [0, 0.6, 2.05, 0, hanging(0.8, '#e6dfd0', 1, 0.24), up], [0, -1.6, 3.68, 2, cupboards(1.1, 0.9, 0.42, 2, 3, '8a5836')],
    // Kitchen with orange fronts.
    [0, 3.62, -0.15, 0, fridge()], [0, 5.0, -0.15, 0, units(1.8, 'ddr', ORANGE)], [0, 4.8, -0.15, 0, uppers(1.36, 2, ORANGE), 1.45], [0, 7.2, 2.0, 3, units(2.3, 'dhrd', ORANGE)], [0, 7.2, 2.0, 3, uppers(2.3, 4, ORANGE), 1.5], [0, 4.7, 3.7, 2, units(3.7, 'drsddo', ORANGE)], [0, 5.1, 0.95, 0, mat(1.9, 0.9, '#c9807a')],
    // The office and the laundry.
    [0, 4.95, -2.9, 3, work(1.4, 1, '#a9774a', '#3a3d42')], [0, 2.75, -1.36, 2, library(1.8, 1.9, 0.3, '#a9774a', 2, 5)], [0, 1.9, -3.6, 1, sofa(1.6, '#8a8f8c')], [0, 5.05, -3.0, 1, FITTINGS.washer], [0, 7.2, -1.6, 3, FITTINGS.store], [0, 5.05, -2.0, 1, basket('#c9b08a', 0.5)],

    // The room for games: a low bed, the racing seat, a desk lit blue.
    [1, 0.92, 2.7, 1, bed(1.4, '#223056', '#27365c', '#5a6a8c')], [1, 3.5, 3.68, 2, racer()], [1, 1.68, -0.15, 0, work(1.5, 2, '#1d1f22', '#e6e9ec')], [1, 3.42, -0.15, 0, cupboards(1.5, 2.2, 0.55, 3, 1, '6b4a33')], [1, 2.4, 1.9, 0, mat(1.7, 1.5, '#5a6a8c', '#223056')], [1, 4.4, 3.65, 2, pouf(0.8, 0.6, '#20273a')], [1, 2.6, 2.6, 0, hanging(0.55, '#a8794a', 1, 0.26), up],
    // Second bedroom.
    [1, 0.92, -3.3, 1, bed(1.6, '#d5cdbd', '#8a6a4c', '#a9774a')], [1, 0.92, -2.15, 1, low(0.45, 0.4, 0.5, '#8a6a4c')], [1, 2.6, -1.36, 2, cupboards(1.8, 2.2, 0.58, 4, 1, '8a6a4c')], [1, 2.9, -3.9, 0, mat(1.7, 1.2, '#cbb79a')],
    // Landing and the orange bathroom.
    [1, 7.2, -1.8, 3, library(1.0, 1.9, 0.28, '#a9774a', 1, 5)], [1, 7.2, -0.3, 3, basket('#f4f3ef', 0.5)], [1, 7.2, 1.6, 3, FITTINGS.toilet], [1, 7.2, 2.5, 3, FITTINGS.vanity], [1, 6.1, 3.7, 2, FITTINGS.bath], [1, 6.2, 2.1, 0, mat(0.8, 0.5, '#e9e2d2')],
  ],
  curtains: [[0, -5, 0, rgb('#d9d2c2')], [0, 3, -3, rgb('#cfc7b6')], [1, 3, 3, rgb('#3a4a6a')], [1, 3, -3, rgb('#b8ab96')]],
};
