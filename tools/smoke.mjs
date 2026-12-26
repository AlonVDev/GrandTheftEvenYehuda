// npm run smoke: builds the game as it is published and plays it on a desktop and a phone size: start, walk, drive, language.
import { browser, open, serve } from './lib/page.mjs';

const wanted = (list) => list.filter(([, ok]) => !ok).map(([what, , got]) => `${what}: ${got}`);

async function play(b, url, size) {
  const g = await open(b, url, size, { query: '&lang=he' }), { page } = g;
  try {
    const ui = await page.evaluate(() => ({ dir: document.documentElement.dir, title: document.querySelector('h1').textContent, touch: matchMedia('(pointer: coarse)').matches }));
    await page.click('#lang');
    const en = await page.evaluate(() => [document.documentElement.dir, document.querySelector('h1').textContent]);
    await page.click('#lang');
    await page.click('#play');
    const r = await page.evaluate(() => {
      const t = window.__test, at = (o) => [o.position.x, o.position.y, o.position.z], far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
      // The game is stepped here, not timed, so a slow machine gives the same answer. Only the last step of each part is drawn.
      const real = t.renderer.render; let draws = false;
      t.renderer.render = (...a) => { if (draws) real.apply(t.renderer, a); };
      const go = (n, a) => { for (let i = 0; i < n; i++) t.frame(1 / 60, a); };
      go(30, {});
      const a = at(t.me); go(120, { moveY: 1 }); const b = at(t.me); go(120, { moveY: 1, run: true }); const c = at(t.me);
      const ground = t.world.ground(c[0], c[1] + 1, c[2], 5);
      const door = { x: t.ride.position.x + 1.3, z: t.ride.position.z + 1.6 };
      t.me.place(door.x, t.world.ground(door.x, 200, door.z, 300) + 0.05, door.z); go(5, {}); t.frame(1 / 60, { use: true });
      const inside = t.ride.driven, d = at(t.ride), y0 = t.ride.position.y; go(240, { moveY: 1 }); const e = at(t.ride), speed = t.ride.speed;
      go(240, { moveY: -1 }); go(30, {}); t.frame(1 / 60, { use: true }); go(10, {});
      draws = true; go(1, {}); const calls = t.renderer.info.render.calls;
      return { walk: far(a, b), run: far(b, c), gap: ground === null ? 99 : Math.abs(c[1] - ground), inside, drive: far(d, e), speed, drop: Math.abs(e[1] - y0), out: !t.ride.driven, calls };
    });
    const hud = await page.evaluate(() => ({ start: document.getElementById('start').hidden, touch: !document.getElementById('touch').hidden }));
    const bad = wanted([
      ['Hebrew is right to left', ui.dir === 'rtl' && /[א-ת]/.test(ui.title), JSON.stringify(ui)], ['English is left to right', en[0] === 'ltr' && /[A-Z]/.test(en[1]), en],
      ['walks 2 s', r.walk > 2.5 && r.walk < 5, r.walk], ['runs 2 s', r.run > 6 && r.run < 13, r.run], ['stands on the ground', r.gap < 0.25, r.gap],
      ['gets in the car', r.inside, r.inside], ['drives 4 s', r.drive > 10, r.drive], ['the car stays on the road', r.drop < 5, r.drop], ['gets out', r.out, r.out],
      ['draws', r.calls > 20, r.calls], ['start screen closes', hud.start, hud.start], ['touch buttons only on phones', hud.touch === (size === 'phone'), hud.touch], ['no errors on the page', !g.errors.length, g.errors.slice(0, 3).join(' | ')],
    ]);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${size}: walked ${r.walk.toFixed(1)} m, ran ${r.run.toFixed(1)} m, drove ${r.drive.toFixed(0)} m to ${(r.speed * 3.6).toFixed(0)} km/h`);
    for (const l of bad) console.log('  ' + l);
    return !bad.length;
  } finally { await g.close(); }
}

const server = await serve(true), b = await browser();
let ok = false;
try { ok = (await Promise.all(['desktop', 'phone'].map((s) => play(b, server.url, s).catch((e) => { console.log(`FAIL ${s}: ${String(e).slice(0, 600)}`); return false; })))).every(Boolean); } finally { await b.close(); await server.close(); }
process.exit(ok ? 0 : 1);
