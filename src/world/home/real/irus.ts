// Irus HaArgaman 8, the west half of house 2799, at its true size: read off a video of a walk through it, by following how the picture shifts from frame to frame (docs/sources.md).
// Scale: lengths agree with the ceiling (3.0 m), the doorways and the table tops. Only upstairs is pressed a little, by up to 15 %, to fit between its outer walls.
// Frame, metres: u to the east with the wall towards number 6 at 0, v to the south with the inner side of the real front door at 0; that one lies 2.1 m behind the street side of the house.
// Nothing personal from the video is shown. The room in the north-west corner upstairs stayed shut; its furniture is from White City (v194), which had it from an earlier walk.
import { aircon, type Piece, PIECES } from '../pieces.ts';
import * as L from './lounge.ts';
import { basket, bed, board, cupboards, low, mat, screen, work } from './own.ts';
import type { Real } from './spec.ts';
import * as U from './upper.ts';

const { S, dull: rgb } = L;
/** The inner side of the outer walls, and lines a little beyond them for the rooms, so that floors and ceilings reach them. */
const W = -6.27, SOUTH = 2.1, W1 = -6.4, N1 = -12.35, S1 = 2.25, E1 = 6.4, up = 3.03;
const BIG = { c: rgb('#eeece7'), look: 'tiles', gloss: 0.45 } as const, LAM = { c: rgb('#9a7560'), look: 'planks', gloss: 0.25 } as const, CEMENT = { c: rgb('#b3aca2'), look: 'cement', gloss: 0.42 } as const, DARK = { c: rgb('#565b62'), look: 'tiles', gloss: 0.4 } as const, WET = { wall: rgb('#e9e7e1'), floor: DARK, tiled: 2.3, tile: BIG };
const cool: Piece = { w: 0.95, d: 0.22, h: 0.3, make(q) { aircon(q, 0); } };
/** The bench of the front hall with the tall round-topped mirror behind it. */
const hallBench: Piece = { ...L.bench(0.95), make(q, k) { L.bench(0.95).make(q, k); q.z += 0.46; L.arched(0.74, 1.7).make(q, k); q.z -= 0.46; } };
const tray: Piece = { w: 0.5, d: 0.38, h: 0.09, make(q) { q.box(0, 0, 0.19, 0.5, 0.1, 0.38, S('#e3e1da', undefined, 0.3), 'lrbfk'); q.box(0, 0.05, 0.19, 0.46, 0.02, 0.34, S('#9a958b', 'linen'), 't'); } };
const WALL = -0.06;

