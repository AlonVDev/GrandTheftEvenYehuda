// npm run cars -- <out.jpg> [tier] [base|book|kind,kind] [view,view] [hour] [wet] [WIDTHxHEIGHT]: cars side by side in one sheet, in the game's own light, without the town.
// Views are in tools/studio/carshots.ts: front, rear, side, door, sill, nose, corner, tail, cabin. base: the cars that have a file of their own; book: those made out of them.
import fs from 'node:fs';
import { browser, serve } from './lib/page.mjs';

const [out = 'out/cars.jpg', tier = 'desktop', which = 'base', views = 'front', ...rest] = process.argv.slice(2), size = rest.find((a) => /^\d+x\d+$/.test(a))?.split('x').map(Number) ?? [480, 290], hour = Number(rest.find((a) => /^\d+(\.\d+)?$/.test(a)) ?? 10);
const server = await serve(false), b = await browser(), errors = []; let code = 0;
try {
  const page = await (await b.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${server.url}tools/studio/carshots.html?quality=${tier}`); await page.waitForFunction(() => window.__cars, null, { timeout: 60000 });
  const r = await page.evaluate(async ({ which, views, size: [w, h], hour, wet }) => {
    const s = window.__cars, kinds = which === 'base' ? s.base : which === 'book' ? s.all.filter((k) => !s.base.includes(k)) : which.split(','), shots = kinds.flatMap((k) => views.split(',').map((v) => [k, v])), cols = Math.min(shots.length, Math.max(1, Math.round(1920 / w))), c = Object.assign(document.createElement('canvas'), { width: w * cols, height: h * Math.ceil(shots.length / cols) }), g = c.getContext('2d'), failed = [], slow = [];
    for (const [i, [k, v]] of shots.entries()) {
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      try { g.drawImage(await s.shoot(k, v, { w, h, hour, wet }), x, y); } catch (e) { failed.push(`${k}: ${String(e.stack ?? e).slice(0, 300)}`); }
      g.font = 'bold 18px sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeText(k, x + 8, y + 22); g.fillText(k, x + 8, y + 22); slow.push([Math.round(s.info.ms), k, s.info.tris, s.info.calls]);
    }
    return { url: c.toDataURL('image/jpeg', 0.9), failed, n: shots.length, slow: slow.sort((a, b) => b[0] - a[0]).slice(0, 3), mean: Math.round(slow.reduce((a, q) => a + q[0], 0) / slow.length) };
  }, { which, views, size, hour, wet: rest.includes('wet') ? 1 : 0 });
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); errors.push(...r.failed);
  console.log(`${errors.length ? 'FAIL' : 'PASS'} ${out}: ${r.n} pictures; a car is built in ${r.mean} ms, slowest [ms, kind, triangles, calls] ${JSON.stringify(r.slow)}`);
} catch (e) { console.log('FAIL', String(e).slice(0, 400)); code = 1; } finally { await b.close(); await server.close(); }
for (const e of errors.slice(0, 5)) console.log(' ', e.slice(0, 700));
process.exit(errors.length ? 1 : code);
