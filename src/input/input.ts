// Keyboard, mouse, touch and gamepad become one set of actions per frame.
import { type Actions, NO_ACTIONS } from './actions.ts';
import { padActions } from './gamepad.ts';
import { Touch, type TouchOptions, type TouchParts } from './touch.ts';

export { type Actions, NO_ACTIONS } from './actions.ts';
export type Device = 'keyboard' | 'touch' | 'gamepad';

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
    // The first click only catches the mouse; after that the buttons are fists and feet.
    addEventListener('mousedown', (e) => { if (document.pointerLockElement === canvas) this.pressed.add(`Mouse${e.button}`); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.mouse[2] += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  /** What was chosen in the menu. */
  set fingers(o: TouchOptions) { this.touch.options = o; }
  /** Lets go of everything, for a menu. */
  rest() { this.touch.rest(); this.keys.clear(); this.pressed.clear(); }
  lock() { if (this.device === 'keyboard' && document.pointerLockElement !== this.canvas) void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {}); }

  private from(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(d); } }

  /** The object is reused every frame: read it, don't keep it. */
  read(dt: number, driving: boolean): Actions {
    const k = this.keys, on = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0), t = this.touch.read(dt, driving), a = this.out;
    a.moveX = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.touch.move[0];
    a.moveY = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + this.touch.move[1];
    a.lookX = this.mouse[0] * MOUSE + t.lookX * FINGER;
    a.lookY = this.mouse[1] * MOUSE + t.lookY * FINGER;
    a.zoom = this.mouse[2];
    a.run = k.has('ShiftLeft') || k.has('ShiftRight') || t.run;
    const key = (...l: string[]) => l.some((c) => this.pressed.has(c)); a.hit = key('Mouse0', 'KeyJ') || t.hit; a.kick = key('Mouse2', 'KeyK'); a.duck = key('KeyC') || t.duck;
    a.jump = this.pressed.has('Space') || t.jump;
    a.jumpHeld = k.has('Space') || t.held;
    a.use = this.pressed.has('KeyF') || this.pressed.has('Enter') || t.use;
    a.map = this.pressed.has('KeyM'); a.later = this.pressed.has('KeyT');
    a.fly = this.pressed.has('KeyV') || t.fly;
    a.sink = k.has('KeyC') || t.sink; a.view = this.pressed.has('KeyN') || t.view; a.open = this.pressed.has('KeyE') || t.open;
    this.mouse.fill(0); this.pressed.clear();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || pad.mapping !== 'standard') continue;
      const g = padActions(pad, this.pad, dt);
      if (g.moveX || g.moveY || g.lookX || g.lookY || pad.buttons.some((b) => b.pressed)) this.from('gamepad');
      a.moveX += g.moveX; a.moveY += driving && g.gas ? g.gas : g.moveY;
      a.lookX += g.lookX; a.lookY += g.lookY;
      a.run ||= g.run; a.hit ||= g.hit; a.kick ||= g.kick; a.duck ||= g.duck; a.jump ||= g.jump; a.jumpHeld ||= g.jumpHeld; a.use ||= g.use; a.map ||= g.map; a.fly ||= g.fly; a.sink ||= g.sink; a.view ||= g.view; a.open ||= g.open; a.later ||= g.later;
      break;
    }
    const l = driving ? 1 : Math.max(1, Math.hypot(a.moveX, a.moveY));
    a.moveX = Math.max(-1, Math.min(1, a.moveX / l)); a.moveY = Math.max(-1, Math.min(1, a.moveY / l));
    return a;
  }
}