export const IRUS: Real = {
  door: [-3.95, 2.34], along: 1, inward: -1, turn: [0.9936, -0.1131],
  style: { walls: [rgb('#efece5'), rgb('#efece5')], wood: rgb('#5d4334'), floor: CEMENT, trim: rgb('#64402f'), steps: { c: rgb('#a8a198'), look: 'plaster', gloss: 0.2 }, smooth: true },
  rooms: [
    [0, 'living', 'main', -4.8, N1, 0, -6.8], [0, 'living', 'main', W1, -7.8, -4.8, -3.24], [0, 'living', 'main', -4.8, -6.8, -1.85, -5.8], [0, 'hall', 'main', -4.8, -5.8, -1.15, -3.4], [0, 'hall', 'main', -4.8, -3.4, -3.2, 0], [0, 'hall', 'main', -3.2, -3.4, -1.15, -2.25], [0, 'kitchen', 'main', -3.2, -2.25, 0, S1],
    [0, 'hall', 'niche', -5.95, -3.24, -4.8, -1.65, { wall: rgb('#e8ddcc') }], [0, 'bath', 'wc', W1, -1.65, -4.8, 0.3, { wall: rgb('#b9bab0'), floor: CEMENT, tiled: 1.28, tile: BIG }], [0, 'hall', 'porch', -4.8, 0, -3.2, S1],
    [0, 'stairs', 'stairs', -1.15, -5.8, 0, -2.25], [0, 'stairs', 'stairs', -1.85, -6.8, 0, -5.8],
    [0, 'void', 'shut', W1, N1, -4.8, -7.8], [0, 'void', 'shut', W1, -3.24, -5.95, -1.65], [0, 'void', 'shut', W1, 0.3, -4.8, S1], [0, 'void', 'shut', 0, N1, E1, S1],

    [1, 'kids', 'his', -2.9, N1, 0, -8.1, { wall: rgb('#bcc2c7'), floor: LAM }], [1, 'kids', 'green', W1, N1, -2.9, -8.1, { wall: rgb('#ece6da'), floor: LAM }],
    [1, 'hall', 'landing', -4.1, -8.1, -1.85, -5.8], [1, 'hall', 'landing', -4.1, -5.8, -1.15, -5.4], [1, 'hall', 'landing', -2.8, -5.4, -1.15, -2.25], [1, 'study', 'landing', -1.85, -8.1, 0, -6.8],
    [1, 'bath', 'bath', W1, -8.1, -4.1, -5.4, WET], [1, 'kids', 'white', W1, -5.4, -2.8, -1.9, { wall: rgb('#eceeee'), floor: LAM }],
    [1, 'master', 'parents', W1, -1.9, -1.75, S1, { wall: rgb('#ebe8e1'), floor: LAM }], [1, 'master', 'parents', -2.8, -2.25, -1.75, -1.9, { wall: rgb('#ebe8e1'), floor: LAM }],
    [1, 'laundry', 'closet', -1.75, -2.25, 0, -0.6, { wall: rgb('#e6dccb'), floor: LAM }], [1, 'bath', 'bath2', -1.75, -0.6, 0, S1, WET],
    [1, 'stairs', 'stairs', -1.15, -5.8, 0, -2.25], [1, 'stairs', 'stairs', -1.85, -6.8, 0, -5.8], [1, 'void', 'shut', 0, N1, E1, S1],
  ],
  doors: [[0, -3.95, 0, 0.95], [0, -5.25, -1.65, 0.7], [1, -2.28, -8.1, 0.82], [1, -3.55, -8.1, 0.82], [1, -4.1, -6.5, 0.78], [1, -2.8, -4.4, 0.82], [1, -2.28, -2.25, 0.86], [1, -1.75, -1.5, 0.74], [1, -1.75, 1.0, 0.72]],
  gaps: [[0, -1.15, -2.78, 1.02], [0, -4.8, -2.4, 0.7, 0, 2.06], [1, -1.85, -6.3, 0.96]],
  walls: [[0, -3.2, -1.04, -3.2, 0], [0, -1.15, -3.3, -1.65, -3.3]],
  low: [[1, -0.9, -6.8, 1.02]],
  flights: [[-1.99, -3.3, -1.15, -2.25, 1, 0, 3], [-1.15, -3.3, 0, -2.25, 1, 4, 0], [-1.15, -5.8, 0, -3.3, 2, 4, 10], [-1.1, -6.8, 0, -5.8, 2, 15, 0], [-1.85, -6.8, -1.1, -5.8, 3, 15, 3]], rises: 19,
  lamps: [[0, -2.05, -9.4, -1], [0, -4.9, -5.5, -1], [0, -3.95, -0.9, 1], [0, -2.5, -4.4, -1], [0, -2.2, 0.3, -1], [0, -5.5, -0.7, 0], [0, -3.95, 1.1, 0],
    [0, -0.45, -10.77, -1], [0, -0.45, -7.45, -1],
    [1, -1.1, -7.5, -1], [1, -3.0, -6.8, 0], [1, -2.1, -3.9, 0], [1, -1.45, -10.1, 0], [1, -4.6, -10.1, 0], [1, -5.2, -6.8, 0], [1, -4.5, -3.8, 0], [1, -3.7, 0.2, 0], [1, -0.85, -1.4, 0], [1, -0.9, 0.9, 0], [1, -0.57, -4.0, 0]],
  things: [
    // Living room: the corduroy sofa in the corner, the gallery over it, and the television on the other side.
    [0, WALL, -9.4, 3, L.blocks(2.35, 1.25, 3, ['#9d7f6b', '#c9b6a0', 'cow', '#b7a089'], 1)], [0, -1.83, -6.87, 2, L.blocks(2.15, 1.02, 2, ['#9aa4ab', '#8d8a49', '#c6b49c', '#a9abac'])], [0, -0.45, -8.95, 3, L.thrown(0.6, 0.82, '#e4ddd0')],
    [0, WALL, -9.9, 3, L.framed(0.46, 0.67, 0), 1.38], [0, WALL, -9.28, 3, L.framed(0.585, 0.865, 1), 1.37], [0, WALL, -8.71, 3, L.framed(0.39, 0.49, 2), 1.75], [0, WALL, -8.2, 3, L.framed(0.375, 0.285, 1), 1.75], [0, WALL, -8.6, 3, L.framed(0.63, 0.63, -1), 1.0],
    [0, WALL, -10.77, 3, L.updown(), 1.84], [0, WALL, -7.45, 3, L.updown(), 1.84], [0, WALL, -7.83, 3, L.subwoofer(0.78)], [0, WALL, -7.13, 3, L.rack(0.54, 1.26)], [0, WALL, -11.25, 3, PIECES.plant],
    [0, -2.3, -10.55, 0, L.carpet(2.3, 2.75, 2, 0.31, 0.22, '#5d544e')], [0, -0.85, -8.25, 0, L.carpet(0.9, 0.85, 3, 0.42)], [0, -2.58, -9.4, 1, L.coffee(1.5, 0.48, 0.46)], [0, -2.04, -8.5, 1, L.coffee(0.5, 0.4, 0.46)],
    [0, -3.0, -11.2, 0, L.zebra()], [0, -2.28, -11.25, 0, L.zebra()], [0, -3.95, -11.95, 0, L.beanbag('#c7bba6')], [0, -2.4, -12.19, 0, L.drapes(4.65, 2.98, '#f3f0ea', [0.0, 1.1])], [0, -2.05, -9.42, 1, L.globes(1.25, 0.5), up],
    [0, -4.74, -8.97, 1, screen(1.54), 1.02], [0, -4.74, -9.3, 1, L.stand(1.6, 0.55, 0.38, 3)], [0, -4.74, -10.6, 1, L.stand(0.78, 1.06, 0.42, 2, false)], [0, -4.74, -9.3, 1, cool, 2.45], [0, -4.74, -11.55, 1, L.drapes(1.05, 2.98, '#f3f0ea', null)],
    // Dining corner behind white cloth, the belt for walking, and what hangs beside the coats.
    [0, -5.92, -5.35, 1, L.bench3d(2.1)], [0, -4.9, -5.45, 1, L.dome(0.31, 1.26), up], [0, W + 0.02, -5.5, 1, L.drapes(4.4, 2.98, '#f3f0ea', [-0.6, 0.0])], [0, -5.25, -7.74, 0, L.roundMirror(0.16), 1.45], [0, -4.95, -3.3, 2, L.walkpad(1.5)],
    [0, -4.74, -3.0, 1, L.framed(0.3, 0.37, 3), 1.55], [0, -4.74, -3.0, 1, L.phone(), 1.24],
    // Front hall, coats, guests' toilet.
    [0, -4.74, -1.3, 1, hallBench], [0, -5.9, -2.42, 1, PIECES.hooks], [0, -5.3, -3.19, 0, U.brooms()], [0, -5.53, 0.24, 2, L.wallToilet(1.36, S('#a39586', 'planks', 0.2))], [0, W + 0.02, -1.1, 1, L.smallBasin()], [0, W + 0.02, -1.1, 1, L.mosaicMirror(0.6, 0.8), 1.3], [0, -5.4, -1.5, 0, mat(0.75, 0.95, '#4a362c')], [0, -4.87, -1.6, 0, L.leafDoor(0.68, 1)], [0, -4.87, -0.73, 3, L.trolley('#3c4a48', ['#5f6f6a'])],
    // The walnut wall beside the stairs, the white door that folds, and the stairs.
    [0, -1.22, -4.43, 3, L.winewall(2.2, 2.98, 0.42)], [0, -1.91, -6.3, 3, L.folding(0.98, 2.4)], [0, -2.5, -4.4, 1, L.spots(2.4, 5), up], [0, -0.3, -3.2, 0, tray, 0.7], [0, -0.36, -6.74, 0, U.coats(), 2.61], [0, -0.75, -6.74, 0, { ...U.satchels(), w: 0.5 }, 2.61],
    // Kitchen: walnut up to the ceiling along the east wall, white drawers, and a white table to stand at.
    [0, WALL, -2.0, 3, L.bin('#1f2124', '#d8b02c', 0.72, 0.2)], [0, WALL, -1.25, 3, L.darkFridge()], [0, WALL, -1.25, 3, L.walnut(0.91, 1.12, 2), 1.88], [0, WALL, -0.47, 3, L.ovenTower(3.0)], [0, WALL, 0.95, 3, L.worktop(2.2, 'dhdw', 'tob')], [0, WALL, 0.95, 3, L.walnut(2.2, 1.45, 4, 0.36), 1.55], [0, WALL, 0.95, 3, L.tiling(2.2, 0.6, S('#f1efe9', undefined, 0.4)), 0.93],
    [0, -1.95, SOUTH - 0.05, 2, L.worktop(2.45, 'ddsd', 'crkf')], [0, -1.4, SOUTH - 0.05, 2, L.pans(1.3), 1.72], [0, -2.72, SOUTH - 0.05, 2, L.jars(0.78), 1.65], [0, -1.68, -0.3, 3, L.peninsula(1.6)], [0, -2.1, -1.6, 0, L.barstool()], [0, -1.66, 0.0, 1, L.trolley('#e6e4de', [])], [0, -2.2, 0.3, 1, L.spots(2.1, 4), up],

    // Landing, the desk beside the stairs, and the corridor with its wall of books.
    [1, -4.04, -7.22, 1, U.baskets()], [1, -4.04, -7.22, 1, U.abstract(0.55, 0.8), 1.32], [1, -3.45, -5.46, 2, U.brooms()], [1, -1.15, -8.04, 0, U.nook(1.34)], [1, -1.6, -8.04, 0, U.halo(0.17), 2.05], [1, WALL, -7.42, 3, cupboards(1.18, 2.6, 0.4, 2, 1, '#white', null)], [1, -1.22, -3.85, 3, U.bookwall(2.9, 2.65, 0.44)], [1, -2.74, -3.05, 1, U.coats(0.42)],
    [1, -2.74, -8.16, 2, L.leafDoor(0.8, 1)], [1, -4.02, -8.16, 2, L.leafDoor(0.8, 1, false)], [1, -4.16, -6.95, 3, L.leafDoor(0.76, 1)], [1, -2.86, -4.87, 3, L.leafDoor(0.8, -1)], [1, -2.74, -2.19, 0, L.leafDoor(0.84, 1)], [1, -1.69, -1.92, 1, L.leafDoor(0.7, 1, false)], [1, -1.69, 1.42, 1, L.leafDoor(0.68, -1)],
    // The blue-grey room.
    [1, -1.45, -12.18, 0, U.station(1.5)], [1, -1.4, -10.8, 2, U.chair('#b07a45')], [1, -0.6, -8.16, 2, bed(1.0, '#4d5a68', '#3a4048', '#8b2f3a')], [1, -2.84, -10.4, 1, screen(0.95), 1.3], [1, -1.9, -10.6, 0, mat(1.2, 1.5, '#4a525c')],
    // The room that stayed shut.
    [1, -5.5, -12.18, 0, bed(1.2, '#9fb0a0', '#9fb0a0', '#efe6da')], [1, -4.55, -12.18, 0, low(0.45, 0.4, 0.5, '#d9a7ae')], [1, -4.4, -10.0, 0, mat(1.5, 1.2, '#e9dfd2', '#c9a673')], [1, -5.4, -8.16, 2, cupboards(1.55, 2.3, 0.5, 3, 1, '#white')], [1, W + 0.02, -9.4, 1, work(1.2, 0, '#f1efe9', '#d9a7ae')],
    // Bathroom.
    [1, -4.97, -5.46, 2, U.washstand(1.55, '#eeece6', 0.18, 4)], [1, -4.9, -5.46, 2, L.mosaicMirror(1.2, 0.85), 1.05], [1, -6.0, -5.46, 2, U.tallbox(0.5, 2.1)], [1, -5.62, -8.04, 0, L.wallToilet(0.86, U.SLATE, '#d5d8d8')], [1, -4.64, -8.04, 0, U.frosted(0.96, 0.98)], [1, W + 0.02, -7.0, 1, U.hamper()],
    // The white room.
    [1, -4.54, -1.96, 2, U.wardrobes(3.35, 2.98, 6)], [1, W + 0.02, -3.25, 1, U.toybox(1.1)], [1, W + 0.02, -4.75, 1, U.lowbed(1.15)], [1, W + 0.02, -4.9, 1, U.bookledge(0.8), 1.45], [1, -5.6, -3.35, 1, L.carpet(1.5, 2.1, 1, 1.05)], [1, -4.6, -3.7, 0, U.squares(0.3)], [1, -2.86, -2.85, 3, L.bin('#b9babc', '#d98a2e', 0.5, 0.18)], [1, -2.86, -3.5, 3, board(0.5, 0.35, '#d9ae74', 0.24), 1.7],
    // The parents' room, the clothes and their bathroom.
    [1, W + 0.02, 0.0, 1, U.bluebed(1.72)], [1, -4.38, SOUTH - 0.06, 2, U.drawers(3.6, 5, 3)], [1, -1.81, -0.1, 3, U.drawers(1.2, 2, 3, false)], [1, -1.81, -0.1, 3, screen(0.95), 1.3], [1, -1.81, -0.1, 3, cool, 2.45], [1, -4.1, -1.84, 0, U.console3(1.25)], [1, -3.1, -1.35, 0, L.carpet(1.65, 2.4, 0)], [1, -5.0, 1.55, 2, { ...basket('#e9e6df', 0.3), h: 0.09 }],
    [1, WALL, -1.42, 3, U.closet(1.5, 2.6, 31)], [1, -1.1, -0.66, 2, U.closet(0.95, 2.6, 57)],
    [1, -0.87, -0.54, 0, U.frosted(1.6, 0.85, '#c3d0cf')], [1, WALL, 0.9, 3, U.washstand(1.1, '#7b8084', 0, 2)], [1, WALL, 0.9, 3, L.mosaicMirror(0.8, 0.9), 1.05], [1, WALL, 1.76, 3, L.wallToilet(0.6, S('#ecebe6', 'small', 0.4), '#3c3f42')], [1, -1.69, 1.82, 1, U.robes(), 0.95],
    // Windows: dark frames that slide, half of them with slats.
    [0, -1.41, 2.12, 2, U.sashes(1.75, 1.25, 2.45, 'ggg', 0.26), 1], [0, W, -5.47, 1, U.sashes(2.0, 0.1, 2.4, 'gg', 0.26), 1], [0, -2.51, -12.2, 0, U.sashes(3.3, 0.03, 2.38, 'ggg', 0.26), 1], [0, W, -0.47, 1, U.sashes(0.5, 1.7, 2.2, 'g'), 1],
    [1, W, -6.17, 1, U.sashes(0.6, 1.3, 2.3, 'l'), 1], [1, W, -3.87, 1, U.sashes(1.15, 1.08, 2.23, 'gl'), 1], [1, W, 1.13, 1, U.sashes(0.65, 0.98, 2.13, 'gl'), 1], [1, W, -1.12, 1, U.sashes(0.5, 0.98, 2.13, 'l'), 1], [1, -4.21, 2.12, 2, U.sashes(1.5, 0.93, 2.38, 'lggl', 0.3), 1], [1, -0.85, 2.12, 2, U.sashes(0.6, 1.25, 2.35, 'l'), 1], [1, -1.46, -12.2, 0, U.sashes(1.0, 0.95, 2.15, 'gl'), 1], [1, -4.6, -12.2, 0, U.sashes(1.15, 0.95, 2.15, 'gl'), 1],
  ],
  curtains: [],
};
