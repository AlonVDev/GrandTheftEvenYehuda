// Dated copies of the old maps' data, in our frame. Reads two reference checkouts, never changes them:
//   node tools/export/old_data.mjs <white-city at 491586d> <GrandEvenYehuda at acd86b3>
// Writes data/in/wc/{streets,landuse,marks,ground_classes,photo_spots}.json and data/in/gey/*.json.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const [wc, gey] = process.argv.slice(2);
if (!wc || !gey) { console.error('usage: old_data.mjs <white-city> <GrandEvenYehuda>'); process.exit(1); }
const load = (file, name) => new Function(`${readFileSync(`${wc}/src/ext/${file}`, 'utf8')};return ${name}`)();
const save = (path, o) => { const s = JSON.stringify(o); writeFileSync(path, s); console.log(`PASS ${path} ${(s.length / 1e6).toFixed(2)} MB`); };

const D = load('eydata.js', 'EYD'), [bx, , bz] = D.box;
const r2 = (v) => Math.round(v * 100) / 100;
/** White City's raw box coordinates (before its map shift) to ours. */
const pt = (x, z) => [r2(x - 3400 + 120.6), r2(-(z + 750) - 22.2)];
const dec = (r) => { const o = []; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; o.push(pt(bx + x / 10, bz + z / 10)); } return o; };
const polys = (a) => a.map((p) => p.map(dec));

const EYSTR = load('eystreet.js', 'EYSTR'), STYLE = ['', 'cream', 'yellow', 'dusty', 'mixed', 'herringbone', 'salmon', 'deepred'];
save('data/in/wc/streets.json', {
  roads: D.R.map((r, i) => ({ id: i, class: D.RC[r[0]], name: r[1] >= 0 ? D.N[r[1]] : null, w: r[3] ? r[3] / 10 : D.RW[r[0]], asphalt: EYSTR[i]?.[1] ?? 0, paving: STYLE[EYSTR[i]?.[2] ?? 0], pts: dec(r[2]) })),
  asphalt: polys(D.RA), sidewalk: polys(D.SW), paths: polys(D.RP), dirt: polys(D.RD),
});
const GREEN = new Set(['park', 'playground', 'pitch', 'school', 'meadow', 'farmland', 'forest', 'cemetery', 'grass', 'garden', 'wood', 'orchard']);
save('data/in/wc/landuse.json', { areas: D.L.filter((l) => GREEN.has(D.LC[l[0]])).map((l) => ({ kind: D.LC[l[0]], name: l[1] >= 0 ? D.N[l[1]] : null, shapes: polys(l[2]) })), water: D.W.map((w) => polys(w[2])) });
const M = load('eymarks.js', 'EYMK');
save('data/in/wc/marks.json', { crossings: M.X.map((q) => { const p = pt(bx + q[0] / 10, bz + q[1] / 10); return [p[0], p[1], q[2] / 1000, -q[3] / 1000]; }) });
const g = load('eyground.js', 'EYGND');
save('data/in/wc/ground_classes.json', { note: '3 m cells from the north-west corner; run-length text A..H = class 0..7: 1 lawn, 2 dry grass, 3 sand, 4 dark soil, 5 paving, 6 garden trees, 7 red soil', origin: pt(bx, bz), cell: 3, w: g.w, h: g.h, rows: g.r });
const F = load('eyfacts.js', 'EYFACT');
save('data/in/wc/house_facts.json', F);

const out = { buildings: [], plots: [], kerbs: [], crossings: [], lights: [], trees: [], bus_stops: [], roads: [] }, seen = new Set();
for (const f of readdirSync(`${gey}/data/chunks`).filter((n) => /^c_/.test(n)).sort()) {
  const c = JSON.parse(readFileSync(`${gey}/data/chunks/${f}`, 'utf8'));
  for (const b of c.buildings) { const k = `b${b.id}`; if (seen.has(k)) continue; seen.add(k); out.buildings.push({ id: b.id, ring: b.ring, pos: b.pos, floors: b.levels, heightSource: b.height_src, h: /measured/.test(b.height_src) ? b.h : undefined }); }
  for (const p of c.plots) { const k = `p${p.id}`; if (seen.has(k)) continue; seen.add(k); out.plots.push({ id: p.id, ring: p.ring, edges: p.edges, src: p.src, holes: p.holes }); }
  for (const x of c.crossings) out.crossings.push([x.x, x.y, x.ang, x.road_w, x.conf]);
  for (const x of c.bus_stops) out.bus_stops.push([x.x, x.y, x.facing]);
}
for (const k of ['buildings', 'plots', 'crossings', 'bus_stops']) save(`data/in/gey/${k}.json`, out[k]);
const area = JSON.parse(readFileSync(`${gey}/data/config/playarea.geojson`, 'utf8')).features[0].properties;
save('data/in/gey/playarea.json', { ring: area.local_m, decision: area.decision, ring_m: area.ring_m });
save('data/in/gey/roads_graph.json', JSON.parse(readFileSync(`${gey}/data/chunks/roads_graph.json`, 'utf8')));

// Where the street photos were taken that White City's garden walls and pavements were read from. The photos stay out.
const town = readFileSync(`${wc}/src/evenyehuda.js`, 'utf8'), list = (n) => new Function(`return ${town.match(new RegExp(`\\b${n}=(\\[\\[.*?\\]\\])`, 's'))[1]}`)();
const walk = new Function('window', `${readFileSync(`${wc}/src/ext/eywalkl.js`, 'utf8')};return window.__WALKL`)({});
/** White City's world (after its map shift) to ours, and the way the camera looks in degrees clockwise from north. */
const spot = (q) => [...pt(q[0] + 1500, q[1] + 4800), Math.round((Math.atan2(q[2], -q[3]) * 180) / Math.PI + 360) % 360];
save('data/in/wc/photo_spots.json', {
  note: 'Places and directions (x, y, degrees clockwise from north) of the street photos and video frames that White City read its garden walls and pavements from. No pictures.',
  kartaview: [...list('KVL'), ...load('eyfacts.js', 'EYKV2')].map(spot),
  amit_walk: walk.map(spot),
  amit_bus: list('BUSL').filter((q) => !walk.some((w) => Math.hypot(w[0] - q[0], w[1] - q[1]) < 14)).map(spot),
});
