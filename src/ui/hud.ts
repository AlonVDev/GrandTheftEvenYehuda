// Start screen, hints, touch buttons and the frame counter (?fps). Plain HTML over the canvas.
import type { Device } from '../input/input.ts';
import type { TouchParts } from '../input/touch.ts';
import type { Plan } from '../world/query.ts';
import { BigMap } from './bigmap.ts';
import { icon, type Icon } from './icons.ts';
import { Menu } from './menu.ts';
import { MiniMap, type Player } from './minimap.ts';
import { PlanDrawing } from './plandraw.ts';
import { Settings } from './settings.ts';
import { Till } from './till.ts';
import { CREDITS, Text, type TextKey } from './text.ts';
import type { TownModel } from './townmodel.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** A part of a car that can be opened from here. */
export type Part = Extract<TextKey, `part_${string}`> extends `part_${infer P}` ? P : never;

export class Hud {
  readonly text = new Text();
  readonly touch: TouchParts = {
    root: el('touch'), stick: el('stick'), knob: el('knob'),
    buttons: { jump: el('jump'), hit: el('hit'), duck: el('duck'), use: el('use'), fly: el('fly'), sink: el('sink'), view: el('seat'), open: el('part'), gas: el('gas'), brake: el('brake'), left: el('left'), right: el('right') },
  };
  readonly settings = new Settings();
  /** The two maps; their pictures come once the town is standing. */
  readonly map = new BigMap(el('map'), el('map').querySelector('canvas')!, this.text, this.settings);
  readonly menu = new Menu(this.text, this.settings);
  onPlay: () => void = () => {};
  onMap: () => void = () => {};
  private mini: MiniMap | null = null;
  private device: Device = 'keyboard';
  private driving = false;
  private flying = false;
  private near = false;
  private part: Part | 'buy' | null = null;
  readonly till = new Till(this.text);
  private opened = false;
  private helpUntil = 0;
  private shown = '';
  private readonly frames: number[] = [];
  private readonly counter = new URLSearchParams(location.search).has('fps');
  private next = 0;

  constructor() {
    el('credit-list').replaceChildren(...CREDITS.map((c) => Object.assign(document.createElement('p'), { textContent: c, dir: 'ltr' })));
    el('lang').onclick = () => this.text.toggle();
    el('credits-open').onclick = () => (el('credits').hidden = false);
    el('credits-close').onclick = () => (el('credits').hidden = true);
    el('play').onclick = () => this.onPlay();
    el('mini').onclick = () => { el('mini').blur(); this.onMap(); };
    el('menu-map').onclick = () => { this.menu.close(); this.onMap(); };
    for (const [id, sign] of [['menu-open', 'menu'], ['seat', 'view'], ['sink', 'down'], ['gas', 'gas'], ['brake', 'brake'], ['left', 'left'], ['right', 'right']] as const) el(id).innerHTML = icon(sign);
    this.hand();
    this.text.onChange = () => this.refresh();
    el('fps').hidden = !this.counter;
  }

  /** The stick's side and the way of steering, as chosen in the menu. */
  hand() { const t = el('touch'); t.classList.toggle('lefty', this.settings.choice('hand') === 'right'); t.classList.toggle('arrows', this.settings.choice('steer') === 'arrows'); this.refresh(); }

  town(plan: Plan, model: TownModel) { const d = new PlanDrawing(plan); this.map.town(d, model); this.mini = new MiniMap(el('mini').querySelector('canvas')!, d, model, this.settings); }
  travelling(on: boolean) { el('travel').hidden = !on; }
  /** Show the short help again, for example after debug mode was switched. */
  help() { this.helpUntil = performance.now() + 9000; this.refresh(); }
  where(p: Player) { this.mini?.update(p); }
  progress(share: number) { el('bar').style.scale = `${share} 1`; }
  ready() { el('loading').hidden = true; el<HTMLButtonElement>('play').disabled = false; el('play').hidden = false; }
  fail(key: TextKey) { el('loading').hidden = false; el('loading-text').dataset.text = key; el('loading-text').textContent = this.text.get(key); }
  start() { el('start').hidden = true; el('hud').hidden = false; this.helpUntil = performance.now() + 14000; this.refresh(); }

