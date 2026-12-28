// npm run perf -- [desktop|strong|phone] [place ...] [--save]: draw calls, triangles, memory, script time and download on all three kinds of device, against the budget
// and the numbers saved last time (data/report/perf.json). There is no graphics card here, so real frame times need a real device: open ?fps.
import fs from 'node:fs';
import { browser, open, pose, serve } from './lib/page.mjs';

const places = JSON.parse(fs.readFileSync('data/config/places.json', 'utf8')), limit = JSON.parse(fs.readFileSync('data/config/budgets.json', 'utf8')), FILE = 'data/report/perf.json';
const all = Object.keys(places).filter((k) => k !== 'note'), args = process.argv.slice(2), names = args.filter((a) => all.includes(a)), used = names.length ? names : all;
const SIZES = ['desktop', 'strong', 'phone'], asked = args.filter((a) => SIZES.includes(a)), sizes = asked.length ? asked : SIZES;
const old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, now = {}, bad = [];

async function measure(b, url, size) {
  const g = await open(b, url, size), out = { downloadMB: +(g.bytes() / 1e6).toFixed(2), places: {} };
  // Playing, so that the small map is drawn too; the look turns a little, or it would keep its last picture.
  await g.page.evaluate(async () => { const t = window.__test; t.play(); for (let i = 0; i < 200 && !document.querySelector('#mini.model'); i++) { t.frame(1 / 60); await new Promise((r) => setTimeout(r, 50)); } });
  for (const n of used) {
    await pose(g.page, places[n]);
    out.places[n] = await g.page.evaluate(() => {
      const t = window.__test, r = t.renderer, i = r.info;
      let calls = 0, triangles = 0; const real = r.render;
      for (let k = 0; k < t.town.q.map.every; k++) { t.view.yaw += 0.02; t.frame(1 / 60); calls = Math.max(calls, i.render.calls); triangles = Math.max(triangles, i.render.triangles); }
      // The game's own work per frame, without drawing.
      r.render = () => {}; const t0 = performance.now(); for (let k = 0; k < 60; k++) { t.view.yaw += 0.02; t.frame(1 / 60); } const ms = (performance.now() - t0) / 60; r.render = real;
      return { calls, triangles, scriptMs: +ms.toFixed(2), textures: i.memory.textures, geometries: i.memory.geometries };
    });
  }
  out.heapMB = await g.page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6));
  await g.close();
  return out;
}

const server = await serve(true), b = await browser();
try { for (const [s, r] of await Promise.all(sizes.map(async (s) => [s, await measure(b, server.url, s)]))) now[s] = r; } finally { await b.close(); await server.close(); }
for (const [s, r] of Object.entries(now)) {
  const over = (what, v, max) => { if (v > max) bad.push(`${s} ${what}: ${v}, the limit is ${max}`); };
  over('download MB', r.downloadMB, limit[s].downloadMB);
  console.log(`${s}: download ${r.downloadMB} MB (before ${old[s]?.downloadMB ?? '-'}), script memory ${r.heapMB} MB`);
  for (const [n, m] of Object.entries(r.places)) {
    over(`${n} draw calls`, m.calls, limit[s].calls); over(`${n} triangles`, m.triangles, limit[s].triangles);
    const o = old[s]?.places?.[n];
    console.log(`  ${n}: ${m.calls} calls (${o?.calls ?? '-'}), ${Math.round(m.triangles / 1000)}k triangles (${o ? Math.round(o.triangles / 1000) + 'k' : '-'}), game code ${m.scriptMs} ms (${o?.scriptMs ?? '-'})`);
  }
}
if (args.includes('--save')) { for (const s of Object.keys(now)) now[s].places = { ...old[s]?.places, ...now[s].places }; fs.writeFileSync(FILE, JSON.stringify({ ...old, ...now }, null, 1) + '\n'); }
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS within the budget');
process.exit(bad.length ? 1 : 0);
