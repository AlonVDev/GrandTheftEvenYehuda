// How each kind of tree grows: numbers only. All are 7.2 m high with a crown about 2.6 m to each side; the map stretches every tree to the width and height of the real one.

/** Bark: cracked, smooth, peeling in patches, or in plates (see bark.ts). */
export const RIND = { cracked: 0, smooth: 1, peeling: 2, plates: 3 } as const;

export interface Kind {
  /** Trunks that leave the ground, how far they spread, how crooked they are, and the height where the first limbs leave. */
  stems: number; spread: number; crooked: number; fork: number;
  /** The crown: middle height, half height up and down, half width, and how flat its underside is (0 round, 1 flat). */
  mid: number; up: number; down: number; wide: number; flat: number;
  /** Lumps of the crown: 0 for an even one. */
  lumps: number;
  /** Branches rise (+) or hang (-). */
  rise: number;
  /** Folds of the trunk, and its thickness beside that of others. */
  folds: number; thick: number;
  /** Roots on the ground: how many, how far they run from the trunk, how high they start. */
  roots: number; run: number; high: number;
  rind: number; bark: string;
  /** Cell of the sprig picture (column, row), share of the usual number of sprigs and their size, and how much they hang. */
  cell: [number, number]; many: number; sprig: number; hang: number;
  /** Length and width of a single leaf, metres; 0 for needles and feathers. */
  leaf: [number, number];
}

const TREE: Kind = { stems: 1, spread: 0, crooked: 0.5, fork: 1.75, mid: 4.5, up: 2.7, down: 2.4, wide: 2.55, flat: 0.5, lumps: 0.35, rise: 0.1, folds: 0.1, thick: 1, roots: 6, run: 0.5, high: 0.2, rind: RIND.cracked, bark: '#b9a58d', cell: [0, 0], many: 1, sprig: 1, hang: 0.1, leaf: [0.1, 0.05] };

