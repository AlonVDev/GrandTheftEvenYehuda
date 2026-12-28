// The data map page (/map): the play area, which satellite photos are saved, and the map data.
// The photos come from public/map/photos/. Without that folder the page shows blue squares.
import { CREDITS, type Lang } from '../ui/text.ts';
import { MAP_TEXT, type MapKey } from '../ui/text.map.ts';
import { type GameSquares, type Photos, type Town, load } from './data.ts';
import photosUrl from './data/photos.json?url';
import townUrl from './data/town.json?url';
import { lonLatToTile, toLonLat } from './geo.ts';
import { listen } from './input.ts';
import { streetFrame, streetLink } from './street.ts';
import { Used } from './used.ts';
import { COLOUR, RANK, TURN, View } from './view.ts';

/** Photos a night, as in tools/govmap_aerial.py. */
const NIGHT = 1500;
const LANG_KEY = 'gtey-lang';
const COUNTED = ['buildings', 'plots', 'walls', 'trees', 'crossings', 'objects'] as const;
const SWITCHES: MapKey[] = ['rank', 'photos', 'queue', 'squares', 'buildings', 'measured', 'streets', 'sidewalks', 'plots', 'walls', 'trees', 'crossings', 'objects'];
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const make = (tag: string, text = '') => Object.assign(document.createElement(tag), { textContent: text });

let lang: Lang = (new URLSearchParams(location.search).get('lang') ?? localStorage.getItem(LANG_KEY)) === 'en' ? 'en' : 'he';
let used: Used | null = null;
let view: View | null = null, point: [number, number] | null = null;
const say = (k: MapKey, ...values: string[]) => values.reduce((s, v, i) => s.replace(`{${i}}`, v), MAP_TEXT[lang][k]);
const number = (n: number) => n.toLocaleString(lang);

function write() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.title = say('title');
  for (const e of document.querySelectorAll<HTMLElement>('[data-text]')) e.textContent = say(e.dataset.text as MapKey);
  for (const e of document.querySelectorAll<HTMLElement>('[data-label]')) { e.ariaLabel = say(e.dataset.label as MapKey); e.title = e.id === 'map' ? '' : e.ariaLabel; }
  used?.write();
  if (!view) return;
  const { rows, newest } = view.photos, all = rows.length * rows[0].length, saved = rows.join('').replaceAll('0', '').length;
  el('saved').textContent = say('saved', number(saved), number(all));
  el('bar').style.width = `${(saved / all) * 100}%`;
  el('newest').textContent = newest ? say('newest', new Date(newest).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { timeZone: 'UTC' })) : '';
  view.town.queue.groups.forEach((_, g) => { el(`left${g}`).textContent = number(view!.waiting.left[g]); });
  view.town.rank.groups.forEach((_, g) => { el(`rank${g}`).textContent = number(view!.ranking.left[g]); });
  el('rank4').textContent = number(view.ranking.finished);
  facts(view);
}

function facts(v: View) {
  el('picked').hidden = !point;
  el('tip').hidden = !!point;
  if (!point) return;
  const { photo, square } = v.picked, [lon, lat] = toLonLat(...point), { zoom, x0, y0, rows } = v.photos;
  street(lat, lon);
  const lines: [string, string][] = [[say('photo'), say(!photo ? 'photo_outside' : rows[photo[1]][photo[0]] === '1' ? 'photo_yes' : 'photo_no')]];
  if (photo) lines.push([say('photo_name'), `${zoom}/${x0 + photo[0]}/${y0 + photo[1]}.jpg`]);
  const at = photo ? photo[1] * rows[0].length + photo[0] : -1, place = photo ? v.waiting.place[at] : -1;
  if (place >= 0) {
    const nights = Math.floor(place / NIGHT) + 1, all = v.waiting.left.reduce((a, b) => a + b, 0);
    lines.push([say('priority'), say(v.town.queue.groups[v.waiting.group[at]])], [say('turn'), say(nights === 1 ? 'turn_next' : 'turn_at', number(place + 1), number(all), number(nights))]);
  }
  const r = v.ranking, total = r.left.reduce((a, b) => a + b, 0);
  if (at >= 0 && r.group[at] >= 0) lines.push([say('rank_place'), r.done[at] ? say('rank_done') : r.place[at] < 0 ? say('rank_later') : say('rank_at', number(r.place[at] + 1), number(total))], [say('rank_why'), say(v.town.rank.groups[r.group[at]])]);
  if (photo) for (const id of COUNTED) { const n = v.count(id); if (n) lines.push([say(id), number(n)]); }
  if (square) lines.push([say('square'), `${say(v.squares!.tiles.some(([i, j]) => i === square[0] && j === square[1]) ? 'square_yes' : 'square_no')} (${square.join(', ')})`]);
  lines.push([say('place'), `${lat.toFixed(5)}, ${lon.toFixed(5)}`]);
  el('facts').replaceChildren(...lines.flatMap(([k, t]) => [make('dt', k), Object.assign(make('dd', t), { dir: 'auto' })]));
}