  setDevice(d: Device) { this.device = d; el('touch').hidden = d !== 'touch'; el('hud').classList.toggle('touch', d === 'touch'); this.refresh(); }

  /** Called every frame; touches the page only when something changed. */
  update(driving: boolean, flying: boolean, nearCar: boolean, part: Part | 'buy' | null, opened: boolean, speed: number, atEdge: boolean) {
    if (driving !== this.driving || flying !== this.flying || nearCar !== this.near || part !== this.part || opened !== this.opened) {
      const other = driving !== this.driving || flying !== this.flying;
      this.driving = driving; this.flying = flying; this.near = nearCar; this.part = part; this.opened = opened; if (other) this.help(); else this.refresh();
    }
    const state = `${driving ? Math.round(Math.abs(speed) * 3.6) : ''}|${atEdge}|${performance.now() < this.helpUntil}`;
    if (state === this.shown) return;
    this.shown = state;
    el('speed').hidden = !driving;
    el('speed-value').textContent = String(Math.round(Math.abs(speed) * 3.6));
    el('edge').hidden = !atEdge;
    el('help').hidden = performance.now() >= this.helpUntil;
  }

  private refresh() {
    const t = this.text, debug = this.settings.get('debug');
    el('help').textContent = t.get(`${this.flying ? 'fly' : debug ? 'debug' : this.driving ? 'drive' : 'help'}_${this.device}`);
    const sign = (id: string, name: Icon, words: TextKey | null, label = false) => { const b = el(id); b.innerHTML = icon(name); if (words) { b.ariaLabel = t.get(words); if (label) b.append(Object.assign(document.createElement('span'), { textContent: t.get(words) })); } };
    const act = this.flying ? 'up' : this.driving ? 'handbrake' : 'jump'; sign('jump', act, act);
    sign('hit', 'fist', 'hit'); sign('duck', 'duck', 'duck');
    el('touch').dataset.mode = this.flying ? 'fly' : this.driving ? 'drive' : 'walk'; el('stick').hidden = this.driving && this.settings.choice('steer') === 'arrows';
    el('fly').hidden = !debug; sign('fly', this.flying ? 'down' : 'fly', this.flying ? 'land' : 'fly'); el('sink').hidden = !this.flying;
    el('seat').hidden = this.flying;
    sign('use', this.driving ? 'leave' : 'car', this.driving ? 'leave' : 'enter', !this.driving);
    el('use').hidden = !this.driving && !this.near;
    const key = this.device === 'gamepad' ? 'Y' : 'F';
    const part = this.part === 'buy' ? t.get('buy') : this.part && `${t.get(this.opened ? 'shut' : 'open')}: ${t.get(`part_${this.part}`)}`, open = part && !(this.driving && !this.opened);
    el('part').hidden = !part;
    if (part) { el('part').innerHTML = icon(this.part === 'buy' ? 'bag' : this.driving ? 'box' : 'door'); el('part').ariaLabel = part; if (!this.driving) el('part').append(Object.assign(document.createElement('span'), { textContent: part })); }
    el('hint').hidden = this.device === 'touch' || !(open || (this.near && !this.driving));
    el('hint').textContent = [this.near && !this.driving && `${key} · ${t.get('enter')}`, open && `${this.device === 'gamepad' ? 'X' : 'E'} · ${part}`].filter(Boolean).join('\n');
  }

  /** Frame counter: now, average and the slowest 1 % of the last five minutes. */
  frame(ms: number) {
    if (!this.counter) return;
    this.frames.push(ms);
    if (this.frames.length > 18000) this.frames.shift();
    const now = performance.now();
    if (now < this.next) return;
    this.next = now + 1000;
    const recent = this.frames.slice(-40), mean = (l: number[]) => 1000 / (l.reduce((a, b) => a + b, 0) / l.length);
    const slow = [...this.frames].sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(this.frames.length / 100)));
    const minutes = this.frames.reduce((a, b) => a + b, 0) / 60000;
    el('fps').textContent = `${this.text.get('fps_now')} ${mean(recent).toFixed(0)} · ${this.text.get('fps_mean')} ${mean(this.frames).toFixed(0)} · ${this.text.get('fps_low')} ${mean(slow).toFixed(0)} · ${minutes.toFixed(1)}′`;
  }
}
