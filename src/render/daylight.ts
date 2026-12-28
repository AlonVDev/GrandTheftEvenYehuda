// The course of a day over Even Yehuda: where the sun stands, and what colours and how much light come with it.

/** Latitude of the town, degrees. The day is one in spring or autumn: twelve hours of sun. */
const LATITUDE = 32.27;
const RAD = Math.PI / 180;

/** Direction to the sun at an hour of the day (0 to 24), in the Three.js frame: x east, y up, z south. */
export function sunAt(hour: number, out: { set(x: number, y: number, z: number): unknown }) {
  const turn = (hour - 12) * 15 * RAD, up = Math.cos(turn);
  out.set(-Math.sin(turn), Math.cos(LATITUDE * RAD) * up, Math.sin(LATITUDE * RAD) * up);
}

/** How high the sun stands, degrees; below the horizon it is negative. */
export const heightOfSun = (hour: number) => Math.asin(Math.cos(LATITUDE * RAD) * Math.cos((hour - 12) * 15 * RAD)) / RAD;

export interface Look {
  /** Sky: straight above, at the horizon, below it, and the band of dusk round the sun. */
  top: string; horizon: string; ground: string; dusk: string;
  sun: string; sunPower: number;
  /** The soft light of the whole sky is greyer than the sky looks: haze and clouds mix it. */
  fillTop: string; fillHorizon: string; fillGround: string; skyPower: number;
  /** Clouds where the light reaches them, and their dark side. */
  cloud: string; shade: string;
  /** How far the eye opens. */
  exposure: number;
}

/** By the height of the sun in degrees. */
const LOOKS: [number, Look][] = [
  [-14, { top: '#070b1a', horizon: '#2b2217', ground: '#100d09', dusk: '#000000', sun: '#8ea6d8', sunPower: 0.07, fillTop: '#15151a', fillHorizon: '#2b2215', fillGround: '#1c150c', skyPower: 1.7, cloud: '#2b2622', shade: '#12121a', exposure: 1.25 }],
  [-7, { top: '#131d40', horizon: '#4a3b4e', ground: '#1d1a1c', dusk: '#7a3a2c', sun: '#8ea6d8', sunPower: 0.05, fillTop: '#262b40', fillHorizon: '#4c4240', fillGround: '#2c2520', skyPower: 1, cloud: '#6a4456', shade: '#22233a', exposure: 1.15 }],
  [-1, { top: '#2b4a80', horizon: '#c08a80', ground: '#4c413c', dusk: '#ff7a34', sun: '#ff6a2c', sunPower: 0.05, fillTop: '#5d6d92', fillHorizon: '#a98f92', fillGround: '#5e514a', skyPower: 1, cloud: '#ff9a72', shade: '#5a5878', exposure: 0.95 }],
  [4, { top: '#3a65a6', horizon: '#e6b48e', ground: '#75695c', dusk: '#ff9a48', sun: '#ff9148', sunPower: 3.3, fillTop: '#8396ba', fillHorizon: '#cdb4a4', fillGround: '#857565', skyPower: 1.15, cloud: '#ffc08c', shade: '#8a86a0', exposure: 0.78 }],
  [14, { top: '#3f74b8', horizon: '#dfd6cc', ground: '#8a8073', dusk: '#7a5430', sun: '#ffcf98', sunPower: 4, fillTop: '#a3b7d4', fillHorizon: '#dfd8cf', fillGround: '#a89a86', skyPower: 1.35, cloud: '#ffeedb', shade: '#a9b0c4', exposure: 0.68 }],
  [30, { top: '#3f7ac4', horizon: '#d3e0ea', ground: '#8f887c', dusk: '#000000', sun: '#ffedd2', sunPower: 4.5, fillTop: '#b3c4dc', fillHorizon: '#e4e6e6', fillGround: '#b3a794', skyPower: 1.45, cloud: '#fffefa', shade: '#ccd4e2', exposure: 0.66 }],
];
const COLORS = ['top', 'horizon', 'ground', 'dusk', 'sun', 'fillTop', 'fillHorizon', 'fillGround', 'cloud', 'shade'] as const, AMOUNTS = ['sunPower', 'skyPower', 'exposure'] as const;
export type Tone = Record<(typeof COLORS)[number], [number, number, number]> & Record<(typeof AMOUNTS)[number], number>;

/** A colour as light: what a screen shows as #808080 is a fifth of the light of white. */
const light = (css: string): [number, number, number] => [1, 3, 5].map((i) => { const c = parseInt(css.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
const TABLE = LOOKS.map(([at, l]) => ({ at, tone: { ...Object.fromEntries(COLORS.map((k) => [k, light(l[k])])), ...Object.fromEntries(AMOUNTS.map((k) => [k, l[k]])) } as Tone }));

export const newTone = (): Tone => structuredClone(TABLE[0].tone);

/** The look of the sky with the sun at this height, written into `out`. */
export function toneAt(height: number, out: Tone): Tone {
  let i = 0;
  while (i < TABLE.length - 2 && height > TABLE[i + 1].at) i++;
  const a = TABLE[i], b = TABLE[i + 1], t = Math.min(1, Math.max(0, (height - a.at) / (b.at - a.at)));
  for (const k of COLORS) for (let c = 0; c < 3; c++) out[k][c] = a.tone[k][c] + (b.tone[k][c] - a.tone[k][c]) * t;
  for (const k of AMOUNTS) out[k] = a.tone[k] + (b.tone[k] - a.tone[k]) * t;
  return out;
}

/** 0 by day, 1 once the lamps are lit. */
export const lampsAt = (height: number) => Math.min(1, Math.max(0, (2 - height) / 5));

/** Share of homes with a light behind the window: most in the evening, few deep in the night. */
export function homesAt(hour: number): number {
  const h = (hour + 12) % 24; // noon is 0, midnight 12
  const steps: [number, number][] = [[5, 0], [7.5, 0.55], [10.5, 0.5], [13, 0.12], [16.5, 0.05], [18, 0.22], [19, 0]];
  if (h <= steps[0][0] || h >= steps.at(-1)![0]) return 0;
  const i = steps.findIndex(([at]) => at > h), [a, x] = steps[i - 1], [b, y] = steps[i];
  return x + ((y - x) * (h - a)) / (b - a);
}

/** Real seconds for one hour in the game; the night goes by faster. */
export const secondsPerHour = (hour: number) => (heightOfSun(hour) < -12 ? 35 : 60);