/** Google's own Street View of the picked place: in the page when the site has a key, and always as a link. */
function street(lat: number, lon: number) {
  const frame = el<HTMLIFrameElement>('street'), src = streetFrame(import.meta.env.VITE_GOOGLE_EMBED_KEY, lat, lon, lang);
  frame.hidden = !src;
  if (src && frame.src !== src) frame.src = src;
  el<HTMLAnchorElement>('street_link').href = streetLink(lat, lon);
}

function pick(v: View, px: number, py: number) {
  point = v.toMap(px, py);
  const { x0, y0, zoom, rows } = v.photos, [tx, ty] = lonLatToTile(...toLonLat(...point), zoom), i = Math.floor(tx) - x0, j = Math.floor(ty) - y0;
  const size = v.squares?.size;
  v.picked = { photo: rows[j]?.[i] ? [i, j] : null, square: size ? [Math.floor(point[0] / size), Math.floor(point[1] / size)] : null };
  fold(true);
  facts(v);
  el('panel').scrollTop = 0;
  const p = el('panel').getBoundingClientRect();
  if (p.top > 60 && py > p.top) v.move(0, p.top / 2 - py); // a phone's panel covers the bottom: bring the square above it
  v.redraw();
}

function fold(open: boolean) { el('panel').classList.toggle('folded', !open); el('fold').ariaExpanded = String(open); }

function switches(v: View) {
  for (const id of SWITCHES) {
    const label = make('label'), box = document.createElement('input'), chip = make('i'), name = make('span');
    box.type = 'checkbox'; box.checked = v.on.has(id); box.name = id;
    box.onchange = () => { if (box.checked) v.on.add(id); else v.on.delete(id); v.redraw(); };
    chip.style.background = COLOUR[id]; name.dataset.text = id;
    const parts = id === 'queue' ? legend(v.town.queue.groups, TURN, 'left') : id === 'rank' ? legend([...v.town.rank.groups, 'rank_done'], RANK, 'rank') : null;
    label.append(box, ...(parts ? [name] : [chip, name]));
    el('layers').append(label);
    if (parts) el('layers').append(parts);
  }
}

/** The colours of a list of photo groups, and room for how many there are of each. */
function legend(groups: MapKey[], colours: string[], id: string) {
  const list = make('ul');
  list.append(...groups.map((g, i) => {
    const row = make('li'), chip = make('i'), name = make('span'), left = make('b');
    chip.style.background = colours[i]; name.dataset.text = g; left.id = id + i;
    row.append(chip, name, left);
    return row;
  }));
  return list;
}

/** What the panel covers now. */
function cover(v: View) {
  const p = el('panel').getBoundingClientRect(), beside = p.width < innerWidth * 0.6;
  v.cover = { left: beside && p.left < innerWidth / 2 ? p.right : 0, right: beside && p.left >= innerWidth / 2 ? innerWidth - p.left : 0, bottom: beside ? 0 : innerHeight - p.top };
}

function fit(v: View) { cover(v); v.fit(); }

el('credits').replaceChildren(...['Satellite photo coverage: aerial photo by the Survey of Israel / GovMap.', ...CREDITS.slice(0, 2), CREDITS[4]].map((c) => make('p', c)));
el('fold').onclick = () => fold(el('panel').classList.contains('folded'));
el('lang').onclick = () => { lang = lang === 'he' ? 'en' : 'he'; localStorage.setItem(LANG_KEY, lang); write(); if (view) fit(view); };
fold(!matchMedia('(max-width: 640px)').matches);
write();
try {
  const [town, photos] = await Promise.all([load<Town>(townUrl, 'layers'), load<Photos>(photosUrl, 'rows')]);
  const v = (view = new View(el<HTMLCanvasElement>('map'), town, photos));
  switches(v);
  used = new Used(v, el<HTMLDetailsElement>('used'), () => lang);
  el('used').hidden = false;
  write();
  fit(v);
  listen(v, (x, y) => { if (!used?.tap(x, y)) pick(v, x, y); });
  el('in').onclick = () => v.zoom(1.6);
  el('out').onclick = () => v.zoom(1 / 1.6);
  el('fit').onclick = () => fit(v);
  addEventListener('resize', () => v.redraw());
  new ResizeObserver(() => cover(v)).observe(el('panel'));
  // The game's own list of squares, so this page is right as soon as the game is published.
  v.squares = await load<GameSquares>(`${import.meta.env.BASE_URL}world/index.json`, 'tiles');
  v.redraw();
} catch (e) {
  console.error(e);
  el('failed').textContent = say('failed');
  el('failed').hidden = false;
}