export const KINDS: Record<string, Kind> = {
  // A broad, dense head on a smooth grey trunk with folds that run out into high roots.
  ficus: { ...TREE, fork: 1.6, mid: 4.4, up: 2.8, down: 2.8, folds: 0.2, thick: 1.15, roots: 9, run: 0.72, high: 0.34, rind: RIND.smooth, bark: '#b3a999', many: 1.25, lumps: 0.45 },
  // Old and twisted, more air between the boughs.
  olive: { ...TREE, stems: 2, spread: 0.5, crooked: 1.25, fork: 1.5, mid: 4.5, up: 2.7, down: 2.4, lumps: 0.7, folds: 0.3, thick: 1.2, roots: 8, run: 0.5, high: 0.3, bark: '#a89c8a', cell: [1, 0], many: 0.95, leaf: [0.085, 0.018] },
  // Few rising limbs and feathery leaves with the sky between them.
  jacaranda: { ...TREE, crooked: 0.7, fork: 2.1, mid: 4.9, up: 2.3, down: 2.2, lumps: 0.65, rise: 0.25, roots: 5, run: 0.42, high: 0.15, bark: '#a89682', cell: [2, 0], many: 0.7, sprig: 1.25, hang: 0.3, leaf: [0, 0] },
  // A low round ball of glossy leaves nearly down to the ground.
  citrus: { ...TREE, fork: 1.15, mid: 4.15, up: 3.05, down: 2.9, wide: 2.35, flat: 0.2, lumps: 0.2, thick: 0.9, roots: 5, run: 0.34, high: 0.12, rind: RIND.smooth, bark: '#9c8e7b', cell: [0, 1], many: 1.05, leaf: [0.11, 0.055] },
  // A tall pale trunk, its bark peeling, and hanging leaves in tufts high up.
  eucalyptus: { ...TREE, crooked: 0.55, fork: 3.1, mid: 5.2, up: 2, down: 2.5, wide: 2.3, flat: 0.1, lumps: 1.35, rise: 0.35, folds: 0.05, thick: 0.95, roots: 6, run: 0.45, high: 0.2, rind: RIND.peeling, bark: '#d9cfbf', cell: [1, 1], many: 0.85, sprig: 1.1, hang: 0.85, leaf: [0.16, 0.026] },
  // Aleppo pine: a leaning trunk in reddish plates and an uneven crown.
  pine: { ...TREE, crooked: 0.8, fork: 3.2, mid: 5.5, up: 1.7, down: 1.5, wide: 2.65, lumps: 0.7, folds: 0.06, roots: 6, run: 0.5, high: 0.18, rind: RIND.plates, bark: '#ad8f7c', cell: [2, 1], many: 1, leaf: [0, 0] },
  // Stone pine: bare limbs that open like an umbrella under a flat top.
  stonepine: { ...TREE, crooked: 0.25, fork: 3.9, mid: 6, up: 1.2, down: 0.75, wide: 2.75, flat: 1, lumps: 0.25, rise: 0.05, folds: 0.05, roots: 6, run: 0.48, high: 0.18, rind: RIND.plates, bark: '#b58e76', cell: [2, 1], many: 0.95, leaf: [0, 0] },
  // Carob: several crooked stems under a wide dark head that hangs low.
  carob: { ...TREE, stems: 3, spread: 0.75, crooked: 1, fork: 1, mid: 3.8, up: 3.4, down: 3.1, wide: 2.7, flat: 0.7, lumps: 0.3, rise: -0.05, folds: 0.18, thick: 1.1, roots: 8, run: 0.5, high: 0.26, bark: '#a08c76', cell: [0, 0], many: 1.1, leaf: [0.08, 0.055] },
  // Mulberry: a short trunk and long rods, large soft leaves.
  mulberry: { ...TREE, crooked: 0.6, fork: 1.7, mid: 4.5, up: 2.7, down: 2.4, lumps: 0.45, rise: 0.15, bark: '#a98f72', cell: [0, 1], many: 0.85, sprig: 1.15, hang: 0.35, leaf: [0.15, 0.11] },
  // Royal poinciana: wider than high, flat on top, limbs lying nearly level.
  poinciana: { ...TREE, crooked: 0.75, fork: 2.5, mid: 5.6, up: 1.6, down: 1.3, wide: 2.8, flat: 0.9, lumps: 0.4, rise: -0.05, folds: 0.14, roots: 8, run: 0.66, high: 0.32, rind: RIND.smooth, bark: '#b9aa97', cell: [2, 0], many: 0.85, sprig: 1.2, hang: 0.25, leaf: [0, 0] },
  // Golden shower tree: a small loose head, its yellow bunches hanging down in early summer.
  cassia: { ...TREE, crooked: 0.6, fork: 2.1, mid: 4.8, up: 2.4, down: 2.2, wide: 2.5, flat: 0.3, lumps: 0.6, rise: 0.1, roots: 5, run: 0.36, high: 0.12, rind: RIND.smooth, bark: '#aca08e', cell: [0, 1], many: 0.85, sprig: 1.1, hang: 0.6, leaf: [0.14, 0.06] },
  // Lemon: thinner and looser than an orange tree, with long shoots.
  lemon: { ...TREE, stems: 2, spread: 0.55, crooked: 0.8, fork: 1, mid: 4.2, up: 3, down: 2.7, wide: 2.35, flat: 0.3, lumps: 0.6, thick: 0.85, roots: 4, run: 0.32, high: 0.1, rind: RIND.smooth, bark: '#a59780', cell: [0, 1], many: 0.8, leaf: [0.12, 0.05] },
  // Pomegranate: a shrub grown to a tree, many thin stems from one foot.
  pomegranate: { ...TREE, stems: 5, spread: 0.95, crooked: 0.9, fork: 0.9, mid: 4.2, up: 3, down: 2.8, wide: 2.4, flat: 0.2, lumps: 0.55, rise: 0.2, thick: 1, roots: 5, run: 0.3, high: 0.08, bark: '#a8957c', cell: [1, 0], many: 0.85, sprig: 0.9, leaf: [0.06, 0.02] },
};
/** Kinds that grow like another one and differ in their leaves. */
export const LIKE: Record<string, string> = { plum: 'mulberry', bare: 'mulberry', autumn: 'jacaranda' };
export const kindOf = (name: string): Kind => KINDS[name] ?? KINDS[LIKE[name]] ?? KINDS.ficus;
