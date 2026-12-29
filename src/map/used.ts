// "Images and data the map is made from": closed until somebody opens it, and nothing of it is fetched before that.
// The lists and shapes come from tools/map_sources.py.
import type { Lang } from '../ui/text.ts';
import { USED_TEXT, type UsedKey } from '../ui/text.used.ts';
import type { PhotoRecord } from '../world/schema.gen.ts';
import { type Block, type Box, blocks, load, meets, type PackedLayer } from './data.ts';
import listsUrl from './data/used.json?url';
import type { View } from './view.ts';

interface DataFile { id: UsedKey; whose: 'wc' | 'gey' | 'fix'; path: string; count: number; drawn: boolean }
interface Source { name: string; link: string | null; licence: string; licenceLink: string | null; date: string }
interface Lists { files: DataFile[]; spots: { id: UsedKey; count: number }[]; photos: PhotoRecord[]; sources: Source[] }
type Shape = PackedLayer | { kind: 'picture'; box: Box; items: string };
interface Drawn { colour: string; box?: Box; image?: HTMLImageElement; kind?: PackedLayer['kind']; blocks: Block[] }

const SHAPES = import.meta.glob<string>('./data/used/*.json', { query: '?url', import: 'default', eager: true });
const REPO = 'https://github.com/AlonVDev/GrandTheftEvenYehuda/blob/main/';
/** Sizes in screen pixels, but a dot is never smaller than a metre and a half. */
const DOT = 3, DOT_METRES = 1.5, PIN = 7, NEAR_PIN = 18, PICKED = '#ffffff', PIN_COLOUR = '#ff4f8b';
/** Golden angle: colours next to each other in the list are far apart. */
const colour = (i: number) => `hsl(${Math.round(i * 137.5) % 360} 85% 62%)`;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, ...inside: (Node | string)[]) => { const e = document.createElement(tag); e.append(...inside); return e; };
/** Links in the data were typed by somebody: only web addresses become links. */
const link = (to: string, text = '') => Object.assign(make('a', text), { target: '_blank', rel: 'noreferrer', ...(/^https?:\/\//.test(to) ? { href: to } : {}) });

export class Used {
  private readonly shown = new Map<string, Drawn | null>();
  private readonly texts: [HTMLElement, () => string][] = [];
  private readonly rows = new Map<string, HTMLElement>();
  private photos: PhotoRecord[] = [];
  private picked = '';
  private pins = true;
  private asked = false;

  constructor(private readonly view: View, private readonly box: HTMLDetailsElement, private readonly lang: () => Lang) {
    view.over.push((ctx, seen, px) => { if (box.open) this.draw(ctx, seen, px); });
    box.ontoggle = () => { if (box.open && !this.asked) void this.open(); view.redraw(); };
    this.write();
  }

  write() {
    this.box.querySelector('summary')!.textContent = this.say('used');
    for (const [e, text] of this.texts) e.textContent = text();
  }

  /** A tap close to a photo's pin picks that photo; false when there is none. */
  tap(px: number, py: number): boolean {
    if (!this.box.open || !this.pins) return false;
    const away = (p: PhotoRecord) => { const [x, y] = this.view.toScreen(p.at[0], p.at[1]); return Math.hypot(x - px, y - py); };
    const near = this.photos.filter((p) => away(p) < NEAR_PIN).sort((a, b) => away(a) - away(b))[0];
    if (!near) return false;
    this.pick(near);
    const row = this.rows.get(near.id)!;
    row.closest('details')!.open = true;
    row.scrollIntoView({ block: 'nearest' });
    return true;
  }

  private say(k: UsedKey, ...values: string[]) { return values.reduce((s, v, i) => s.replace(`{${i}}`, v), USED_TEXT[this.lang()][k]); }

  private text<K extends keyof HTMLElementTagNameMap>(tag: K, text: () => string) {
    const e = make(tag, text());
    this.texts.push([e, text]);
    return e;
  }

  private async open() {
    this.asked = true;
    const wait = make('p', this.say('loading')), body = make('div');
    this.box.append(wait);
    try {
      const lists = await load<Lists>(listsUrl, 'files');
      this.photos = lists.photos;
      body.append(this.images(lists), this.files(lists), this.sources(lists));
      wait.replaceWith(body);
      this.box.scrollIntoView({ block: 'start' });
      this.view.redraw();
    } catch (e) {
      console.error(e);
      this.asked = false;
      wait.textContent = this.say('broken');
      this.box.addEventListener('toggle', () => wait.remove(), { once: true });
    }
  }

  private part(title: UsedKey, count: () => string, ...inside: HTMLElement[]) {
    return make('details', make('summary', this.text('span', () => this.say(title)), ' ', this.text('small', count)), ...inside);
  }

  private images({ spots, photos }: Lists) {
    const saved = this.view.photos.rows.join('').replaceAll('0', '').length;
    const part = this.part('images', () => '', this.text('p', () => this.say('aerial', this.number(saved))));
    if (photos.length) {
      const row = this.row('places', PIN_COLOUR, photos.length), box = row.querySelector('input')!;
      box.checked = true;
      box.onchange = () => { this.pins = box.checked; this.view.redraw(); };
      part.append(row, make('ul', ...photos.map((p) => this.photo(p))));
      part.querySelector('ul')!.className = 'photos';
    } else part.append(this.text('h3', () => this.say('places')), this.text('p', () => this.say('no_places')));
    part.append(this.text('h3', () => this.say('street_title')), this.text('p', () => this.say('street')), ...spots.map((s, i) => this.shape(s.id, colour(i * 3 + 1), s.count)));
    part.open = true;
    return part;
  }

  private photo(p: PhotoRecord) {
    const name = make('button'), row = make('li', name);
    if (!p.title) this.texts.push([name, () => this.say('untitled')]);
    name.dir = 'auto';
    name.textContent = p.title || this.say('untitled');
    name.onclick = () => { this.pick(p); this.view.goTo(p.at[0], p.at[1]); };
    if (p.copy) { const img = make('img'); Object.assign(img, { loading: 'lazy', alt: '', src: `${import.meta.env.BASE_URL}map/found/${p.copy.split('/').map(encodeURIComponent).join('/')}` }); row.prepend(img); }
    const known = (s: string) => (s === 'unknown' ? this.say('unknown') : s), licence = () => this.say('licence', known(p.licence));
    const licenceLine = p.licenceLink ? link(p.licenceLink) : make('span'), original = p.page ? link(p.page) : null;
    this.texts.push([licenceLine, licence]);
    licenceLine.textContent = licence();
    if (original) { this.texts.push([original, () => this.say('original')]); original.textContent = this.say('original'); }
    row.append(...[this.text('span', () => this.say('by', known(p.author))), licenceLine, p.taken && this.text('span', () => this.say('taken', p.taken!)), this.text('span', () => this.say(p.sure)), original].filter((e) => e instanceof HTMLElement));
    this.rows.set(p.id, row);
    return row;
  }

  private pick(p: PhotoRecord) {
    this.rows.get(this.picked)?.classList.remove('picked');
    this.picked = p.id;
    this.rows.get(p.id)!.classList.add('picked');
    this.view.redraw();
  }

  private files({ files }: Lists) {
    const part = this.part('files', () => this.number(files.length), this.text('p', () => this.say('files_note')));
    for (const whose of ['wc', 'gey', 'fix'] as const) {
      part.append(this.text('h3', () => this.say(whose)));
      files.forEach((f, i) => {
        if (f.whose !== whose) return;
        const to = link(REPO + f.path, '↗');
        const name = () => `${this.say('file')}: ${f.path}`;
        to.title = to.ariaLabel = name();
        const row = make('div', f.drawn ? this.shape(f.id, colour(i), f.count) : this.row(f.id, '', f.count), to);
        row.className = 'file';
        part.append(row);
      });
    }
    return part;
  }

  private sources({ sources }: Lists) {
    const list = make('ul', ...sources.map((s) => make('li', s.link ? link(s.link, s.name) : make('b', s.name), s.licenceLink ? link(s.licenceLink, s.licence) : make('span', s.licence), make('span', s.date))));
    list.dir = 'ltr';
    list.className = 'sources';
    return this.part('sources', () => this.number(sources.length), this.text('p', () => this.say('sources_note')), list);
  }

  /** Name and count; with a colour also a switch. */
  private row(id: UsedKey, chipColour: string, count: number) {
    const row = make(chipColour ? 'label' : 'p', this.text('span', () => this.say(id)), this.text('b', () => this.number(count)));
    if (!chipColour) return row;
    const chip = make('i'), box = make('input');
    chip.style.background = chipColour;
    box.type = 'checkbox'; box.name = `used_${id}`;
    row.prepend(box, chip);
    return row;
  }

  /** A row that draws its file on the map; the file is fetched the first time. */
  private shape(id: UsedKey, fill: string, count: number) {
    const row = this.row(id, fill, count), box = row.querySelector('input')!;
    let ready: Drawn | null = null;
    box.onchange = async () => {
      if (!box.checked) { this.shown.delete(id); this.view.redraw(); return; }
      this.shown.set(id, ready);
      try {
        ready ??= await this.shapeOf(id, fill);
        if (box.checked) this.shown.set(id, ready);
        this.view.redraw();
      } catch (e) {
        console.error(e);
        box.checked = false;
        this.shown.delete(id);
        const note = make('small', this.say('broken'));
        row.append(note);
        setTimeout(() => note.remove(), 4000);
      }
    };
    return row;
  }

  private async shapeOf(id: string, fill: string): Promise<Drawn> {
    const shape = await load<Shape>(SHAPES[`./data/used/${id}.json`], 'items');
    if (shape.kind !== 'picture') return { colour: fill, kind: shape.kind, blocks: blocks(shape) };
    const image = new Image();
    image.src = shape.items;
    await image.decode();
    return { colour: fill, box: shape.box, image, blocks: [] };
  }

  private number(n: number) { return n.toLocaleString(this.lang()); }

  /** ctx is in map metres, y north; px is the size of a screen pixel. */
  private draw(ctx: CanvasRenderingContext2D, seen: Box, px: number) {
    const r = Math.max(DOT * px, DOT_METRES);
    ctx.save();
    ctx.lineJoin = 'round';
    for (const d of this.shown.values()) {
      if (d?.image) this.drawImage(ctx, d.image, d.box!);
    }
    for (const d of this.shown.values()) {
      if (!d) continue;
      ctx.fillStyle = ctx.strokeStyle = d.colour; ctx.lineWidth = 1.4 * px;
      for (const b of d.blocks) {
        if (!meets(b.box, seen)) continue;
        if (d.kind === 'dot') for (let i = 0; i < b.dots.length; i += 2) ctx.fillRect(b.dots[i] - r / 2, b.dots[i + 1] - r / 2, r, r);
        else ctx.stroke(b.path);
        if (d.kind === 'area') { ctx.globalAlpha = 0.35; ctx.fill(b.path, 'evenodd'); ctx.globalAlpha = 1; }
      }
    }
    if (this.pins) for (const p of this.photos) this.drawPin(ctx, p, px * (p.id === this.picked ? 1.5 : 1));
    ctx.restore();
  }

  private drawImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, [x0, y0, x1, y1]: Box) {
    ctx.save();
    ctx.translate(x0, y1); ctx.scale(1, -1);
    ctx.globalAlpha = 0.8;
    ctx.drawImage(image, 0, 0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  /** A dot where the photo was taken, with a line the way it looks. */
  private drawPin(ctx: CanvasRenderingContext2D, { at: [x, y], heading, id }: PhotoRecord, px: number) {
    ctx.fillStyle = PIN_COLOUR; ctx.strokeStyle = PICKED; ctx.lineWidth = (id === this.picked ? 3 : 2) * px;
    ctx.beginPath();
    if (typeof heading === 'number') { const a = (heading * Math.PI) / 180; ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * PIN * 2.6 * px, y + Math.cos(a) * PIN * 2.6 * px); ctx.stroke(); ctx.beginPath(); }
    ctx.arc(x, y, PIN * px, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}
