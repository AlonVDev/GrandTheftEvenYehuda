// Keyboard, mouse, touch and gamepad become one set of actions per frame.
import { padActions } from './gamepad.ts';
import { Touch, type TouchParts } from './touch.ts';

export type Device = 'keyboard' | 'touch' | 'gamepad';

export interface Actions {
  /** Walking direction, or steering and gas in a car, -1..1. */
  moveX: number; moveY: number;
  /** Radians this frame. */
  lookX: number; lookY: number;
  zoom: number; run: boolean; jump: boolean; jumpHeld: boolean;
  /** Get in or out of a car. */
  use: boolean;
  /** Debug mode: start or stop flying, and go down while flying. */
  fly: boolean; sink: boolean;
  /** Open or shut the part of a car you stand at; at the wheel, the glovebox. */
  open: boolean;
  /** Out of your own eyes, or from behind. */
  view: boolean;
  /** Open or close the big map. */
  map: boolean;
  /** On to the next part of the day. */
  later: boolean;
}

export const NO_ACTIONS: Actions = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0, run: false, jump: false, jumpHeld: false, use: false, fly: false, sink: false, view: false, map: false, open: false, later: false };

const MOUSE = 0.0024, FINGER = 0.0058;

export class Input {
  device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  onDevice: (d: Device) => void = () => {};
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly mouse = [0, 0, 0];
  private readonly pad: boolean[] = [];
  private readonly touch: Touch;
  private readonly out: Actions = { ...NO_ACTIONS };

  constructor(private readonly canvas: HTMLCanvasElement, parts: TouchParts) {
    this.touch = new Touch(parts, () => this.from('touch'));
    addEventListener('keydown', (e) => { if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); this.from('keyboard'); if (e.code === 'Space') e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { this.mouse[0] += e.movementX; this.mouse[1] += e.movementY; } });
    canvas.addEventListener('wheel', (e) => { this.mouse[2] += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  lock() { if (this.device === 'keyboard' && document.pointerLockElement !== this.canvas) void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {}); }

  private from(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(d); } }

  /** The object is reused every frame: read it, don't keep it. */
  read(dt: number, driving: boolean): Actions {
    const k = this.keys, on = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0), t = this.touch.read(), a = this.out;
    a.moveX = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.touch.move[0];
    a.moveY = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + this.touch.move[1];
    a.lookX = this.mouse[0] * MOUSE + t.lookX * FINGER;
    a.lookY = this.mouse[1] * MOUSE + t.lookY * FINGER;
    a.zoom = this.mouse[2];
    a.run = k.has('ShiftLeft') || k.has('ShiftRight') || t.run;
    a.jump = this.pressed.has('Space') || t.jump;
    a.jumpHeld = k.has('Space') || t.held;
    a.use = this.pressed.has('KeyF') || this.pressed.has('Enter') || t.use;
    a.map = this.pressed.has('KeyM'); a.later = this.pressed.has('KeyT');
    a.fly = this.pressed.has('KeyV') || t.fly;
    a.sink = k.has('KeyC') || t.sink; a.view = this.pressed.has('KeyN') || this.pressed.has('KeyC') || t.view; a.open = this.pressed.has('KeyE') || t.open;
    this.mouse.fill(0); this.pressed.clear();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || pad.mapping !== 'standard') continue;
      const g = padActions(pad, this.pad, dt);
      if (g.moveX || g.moveY || g.lookX || g.lookY || pad.buttons.some((b) => b.pressed)) this.from('gamepad');
      a.moveX += g.moveX; a.moveY += driving && g.gas ? g.gas : g.moveY;
      a.lookX += g.lookX; a.lookY += g.lookY;
      a.run ||= g.run; a.jump ||= g.jump; a.jumpHeld ||= g.jumpHeld; a.use ||= g.use; a.map ||= g.map; a.fly ||= g.fly; a.sink ||= g.sink; a.view ||= g.view; a.open ||= g.open; a.later ||= g.later;
      break;
    }
    const l = driving ? 1 : Math.max(1, Math.hypot(a.moveX, a.moveY));
    a.moveX = Math.max(-1, Math.min(1, a.moveX / l)); a.moveY = Math.max(-1, Math.min(1, a.moveY / l));
    return a;
  }
}
