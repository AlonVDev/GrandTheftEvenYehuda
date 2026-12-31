// Switches the player sets on the big map. They stay set on this device.
export type Switch = 'big3d' | 'mini3d' | 'debug';
const START: Record<Switch, boolean> = { big3d: true, mini3d: true, debug: false };
const key = (s: Switch) => `gtey-${s}`;

export class Settings {
  private readonly on = { ...START };
  onChange: (s: Switch) => void = () => {};
  constructor() { for (const s of Object.keys(START) as Switch[]) { const v = localStorage.getItem(key(s)); if (v) this.on[s] = v === '1'; } }
  get(s: Switch) { return this.on[s]; }
  set(s: Switch, on: boolean) { if (this.on[s] !== on) this.flip(s); }
  flip(s: Switch) { this.on[s] = !this.on[s]; localStorage.setItem(key(s), this.on[s] ? '1' : '0'); this.onChange(s); }
}
