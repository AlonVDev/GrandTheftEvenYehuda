// The whole town on the full screen, in 3D or as a flat drawing. The game stands still while it is open.
// Fingers, mouse, keys and gamepad move it; in debug mode a tap picks a place to go to
// at once, and the satellite tile it lies in, which the data map (/map) can show.
import { TAB, mapLink, tileAt, tileRing } from '../map/link.ts';
import { FlatMap } from './flatmap.ts';
import { type GestureActions, gestures } from './gestures.ts';
import type { Player } from './minimap.ts';
import { ModelMap } from './modelmap.ts';
import { type PlanDrawing, pin, square } from './plandraw.ts';
import { CHOICES, type Choice, type Settings, type Switch } from './settings.ts';
import type { Text } from './text.ts';
import type { TownModel } from './townmodel.ts';

type Place = readonly [number, number];

/** One way to show the town: it keeps where it looks and turns movements into that. Pixels are CSS pixels of the screen. */
export interface MapPage {
  x: number; y: number;
  resize(w: number, h: number, plan: PlanDrawing): void;
  steer(dt: number, x: number, y: number, turn: number, zoom: number): void;
  whole(plan: PlanDrawing): void;
  find(p: Player): void;
  drag: GestureActions['drag'];
  pinch: GestureActions['pinch'];
  zoom(by: number, px: number, py: number): void;
  /** The place in the town under a point of the screen, and the other way round. The answer is good until the next question. */
  pick(px: number, py: number): Place | null;
  place(x: number, y: number): Place | null;
  /** True when the picture is not finished and must be drawn again. */
  draw(g: CanvasRenderingContext2D, ratio: number, plan: PlanDrawing, p: Player): boolean;
}

/** Metres a pin may lie past the middle of the screen when it is set with a key. */
const STEP = 1.5;

export class BigMap {
  open = false;
  onClose: () => void = () => {};
  /** Asks for the next part of the day. */
  onTime: () => void = () => {};
  /** Debug mode: go to this place (x east, y south). */
  onTravel: (x: number, y: number) => void = () => {};
  private readonly g: CanvasRenderingContext2D;
  private readonly flat: FlatMap;
  private model: ModelMap | null = null;
  private plan: PlanDrawing | null = null;
  private player: Player | null = null;
  private pin: Place | null = null;
  /** The satellite tile under the pin: its corners. */
  private tile: Place[] = [];
  private waiting = false;
  private readonly fingers: ReturnType<typeof gestures>;

