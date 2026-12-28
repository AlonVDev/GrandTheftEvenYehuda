// How each kind of car drives: White City's numbers (its ilcars.js, cars.js, bus.js and cars3.js, v191). Its sizes come with its model.
export interface CarSpec {
  /** Kilograms; m/s² of a full start; m/s; how fast a sideways slide dies out, per second. */
  mass: number; acc: number; top: number; grip: number;
  /** White City draws some models a little smaller than their file. */
  size: number;
}

export const SPECS = {
  dcab: { mass: 1600, acc: 10.5, top: 38, grip: 8.3, size: 0.93 },
  mini: { mass: 1200, acc: 9, top: 42, grip: 8.3, size: 0.87 },
  micra: { mass: 1200, acc: 9, top: 42, grip: 8.3, size: 1 },
  c3: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  leon: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  prius: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  tesla: { mass: 1200, acc: 14, top: 52, grip: 8.3, size: 1 },
  mkz: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  ccc: { mass: 1200, acc: 12.5, top: 52, grip: 8.3, size: 1 },
  charger: { mass: 1200, acc: 14, top: 56, grip: 8.3, size: 1 },
  patrol: { mass: 1400, acc: 10.5, top: 42, grip: 8.3, size: 0.93 },
  pat0: { mass: 1400, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  jeep: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  sprinter: { mass: 1900, acc: 10.5, top: 38, grip: 8.3, size: 1 },
  t2: { mass: 1900, acc: 10.5, top: 38, grip: 8.3, size: 1 },
  amb: { mass: 1900, acc: 10.5, top: 42, grip: 8.3, size: 0.94 },
  fire: { mass: 4500, acc: 6, top: 28, grip: 6.8, size: 1 },
  etron: { mass: 1400, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  tt: { mass: 1200, acc: 14.5, top: 58, grip: 8.3, size: 1 },
  a2: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  gt: { mass: 1400, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  impala: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  cyber: { mass: 1600, acc: 14.5, top: 54, grip: 8.3, size: 0.93 },
  coupe: { mass: 1200, acc: 14.5, top: 58, grip: 8.3, size: 0.935 },
  mustang: { mass: 1200, acc: 12.5, top: 54, grip: 8.3, size: 0.97 },
  crown: { mass: 1200, acc: 10.5, top: 42, grip: 8.3, size: 1 },
  cop: { mass: 1350, acc: 13, top: 46, grip: 8, size: 1 },
  copsuv: { mass: 1350, acc: 13, top: 46, grip: 8, size: 1 },
  truck_box: { mass: 4500, acc: 5.2, top: 27, grip: 6.6, size: 1 },
  truck_tip: { mass: 4500, acc: 5.2, top: 27, grip: 6.6, size: 1 },
  truck_bin: { mass: 4500, acc: 5.2, top: 27, grip: 6.6, size: 1 },
  truck_flat: { mass: 4500, acc: 5.2, top: 27, grip: 6.6, size: 1 },
  // Racing and classic cars.
  f40: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  aidoru: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
  g3gtr: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
  boxer: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  cavallo: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  gt4: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  kongei: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  milano: { mass: 1000, acc: 10, top: 48, grip: 7.2, size: 1 },
  nsx: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  silber: { mass: 1000, acc: 10, top: 48, grip: 7.2, size: 1 },
  spirit: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  zentek: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
} satisfies Record<string, CarSpec>;
export type CarKind = keyof typeof SPECS;

/** Paint of parked cars, White City's street colours. */
const STREET = [0xe9eae6, 0x121416, 0xa8adb1, 0x4b5156, 0x7d0f14, 0x1b2f55, 0x5f7890, 0xb9ae96, 0x23392e, 0xf1f1ee, 0x2a2c2f, 0x8f1a1f];
const OWN: Partial<Record<CarKind, number[]>> = { cop: [0xf4f6f8], copsuv: [0xf4f6f8], truck_box: [0xf2f2ef, 0xe4e6e6, 0x1c4f8c, 0xb3261e], truck_tip: [0xd9a520, 0xf0f0ec, 0xc2501c, 0x2d5e94], truck_bin: [0xf2f2ef], truck_flat: [0xf2f2ef, 0xb3261e, 0x2a5a94, 0xd9a520] };
/** How often each kind is parked at the kerb, from White City. Police, rescue and trucks are rare, so that every kind can be found. */
const OFTEN: Record<CarKind, number> = {
  dcab: 9, mini: 9, micra: 15, c3: 15, leon: 16, prius: 5, tesla: 15, mkz: 15, ccc: 9, charger: 6, patrol: 11, pat0: 7, jeep: 4, sprinter: 9, t2: 3, amb: 2, fire: 2, etron: 11, tt: 6, a2: 10, gt: 10, impala: 3,
  cyber: 3, coupe: 7, mustang: 3, crown: 4, cop: 2, copsuv: 2, truck_box: 2, truck_tip: 2, truck_bin: 2, truck_flat: 2,
  f40: 1, aidoru: 0, g3gtr: 0, boxer: 2, cavallo: 1, gt4: 1, kongei: 1, milano: 0, nsx: 2, silber: 0, spirit: 2, zentek: 0,
};
/** The same place always has the same car. a and b are 0..1. */
export function pickCar(a: number, b: number, always?: CarKind): { kind: CarKind; color: number } {
  if (always) return { kind: always, color: paintOf(always, b) };
  const all = Object.entries(OFTEN) as [CarKind, number][];
  let left = a * all.reduce((n, [, w]) => n + w, 0), kind = all[0][0];
  for (const [k, w] of all) { if (w) kind = k; if ((left -= w) < 0) break; }
  return { kind, color: paintOf(kind, b) };
}
function paintOf(kind: CarKind, b: number): number { const c = OWN[kind] ?? STREET; return c[Math.min(c.length - 1, Math.floor(b * c.length))]; }
