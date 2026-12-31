// The houses whose rooms are known, by their number on the map.
import { HADARIM } from './hadarim.ts';
import { IRUS } from './irus.ts';
import type { Real } from './spec.ts';

export const REAL: Record<number, Real | undefined> = { 1220: HADARIM, 2799: IRUS };
