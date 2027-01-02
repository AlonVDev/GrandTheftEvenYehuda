// How each kind of car drives: kilograms, horsepower, air and tyres like the real ones. The numbers are from memory, so they are estimates; sizes come with the model.
import { BOOK, type BookKind } from './carbook.ts';

export interface CarSpec {
  /** Kilograms; horsepower; newtons of air at 1 m/s; how well its tyres hold dry asphalt, in g. */
  mass: number; hp: number; air: number; grip: number;
  /** White City draws some models a little smaller than their file. */
  size: number;
}

const OLD = {
  dcab: { mass: 2050, hp: 163, air: 0.62, grip: 0.9, size: 0.93 },
  mini: { mass: 1150, hp: 122, air: 0.38, grip: 1.0, size: 0.87 },
  micra: { mass: 1000, hp: 80, air: 0.38, grip: 0.95, size: 1 },
  c3: { mass: 1090, hp: 82, air: 0.4, grip: 0.95, size: 1 },
  leon: { mass: 1300, hp: 150, air: 0.38, grip: 1.0, size: 1 },
  prius: { mass: 1400, hp: 122, air: 0.34, grip: 0.93, size: 1 },
  tesla: { mass: 1830, hp: 283, air: 0.33, grip: 1.0, size: 1 },
  mkz: { mass: 1720, hp: 245, air: 0.4, grip: 0.95, size: 1 },
  ccc: { mass: 1650, hp: 300, air: 0.42, grip: 1.0, size: 1 },
  charger: { mass: 1850, hp: 370, air: 0.46, grip: 1.0, size: 1 },
  patrol: { mass: 2300, hp: 160, air: 0.72, grip: 0.86, size: 0.93 },
  pat0: { mass: 2300, hp: 160, air: 0.72, grip: 0.86, size: 1 },
  jeep: { mass: 1900, hp: 285, air: 0.72, grip: 0.87, size: 1 },
  sprinter: { mass: 2300, hp: 143, air: 0.75, grip: 0.84, size: 1 },
  t2: { mass: 1300, hp: 50, air: 0.65, grip: 0.78, size: 1 },
  amb: { mass: 3000, hp: 163, air: 0.85, grip: 0.84, size: 0.94 },
  fire: { mass: 13500, hp: 290, air: 2.6, grip: 0.72, size: 1 },
  etron: { mass: 2490, hp: 408, air: 0.47, grip: 1.0, size: 1 },
  tt: { mass: 1400, hp: 230, air: 0.38, grip: 1.05, size: 1 },
  a2: { mass: 930, hp: 75, air: 0.33, grip: 0.95, size: 1 },
  gt: { mass: 1550, hp: 180, air: 0.39, grip: 0.98, size: 1 },
  impala: { mass: 1700, hp: 250, air: 0.55, grip: 0.8, size: 1 },
  cyber: { mass: 3000, hp: 600, air: 0.55, grip: 0.98, size: 0.93 },
  coupe: { mass: 1450, hp: 250, air: 0.38, grip: 1.05, size: 0.935 },
  mustang: { mass: 1600, hp: 271, air: 0.5, grip: 0.85, size: 0.97 },
  crown: { mass: 1850, hp: 239, air: 0.45, grip: 0.93, size: 1 },
  cop: { mass: 1750, hp: 250, air: 0.45, grip: 1.0, size: 1 },
  copsuv: { mass: 2000, hp: 285, air: 0.58, grip: 0.95, size: 1 },
  truck_box: { mass: 7500, hp: 180, air: 2.3, grip: 0.72, size: 1 },
  truck_tip: { mass: 12000, hp: 280, air: 2.5, grip: 0.72, size: 1 },
  truck_bin: { mass: 14000, hp: 290, air: 2.7, grip: 0.72, size: 1 },
  truck_flat: { mass: 7500, hp: 180, air: 2.0, grip: 0.72, size: 1 },
  // Racing and classic cars.
  f40: { mass: 1254, hp: 478, air: 0.42, grip: 1.15, size: 1 },
  aidoru: { mass: 1080, hp: 500, air: 0.55, grip: 1.4, size: 1 },
  g3gtr: { mass: 1100, hp: 500, air: 0.55, grip: 1.4, size: 1 },
  boxer: { mass: 1380, hp: 415, air: 0.39, grip: 1.12, size: 1 },
  cavallo: { mass: 1420, hp: 490, air: 0.4, grip: 1.15, size: 1 },
  gt4: { mass: 1350, hp: 430, air: 0.45, grip: 1.25, size: 1 },
  kongei: { mass: 1390, hp: 800, air: 0.42, grip: 1.18, size: 1 },
  milano: { mass: 850, hp: 180, air: 0.55, grip: 0.85, size: 1 },
  nsx: { mass: 1370, hp: 274, air: 0.38, grip: 1.08, size: 1 },
  silber: { mass: 900, hp: 300, air: 0.5, grip: 0.85, size: 1 },
  spirit: { mass: 1100, hp: 360, air: 0.38, grip: 1.1, size: 1 },
  zentek: { mass: 1230, hp: 555, air: 0.42, grip: 1.18, size: 1 },
} satisfies Record<string, CarSpec>;
type OldKind = keyof typeof OLD;
export type CarKind = OldKind | BookKind;
/** The cars of the book know their weight and power; air and tyres go with their size. */
const REAL = Object.fromEntries([...BOOK].map(([k, { hp, mass, sizes }]) => [k, { mass, hp, air: sizes.wide * sizes.high * 0.16, grip: sizes.high > 1.78 ? 0.86 : hp / mass > 0.14 ? 1.02 : 0.95, size: 1 }])) as Record<BookKind, CarSpec>;
export const SPECS: Record<OldKind, CarSpec> & Record<BookKind, CarSpec> = { ...OLD, ...REAL };

