// What the player sets on the big map: switches, and choices of which there are more than two. They stay set on this device.
export type Switch = 'big3d' | 'mini3d' | 'debug';
const START: Record<Switch, boolean> = { big3d: true, mini3d: true, debug: false };
/** What can be picked, the first one at the start. */
export const CHOICES = { graphics: ['auto', 'high', 'medium', 'light'], season: ['date', 'winter', 'spring', 'summer', 'autumn'], weather: ['real', 'climate', 'clear', 'cloudy', 'rain', 'storm', 'dust', 'haze'] } as const;
export type Choice = keyof typeof CHOICES;
export type Picked<C extends Choice> = (typeof CHOICES)[C][number];
const key = (s: Switch | Choice) => `gtey-${s}`;

export class Settings {
  private readonly on = { ...START };
  private readonly picked: { [C in Choice]: Picked<C> } = { graphics: 'auto', season: 'date', weather: 'real' };
  onChange: (s: Switch | Choice) => void = () => {};
  constructor() {
    for (const s of Object.keys(START) as Switch[]) { const v = localStorage.getItem(key(s)); if (v) this.on[s] = v === '1'; }
    for (const c of Object.keys(CHOICES) as Choice[]) { const v = localStorage.getItem(key(c)); if (v && (CHOICES[c] as readonly string[]).includes(v)) Object.assign(this.picked, { [c]: v }); }
  }
  get(s: Switch) { return this.on[s]; }
  set(s: Switch, on: boolean) { if (this.on[s] !== on) this.flip(s); }
  flip(s: Switch) { this.on[s] = !this.on[s]; localStorage.setItem(key(s), this.on[s] ? '1' : '0'); this.onChange(s); }
  choice<C extends Choice>(c: C): Picked<C> { return this.picked[c]; }
  pick(c: Choice, v: string) { if (!(CHOICES[c] as readonly string[]).includes(v)) return; Object.assign(this.picked, { [c]: v }); localStorage.setItem(key(c), v); this.onChange(c); }
}
