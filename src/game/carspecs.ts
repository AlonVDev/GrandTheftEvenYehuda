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
  f40: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  aichiaidoru: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
  bavariag3gtr: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
  boxer96: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  cavallo360: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  fmcgt4: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  kongeikk8s: { mass: 1350, acc: 20, top: 76, grip: 9.6, size: 1 },
  milano12c36: { mass: 1000, acc: 10, top: 48, grip: 7.2, size: 1 },
  murasamansx: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  silberw25b: { mass: 1000, acc: 10, top: 48, grip: 7.2, size: 1 },
  spirit300: { mass: 1250, acc: 15, top: 58, grip: 8.9, size: 1 },
  zentekz7r: { mass: 950, acc: 22, top: 82, grip: 10.4, size: 1 },
} satisfies Record<string, CarSpec>;
export type CarKind = keyof typeof SPECS;
