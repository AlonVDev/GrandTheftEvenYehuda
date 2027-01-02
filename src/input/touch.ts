// Touch: a stick under one thumb, looking around with a finger anywhere else, pedals at the wheel, and buttons. What they look like is in
// src/ui/style.css and src/ui/hud.ts; this file only turns fingers into numbers.
import { eased, ramp, TOUCH, tilt } from './feel.ts';

export type Press = 'jump' | 'hit' | 'duck' | 'use' | 'fly' | 'sink' | 'view' | 'open' | 'gas' | 'brake' | 'left' | 'right';
export interface TouchParts { root: HTMLElement; stick: HTMLElement; knob: HTMLElement; buttons: Record<Press, HTMLElement> }
/** What the player chose in the menu. */
export interface TouchOptions { /** Steer with two arrows instead of the stick. */ arrows: boolean; /** The stick under the right thumb. */ lefty: boolean; /** How fast a finger turns the view. */ look: number; /** A tiny buzz under a button. */ buzz: boolean }

const PEDALS: readonly Press[] = ['gas', 'brake'], ARROWS: readonly Press[] = ['left', 'right'];

export class Touch {
  readonly move: [number, number] = [0, 0];
  options: TouchOptions = { arrows: false, lefty: false, look: 1, buzz: true };
  private readonly look = [0, 0];
  /** Pressed since the last read, and which finger holds what. */
  private readonly pressed = new Set<Press>();
  private readonly fingers = new Map<number, Press>();
  private stickId = -1;
  private lookId = -1;
  private readonly origin = [0, 0];
  private readonly last = [0, 0];
  private readonly raw = [0, 0];
  private running = false;
  private gas = 0;
  private wheel = 0;

  constructor(private readonly parts: TouchParts, private readonly onUse: () => void) {
    const { root, buttons } = parts;
    for (const name of Object.keys(buttons) as Press[]) {
      const b = buttons[name];
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.pointerType !== 'mouse') onUse(); if (e.pointerType === 'mouse') b.setPointerCapture(e.pointerId); this.hold(e.pointerId, name); });
      b.addEventListener('pointermove', (e) => this.slide(e));
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, (e) => this.free(e.pointerId));
    }
    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.drag(e));
    for (const t of ['pointerup', 'pointercancel'] as const) root.addEventListener(t, (e) => this.up(e.pointerId));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // A call or another app takes the fingers away without a word.
    addEventListener('blur', () => this.rest());
    document.addEventListener('visibilitychange', () => this.rest());
  }

  private down(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    this.onUse();
    const right = e.clientX > innerWidth / 2, side = right === this.options.lefty && e.clientY > innerHeight * TOUCH.top, steers = !this.parts.stick.hidden;
    if (side && steers && this.stickId < 0) {
      this.stickId = e.pointerId; this.origin[0] = e.clientX; this.origin[1] = e.clientY;
      this.parts.stick.classList.add('on'); this.place(); this.knob(0, 0);
    } else if (this.lookId < 0) { this.lookId = e.pointerId; this.last[0] = e.clientX; this.last[1] = e.clientY; }
  }

  private drag(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      const R = TOUCH.radius; let dx = e.clientX - this.origin[0], dy = e.clientY - this.origin[1]; const l = Math.hypot(dx, dy), most = R * TOUCH.follow;
      // The stick comes along with a thumb that wanders off, so that turning back works at once.
      if (l > most) { const k = 1 - most / l; this.origin[0] += dx * k; this.origin[1] += dy * k; dx *= 1 - k; dy *= 1 - k; this.place(); }
      this.knob(dx / R, dy / R);
    } else if (e.pointerId === this.lookId) {
      this.look[0] += e.clientX - this.last[0]; this.look[1] += e.clientY - this.last[1];
      this.last[0] = e.clientX; this.last[1] = e.clientY;
    }
  }

  private up(id: number) {
    if (id === this.stickId) { this.stickId = -1; this.knob(0, 0); this.parts.stick.classList.remove('on'); this.parts.stick.style.translate = ''; }
    if (id === this.lookId) this.lookId = -1;
  }

  /** From the gas to the brake, or from one arrow to the other, without lifting the thumb. */
  private slide(e: PointerEvent) {
    const now = this.fingers.get(e.pointerId), pair = now && [PEDALS, ARROWS].find((p) => p.includes(now));
    if (!pair) return;
    for (const p of pair) {
      if (p === now) continue;
      const r = this.parts.buttons[p].getBoundingClientRect();
      if (r.width && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { this.free(e.pointerId); this.hold(e.pointerId, p); return; }
    }
  }

  private hold(id: number, name: Press) {
    this.fingers.set(id, name); this.pressed.add(name); this.parts.buttons[name].classList.add('held');
    if (this.options.buzz) navigator.vibrate?.(TOUCH.buzz);
  }
  private free(id: number) { const n = this.fingers.get(id); if (!n) return; this.fingers.delete(id); if (!this.held(n)) this.parts.buttons[n].classList.remove('held'); }
  private held(name: Press) { for (const n of this.fingers.values()) if (n === name) return true; return false; }

  /** Nobody touches anything any more. */
  rest() { for (const id of [...this.fingers.keys()]) this.free(id); this.up(this.stickId); this.lookId = -1; this.look.fill(0); this.pressed.clear(); }

  private place() { const R = TOUCH.radius; this.parts.stick.style.translate = `${this.origin[0] - R}px ${this.origin[1] - R}px`; }
  private knob(x: number, y: number) {
    const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1, R = TOUCH.radius; this.raw[0] = x; this.raw[1] = -y; this.running = l > TOUCH.run;
    this.parts.stick.classList.toggle('run', this.running); this.parts.knob.style.translate = `${x * k * R}px ${y * k * R}px`;
  }

  /** Look in pixels and presses since the last read; `move` is where to walk, or steering and gas. */
  read(dt: number, driving: boolean) {
    if (driving) {
      const arrows = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0), want = this.options.arrows ? arrows : eased(this.raw[0], TOUCH.steer);
      this.wheel = ramp(this.wheel, want, dt, TOUCH.wheel); this.gas = ramp(this.gas, (this.held('gas') ? 1 : 0) - (this.held('brake') ? 1 : 0), dt, TOUCH.gas);
      this.move[0] = this.wheel; this.move[1] = this.gas;
    } else { this.wheel = this.gas = 0; tilt(this.raw, this.move); }
    // The view glides after the finger instead of jerking with it.
    const k = 1 - Math.exp(-dt * TOUCH.glide), p = this.pressed, x = this.look[0] * k, y = this.look[1] * k;
    this.look[0] -= x; this.look[1] -= y;
    const r = { lookX: x * this.options.look, lookY: y * this.options.look, jump: p.has('jump'), held: this.held('jump'), hit: p.has('hit'), duck: p.has('duck'), use: p.has('use'), fly: p.has('fly'), view: p.has('view'), open: p.has('open'), sink: this.held('sink'), run: !driving && this.running };
    p.clear();
    return r;
  }
}
