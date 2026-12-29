// The search of the /map page: streets from the game's own drawn map, houses and places from the plates and signs of its tiles.
/** Written by tools/map_page.py from the finished tiles. homes: per street [number, x, y]. */
export interface FindData { homes: Record<string, [number: string, x: number, y: number][]>; places: { name: string; sub: string; category: string; x: number; y: number }[] }
/** line: x, y pairs in map metres, y north. */
export interface Street { name: string; lines: number[][] }
export interface Hit { kind: 'place' | 'street' | 'house' | 'spot'; title: string; sub: string; at: [number, number]; lines?: number[][] }

const MOST = 8, HOUSES = 5;

/** The same for every way people write a name: no quotes or hyphens, one vav or yod instead of two, no "street" in front. */
export function normal(s: string): string {
  return s.toLowerCase().replace(/["'`´’‘“”״׳.,]/g, '').replace(/[-–־/·]/g, ' ').replace(/וו/g, 'ו').replace(/יי/g, 'י').replace(/\s+/g, ' ').trim()
    .replace(/^(רחוב|רח|street) (?=.)/, '').replace(/(?<=.) (street|st)$/, '');
}

/** How well a name fits what was typed; smaller is better, null is not at all. */
function fit(name: string, typed: string): number | null {
  if (name === typed) return 0;
  if (name.startsWith(typed)) return 1;
  const words = name.split(' ');
  if (typed.split(' ').every((t) => words.some((w) => w.startsWith(t)))) return 2;
  return typed.length > 1 && name.includes(typed) ? 3 : null;
}

/** Letters to change, add or drop to get from one word to the other. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

/** The things whose words fit, best first; only when none does, the ones a letter or two away. */
function best<T>(all: T[], typed: string, words: (t: T) => string[]): { it: T; score: number }[] {
  const scored = all.flatMap((it) => {
    const s = words(it).map((w, i) => { const f = fit(w, typed); return f === null ? null : f + i * 4; }).filter((f) => f !== null);
    return s.length ? [{ it, score: Math.min(...s) }] : [];
  });
  const slips = typed.length >= 7 ? 2 : typed.length >= 4 ? 1 : 0;
  const near = scored.length || !slips ? scored : all.map((it) => ({ it, score: 10 + apart(words(it)[0], typed) })).filter((s) => s.score <= 10 + slips);
  return near.sort((a, b) => a.score - b.score || words(a.it)[0].length - words(b.it)[0].length);
}

/** The point of a street nearest to the middle of all of it. */
function middle(lines: number[][]): [number, number] {
  const all = lines.flat(), n = all.length / 2, sum = [0, 0];
  all.forEach((v, i) => { sum[i % 2] += v / n; });
  let best: [number, number] = [all[0], all[1]], least = Infinity;
  for (let i = 0; i < all.length; i += 2) { const d = Math.hypot(all[i] - sum[0], all[i + 1] - sum[1]); if (d < least) { least = d; best = [all[i], all[i + 1]]; } }
  return best;
}

export class Finder {
  private readonly streets: { key: string; street: Street }[];
  private readonly homes: { key: string; street: string; list: [string, number, number][] }[];
  private readonly places: { words: string[]; hit: Hit; category: string }[];

  /** categories: every word a kind of place can be found by, in both languages. */
  constructor(data: FindData, streets: Street[], categories: Record<string, string[]>) {
    this.streets = streets.map((street) => ({ key: normal(street.name), street }));
    this.homes = Object.entries(data.homes).map(([street, list]) => ({ key: normal(street), street, list }));
    this.places = data.places.map((p) => ({ words: [p.name, p.sub, ...(categories[p.category] ?? [])].map(normal).filter((w, i) => w || !i), category: p.category, hit: { kind: 'place', title: p.name, sub: p.sub, at: [p.x, p.y] } }));
  }

  /** word: how to say a kind of place and a street in the language of the page. */
  find(text: string, word: (category: string) => string): Hit[] {
    const typed = normal(text);
    if (!typed) return [];
    const [, before, number, after] = typed.match(/^(\D*?)\s*(\d+\s?[א-ת]?)(?:\s+(\D+))?$/) ?? [], street = before || after;
    if (number && street) return this.houses(normal(street), number.replace(' ', ''), word('house'));
    const places = best(this.places, typed, (p) => p.words).map(({ it, score }) => ({ score, hit: { ...it.hit, sub: it.hit.sub || word(it.category) } }));
    const streets = best(this.streets, typed, (s) => [s.key]).map(({ it, score }) => ({ score, hit: { kind: 'street' as const, title: it.street.name, sub: word('street'), at: middle(it.street.lines), lines: it.street.lines } }));
    // A slip of the finger only counts when nothing at all fits what was typed.
    const all = [...streets, ...places], sure = all.some((h) => h.score < 10);
    return all.filter((h) => !sure || h.score < 10).sort((a, b) => a.score - b.score).slice(0, MOST).map((h) => h.hit);
  }

  private houses(street: string, number: string, word: string): Hit[] {
    const value = parseInt(number, 10), far = (n: string) => (n === number ? -2 : n.startsWith(number) ? -1 : Math.abs(parseInt(n, 10) - value));
    return best(this.homes, street, (h) => [h.key]).slice(0, 3)
      .flatMap(({ it }) => [...it.list].sort((a, b) => far(a[0]) - far(b[0])).slice(0, HOUSES).map((h) => ({ h, street: it.street })))
      .sort((a, b) => Number(b.h[0] === number) - Number(a.h[0] === number)).slice(0, MOST)
      .map(({ h: [n, x, y], street: name }) => ({ kind: 'house', title: `${name} ${n}`, sub: word, at: [x, y] }));
  }
}
