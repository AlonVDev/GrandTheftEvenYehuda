// Which car's model is fetched next: always that of the nearest car without one, and never so many at once that the nearest has to share the line.
import type { CarKind } from './carspecs.ts';

/** A car near the player. */
export interface Near { kind: CarKind; distance: number }

/**
 * The kinds to ask for now, nearest first. `most` is how many different kinds are wanted in all, `lines` how many files may be on their way at once.
 * Sorts `cars` in place.
 */
export function nextKinds(cars: Near[], has: (kind: CarKind) => boolean, coming: ReadonlySet<CarKind> | ReadonlyMap<CarKind, unknown>, most: number, lines: number): CarKind[] {
  const wanted = new Set<CarKind>(), out: CarKind[] = [];
  for (const c of cars.sort((a, b) => a.distance - b.distance)) {
    if (wanted.size >= most || coming.size + out.length >= lines) break;
    if (wanted.has(c.kind)) continue;
    wanted.add(c.kind);
    if (!has(c.kind) && !coming.has(c.kind)) out.push(c.kind);
  }
  return out;
}
