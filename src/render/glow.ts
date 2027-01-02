// What makes the lights of the night move: street lamps that start one after the other, windows that shine on the garden, lamps of cars that brake or turn, and fire.
import { Color } from 'three';

export const TONE = { lamp: new Color('#ffbe5e'), white: new Color().setRGB(0.84, 0.92, 1), head: new Color('#fff0d0'), tail: new Color('#ff2410'), turn: new Color('#ff8a14'), fire: new Color('#ff8a2a'), spark: new Color('#ffd9a0') };

/** In the dusk a lamp starts within `spread` of the way to night, and strikes for `strike` of it; one of `bad` is old and flickers. */
const LAMP = { spread: 0.55, strike: 0.12, bad: 70 };
const hash = (x: number, z: number) => { const v = Math.sin(Math.round(x) * 12.9898 + Math.round(z) * 78.233) * 43758.5453; return v - Math.floor(v); };

/** How much the street lamp at x, z shines, 0 to 1. `dark`: 0 by day to 1 at night, `time`: seconds. */
export function lampOn(x: number, z: number, dark: number, time: number): number {
  const h = hash(x, z), k = (dark - h * LAMP.spread) / LAMP.strike;
  if (k <= 0) return 0;
  const shake = Math.sin(time * 31 + h * 90) + Math.sin(time * 47.3 + h * 40);
  if (k < 1) return shake > 0.5 - k ? 0.35 + 0.65 * k : 0.06;
  // An old lamp burns quietly for some seconds and then trips over itself.
  return Math.floor(h * 9973) % LAMP.bad === 0 && Math.sin(time * 0.9 + h * 50) > 0.55 && shake > 0.2 ? 0.25 : 1;
}

/** Numbers per window in the list of a tile: x, y, z of the pane (Three.js frame), the way it looks (x, z), its own number (2: a shop, which is always lit), its power. */
export const PANE = 7;
/** The light behind a window, as `homes` in lit.ts has it: how bright, 0 when it is dark there. `share`: of the homes that are lit now. */
export const paneOn = (own: number, share: number) => (own >= 1 - share ? 0.35 + 0.65 * ((own * 91.3) % 1) : 0);
export const paneTone = (own: number, to: Color) => { if (own > 1) return to.copy(TONE.white); const w = (own * 37.7) % 1; return to.setRGB(1, 0.52 + 0.2 * w, 0.16 + 0.22 * w); };

export interface Flare { x: number; y: number; z: number; tone: Color; power: number; age: number; life: number }
/** Short lights: sparks, flames, a bang. What burns on at one place stays one light. */
export class Flares {
  readonly list: Flare[] = [];
  add(p: { x: number; y: number; z: number }, tone: Color, power: number, life: number) {
    const same = this.list.find((f) => f.tone === tone && Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) < 1.5);
    if (same) { if (power >= this.now(same)) Object.assign(same, { x: p.x, y: p.y, z: p.z, power, age: 0, life }); return; }
    if (this.list.length < 16) this.list.push({ x: p.x, y: p.y, z: p.z, tone, power, age: 0, life });
  }
  now(f: Flare) { return f.power * (1 - f.age / f.life); }
  update(dt: number) { for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].age += dt) >= this.list[i].life) this.list.splice(i, 1); }
}
