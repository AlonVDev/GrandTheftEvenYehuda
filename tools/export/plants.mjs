// White City's garden plants as raw shapes: runs its own maker (src/flora.js) without the game.
// node tools/export/plants.mjs <White City folder> -> out/export/plants_raw.json (for models.py) and data/facts/plants.json (one row per kind and colour).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const home = process.argv[2];
if (!home) { console.log('FAIL give the White City folder'); process.exit(1); }
/** Day of the year whose flowers the game shows: early May. */
const DAY = 130;
/** Leaf cards on the one coat phones use for every bush. */
const PHONE_CARDS = 34;
const text = readFileSync(`${home}/src/flora.js`, 'utf8'), stop = text.indexOf('// ---- one uniform block for all');
if (stop < 0) { console.log('FAIL src/flora.js looks different'); process.exit(1); }
const THREE = createRequire(import.meta.url)(`${home}/www/three.min.js`);
const make = (lite, cards) => new Function('THREE', 'window', 'location', text.slice(0, stop).replace(/const NC=[^;]*;/, (m) => (cards ? `const NC=${cards};` : m)).replace('const FLORA=(()=>{', '') + '\nreturn {R, SP, F, FC, PM, coat, mkBody};')(THREE, { __LITE: lite }, { search: '' });

const raw = (g) => {
  const a = (k) => Array.from(g.attributes[k]?.array ?? [], (v) => Math.round(v * 1e4) / 1e4), c = a('color'), f = a('aF'), n = c.length / 3;
  // Colours go above 1, and the fourth value says leaf (0), flower (1..2, its turn to open) or plain colour (2).
  const packed = Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => Math.sqrt(Math.min(1, Math.max(0, c[i * 3 + k]) / 6))).concat((f[i] ?? 0) / 2)).flat();
  return { p: a('position'), n: a('normal'), c: packed, ...(f.length ? { u: a('uv').map((v) => Math.min(1, Math.max(0, v))) } : {}), i: Array.from(g.index.array) };
};
const full = make(false), light = make(true), out = { full: {}, light: {} };
for (const [w, s] of [[full, 'full'], [light, 'light']]) {
  out[s].body = [2, 1, 0].map((d) => raw(w.mkBody(d)));
  for (const k in w.SP) out[s][k] = [raw(w.coat(w.SP[k]))];
  for (const k in w.PM) out[s][k] = [0, 1, 2].map((l) => raw(w.PM[k][0](l)));
}
// Phones draw every bush with one coat. Its picture corners run from 0 to 1 inside whichever cell the row names.
const few = make(true, PHONE_CARDS), coat = raw(few.coat({ c: 0, L: 0.86, up: 0.6, o: 0.6, f: [['five'], 34, 0.24, -0.1] })), [x0, y0, x1, y1] = few.F.five;
for (let i = 0; i < coat.u.length / 2; i++) {
  const u = coat.u[i * 2] * 4, v = (1 - coat.u[i * 2 + 1]) * 4;
  [coat.u[i * 2], coat.u[i * 2 + 1]] = (coat.c[i * 4 + 3] ? [(u - (few.FC.five % 4) - x0) / (x1 - x0), (v - Math.floor(few.FC.five / 4) - y0) / (y1 - y0)] : [u, v]).map((t) => Math.min(1, Math.max(0, t)));
}
out.light.any = [coat];
const open = (r) => {
  let v = 0;
  for (const d of [DAY, DAY - 365, DAY + 365]) { const [a, b, c, z] = r.s; v = Math.max(v, d < a || d > z ? 0 : d < b ? (d - a) / (b - a) : d <= c ? 1 : (z - d) / (z - c)); }
  return r.f[0] + r.f[1] + r.f[2] ? Math.max(r.mn, v) : 0;
};
const rows = full.R.map((r) => ({ kind: '', leaf: r.t, flower: r.f, share: Math.round(open(r) * 100) / 100, cell: 15 }));
for (const [k, s] of Object.entries(full.SP)) for (const i of s.r) {
  const head = s.f?.[0][0];
  Object.assign(rows[i], { kind: k, bush: s.k, cell: s.c }, head ? { head: [full.FC[head], ...full.F[head].slice(0, 4)] } : {});
}
for (const [k, m] of Object.entries(full.PM)) for (const i of m[1]) rows[i].kind = k;
mkdirSync('out/export', { recursive: true });
writeFileSync('out/export/plants_raw.json', JSON.stringify(out));
writeFileSync('data/facts/plants.json', `[\n${rows.map((r) => ' ' + JSON.stringify(r)).join(',\n')}\n]\n`);
const bad = rows.filter((r) => !r.kind).length;
console.log(`${bad ? 'FAIL' : 'PASS'} ${rows.length} rows (${bad} without a kind), ${Object.keys(out.full).length} shapes`);
process.exit(bad ? 1 : 0);