  constructor(private readonly root: HTMLElement, private readonly canvas: HTMLCanvasElement, text: Text, private readonly settings: Settings) {
    root.querySelector<HTMLAnchorElement>('.go a')!.target = TAB.map;
    this.g = canvas.getContext('2d')!;
    this.flat = new FlatMap(text);
    this.button('in', () => this.zoom(1.5)); this.button('out', () => this.zoom(1 / 1.5));
    this.button('all', () => { if (this.plan) this.page.whole(this.plan); }); this.button('me', () => { if (this.player) this.page.find(this.player); });
    this.button('close', () => this.close()); this.button('go', () => this.travel()); this.button('time', () => { this.close(); this.onTime(); });
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-switch]')) b.onclick = () => { b.blur(); this.flip(b.dataset.switch as Switch); };
    for (const s of root.querySelectorAll<HTMLSelectElement>('[data-choice]')) {
      const c = s.dataset.choice as Choice; s.append(...CHOICES[c].map((v) => { const o = document.createElement('option'); o.value = v; o.dataset.text = `${c}_${v}`; return o; }));
      s.value = settings.choice(c); s.onchange = () => { settings.pick(c, s.value); s.blur(); };
    }
    text.fill(root);
    addEventListener('resize', () => { if (this.open) this.resize(); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.close(); });
    this.fingers = gestures(canvas, {
      drag: (dx, dy, turning) => { this.page.drag(dx, dy, turning); this.redraw(); },
      pinch: (by, twist, dx, dy, px, py) => { this.page.pinch(by, twist, dx, dy, px, py); this.redraw(); },
      wheel: (by, px, py) => { this.page.zoom(by, px, py); this.redraw(); },
      tap: (px, py) => this.drop(px, py),
    });
    this.dress();
  }

  private button(id: string, does: () => void) { const b = this.root.querySelector<HTMLButtonElement>(`[data-do=${id}]`)!; b.onclick = () => { b.blur(); does(); this.redraw(); }; }
  private get page(): MapPage { return this.model && this.settings.get('big3d') ? this.model : this.flat; }

  town(plan: PlanDrawing, model: TownModel) { this.plan = plan; this.model = new ModelMap(model); this.dress(); if (this.open) { this.resize(); this.page.find(this.player!); } }

  show(player: Player) {
    this.open = true; this.player = { ...player }; this.root.hidden = false; this.fingers.clear(); this.pin = null;
    this.dress(); this.resize(); this.page.find(this.player);
  }

  close() { if (!this.open) return; this.open = false; this.root.hidden = true; document.body.classList.remove('model-map'); this.onClose(); }

  /** Keys and sticks: -1..1 each. */
  steer(dt: number, x: number, y: number, turn: number, zoom: number) { if (x || y || turn || zoom) { this.page.steer(dt, x, y, turn, zoom); this.redraw(); } }

  /** A key or button for "here": first the pin in the middle of the screen, then the way there. */
  accept() {
    if (!this.settings.get('debug')) return;
    const at = this.page.pick(innerWidth / 2, innerHeight / 2);
    if (this.pin && at && Math.hypot(this.pin[0] - at[0], this.pin[1] - at[1]) < STEP) this.travel(); else this.drop(innerWidth / 2, innerHeight / 2);
  }

  private flip(s: Switch) {
    const from = this.page, { x, y } = from;
    this.settings.flip(s);
    if (this.page !== from) { this.page.find({ ...this.player!, x, y }); }
    if (!this.settings.get('debug')) this.pin = null;
    this.dress(); this.resize();
  }

  private dress() {
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-switch]')) b.ariaPressed = String(this.settings.get(b.dataset.switch as Switch));
    const model = this.page === this.model;
    this.root.classList.toggle('model', model); document.body.classList.toggle('model-map', model && this.open);
    this.root.querySelector<HTMLElement>('.go')!.hidden = !this.pin;
    this.root.querySelector<HTMLElement>('.how')!.hidden = !this.settings.get('debug') || !!this.pin;
  }

  private drop(px: number, py: number) {
    if (!this.settings.get('debug')) return;
    const at = this.page.pick(px, py);
    this.pin = at && [at[0], at[1]];
    if (at) {
      const tile = tileAt(at[0], -at[1]);
      this.tile = tileRing(tile).map(([x, y]) => [x, -y]); this.root.querySelector<HTMLAnchorElement>('.go a')!.href = mapLink(import.meta.env.BASE_URL, tile);
    }
    this.dress(); this.redraw();
  }
  private travel() { const to = this.pin; if (to) { this.close(); this.onTravel(to[0], to[1]); } }

  private zoom(by: number) { this.page.zoom(by, innerWidth / 2, innerHeight / 2); this.redraw(); }

  private resize() {
    const r = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight;
    this.canvas.width = w * r; this.canvas.height = h * r;
    if (this.plan) { this.flat.resize(w, h, this.plan); this.model?.resize(w, h, this.plan); }
    this.redraw();
  }

  private redraw() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => { this.waiting = false; if (this.open && this.draw()) this.redraw(); });
  }

  private draw(): boolean {
    const r = Math.min(2, devicePixelRatio);
    if (!this.plan) return false; // the empty map keeps its land colour
    const more = this.page.draw(this.g, r, this.plan, this.player!);
    if (this.pin) {
      const corners = this.tile.flatMap(([x, y]) => { const c = this.page.place(x, y); return c ? [[c[0], c[1]] as const] : []; });
      if (corners.length === 4) square(this.g, corners);
      const at = this.page.place(this.pin[0], this.pin[1]);
      if (at) pin(this.g, at[0], at[1]);
    }
    return more;
  }
}