/** Paint of parked cars, White City's street colours. */
const STREET = [0xe9eae6, 0x121416, 0xa8adb1, 0x4b5156, 0x7d0f14, 0x1b2f55, 0x5f7890, 0xb9ae96, 0x23392e, 0xf1f1ee, 0x2a2c2f, 0x8f1a1f];
const OWN: Partial<Record<CarKind, number[]>> = { cop: [0xf4f6f8], copsuv: [0xf4f6f8], truck_box: [0xf2f2ef, 0xe4e6e6, 0x1c4f8c, 0xb3261e], truck_tip: [0xd9a520, 0xf0f0ec, 0xc2501c, 0x2d5e94], truck_bin: [0xf2f2ef], truck_flat: [0xf2f2ef, 0xb3261e, 0x2a5a94, 0xd9a520] };
/** How often each kind is parked at the kerb, from White City. Police, rescue and trucks are rare, so that every kind can be found. */
const OFTEN: Record<OldKind, number> = {
  dcab: 9, mini: 9, micra: 15, c3: 15, leon: 16, prius: 5, tesla: 15, mkz: 15, ccc: 9, charger: 6, patrol: 11, pat0: 7, jeep: 4, sprinter: 9, t2: 3, amb: 2, fire: 2, etron: 11, tt: 6, a2: 10, gt: 10, impala: 3,
  cyber: 3, coupe: 7, mustang: 3, crown: 4, cop: 2, copsuv: 2, truck_box: 2, truck_tip: 2, truck_bin: 2, truck_flat: 2,
  f40: 1, aidoru: 0, g3gtr: 0, boxer: 2, cavallo: 1, gt4: 1, kongei: 1, milano: 0, nsx: 2, silber: 0, spirit: 2, zentek: 0,
};
const ALL: [CarKind, number][] = [...(Object.entries(OFTEN) as [CarKind, number][]), ...[...BOOK].map(([k, b]): [CarKind, number] => [k, b.often])];
/** The same place always has the same car. a and b are 0..1. */
export function pickCar(a: number, b: number, always?: CarKind, paint?: string): { kind: CarKind; color: number } {
  if (always) return { kind: always, color: paint ? Number(paint) : paintOf(always, b) };
  const all = ALL;
  let left = a * all.reduce((n, [, w]) => n + w, 0), kind = all[0][0];
  for (const [k, w] of all) { if (w) kind = k; if ((left -= w) < 0) break; }
  return { kind, color: paintOf(kind, b) };
}
/** The same place always gives the same number, 0..1. */
export const noise = (x: number, y: number, k: number) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
/** Who stands where: a few places stay empty, every car of the book has one of its own somewhere in town, and the rest get what is common. */
export function deal(spots: readonly [number, number, number, CarKind?, string?][], full: number): [number, number, number, CarKind?, string?][] {
  const taken = spots.filter(([x, y, , kind]) => kind || noise(x, y, 1) <= full), free = taken.map((s, i) => [s, i] as const).filter(([s]) => !s[3]).sort(([a], [b]) => noise(a[0], a[1], 4) - noise(b[0], b[1], 4)), own = new Map([...BOOK.keys()].map((k, n) => [free[n]?.[1], k]));
  return taken.map((s, i) => [s[0], s[1], s[2], s[3] ?? own.get(i), s[4]]);
}
function paintOf(kind: CarKind, b: number): number { const c = OWN[kind] ?? STREET; return c[Math.min(c.length - 1, Math.floor(b * c.length))]; }
