// npm run smoke: builds the game as it is published and plays it on a desktop, a strong phone and a plain phone: start, walk, drive, language, trees. Also opens the /map page and measures how the car handles. One part: npm run smoke -- phone (or desktop, strong, map, handling)
import { handling } from './lib/handling.mjs';
import { browser, open, serve } from './lib/page.mjs';

const wanted = (list) => list.filter(([, ok]) => !ok).map(([what, , got]) => `${what}: ${got}`);

/** Walks and turns in small steps; every tree on the screen must be there as a model or as its picture in every frame. */
const vanished = () => {
  const t = window.__test, lost = new Set(), trees = [...t.town.field.models].filter(([k]) => k.startsWith('tree_')).flatMap(([, m]) => [...m.lists.values()].flatMap((l) => Array.from({ length: l.length / 11 }, (_, i) => [l[i * 11], l[i * 11 + 1], l[i * 11 + 2]])));
  const key = (x, z) => x.toFixed(1) + ',' + z.toFixed(1), v = t.camera.position.clone(), c0 = t.camera.position.clone(), reach = t.town.q.treeFar;
  for (let i = 0; i < 240; i++) {
    const a = i * 0.045, go = i * 0.12, from = [c0.x - Math.sin(1.2) * go, c0.y, c0.z - Math.cos(1.2) * go];
    t.shot = { from, to: [from[0] + Math.sin(a), from[1], from[2] + Math.cos(a)], fov: 60 }; t.frame(1 / 60);
    const shown = new Set();
    for (const m of t.scene.children) if (m.isInstancedMesh && m.visible && m.name.startsWith('tree_')) { const e = m.instanceMatrix.array; for (let k = 0; k < m.count; k++) shown.add(key(e[k * 16 + 12], e[k * 16 + 14])); }
    for (const [x, y, z] of trees) {
      const d = Math.hypot(x - from[0], y - from[1], z - from[2]);
      if (d >= reach - 2) continue; // its picture is fully there
      v.set(x, y + 2, z).project(t.camera);
      if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1.5 && !shown.has(key(x, z))) lost.add(key(x, z));
    }
  }
  t.shot = null;
  return { lost: lost.size, trees: trees.length };
};

/** Goes to the far end of the town, where new tiles must load and the old ones go, and runs against the border there. */
const border = async ([x, y, dx, dy]) => {
  const t = window.__test, before = [...t.town.tiles.keys()], real = t.renderer.render;
  t.renderer.render = () => {};
  t.tiles.around(x, y);
  for (let i = 0; i < 3000 && !t.tiles.complete; i++) { t.tiles.step(); await new Promise((r) => setTimeout(r, 5)); }
  const loaded = t.tiles.complete;
  t.frame(1 / 60, {});
  t.me.place(x, t.world.ground(x, 300, -y, 400) + 0.1, -y);
  t.view.yaw = Math.atan2(-dx, dy);
  let least = Infinity;
  for (let i = 0; i < 300; i++) { t.frame(1 / 60, { moveY: 1, run: true }); least = Math.min(least, t.world.toEdge(t.me.position.x, -t.me.position.z)); }
  t.renderer.render = real;
  return { loaded, kept: before.filter((k) => t.town.tiles.has(k)).length, least, stands: t.me.position.y > 0 };
};

/** x, y on a kerb and the way the car drives over it. */
const KERBS = [[102.4, -673.7, 1, 0], [102.4, -673.7, 0.6, 1], [337.6, 831.3, 0.45, 0.89], [337.6, 831.3, 1.3, 0.2]];

/** Drives across kerbs from the road to the pavement, straight and at a flat angle: metres made in 2.5 s each. */
const kerbs = async (places) => {
  const t = window.__test, real = t.renderer.render, out = [];
  t.renderer.render = () => {};
  for (const [x, y, dx, dy] of places) {
    t.tiles.around(x, y);
    for (let i = 0; i < 3000 && !t.tiles.complete; i++) { t.tiles.step(); await new Promise((r) => setTimeout(r, 5)); }
    t.frame(1 / 60, {}); // new ground counts from the next step on
    const l = Math.hypot(dx, dy), h = Math.atan2(dx, -dy), b = t.ride.rigid, sx = x - (dx / l) * 6, sy = y - (dy / l) * 6;
    b.setTranslation({ x: sx, y: t.world.ground(sx, 300, -sy, 400) + 0.35, z: -sy }, true); b.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    t.me.place(sx - (dx / l) * 6, t.world.ground(sx - (dx / l) * 6, 300, -sy + (dy / l) * 6, 400) + 0.1, -sy + (dy / l) * 6); t.frame(1 / 60, {});
    t.ride.driven = true;
    for (let i = 0; i < 150; i++) t.frame(1 / 60, { moveY: 1 });
    out.push(+Math.hypot(t.ride.position.x - sx, -t.ride.position.z - sy).toFixed(1));
  }
  t.ride.driven = false; t.renderer.render = real;
  return out;
};

/** The big map opens from the small one, shows a drawn town in many colours, can be moved and closes again. */
const maps = async () => {
  const el = (q) => document.querySelector(q), colors = (c) => new Set(new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer)).size, rest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (let i = 0; i < 100 && colors(el('#mini canvas')) < 5; i++) { window.__test.frame(0); await new Promise((r) => setTimeout(r, 50)); }
  const mini = colors(el('#mini canvas'));
  el('#mini').click(); await rest();
  const big = el('#map canvas'), open = !el('#map').hidden, near = big.toDataURL();
  el('#map [data-do=all]').click(); await rest();
  const all = colors(big), moved = big.toDataURL() !== near;
  el('#map [data-do=close]').click();
  return { mini, open, all, moved, closed: el('#map').hidden };
};

async function play(b, url, size) {
  const g = await open(b, url, size, { query: '&lang=he' }), { page } = g;
  try {
    const ui = await page.evaluate(() => ({ dir: document.documentElement.dir, title: document.querySelector('h1').textContent, touch: matchMedia('(pointer: coarse)').matches }));
    await page.click('#lang');
    const en = await page.evaluate(() => [document.documentElement.dir, document.querySelector('h1').textContent]);
    await page.click('#lang');
    await page.click('#play');
    const r = await page.evaluate((check) => {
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
      draws = false; const seen = (0, eval)('(' + check + ')')(); draws = true; go(1, {}); const calls = t.renderer.info.render.calls;
      return { walk: far(a, b), run: far(b, c), gap: ground === null ? 99 : Math.abs(c[1] - ground), inside, drive: far(d, e), speed, drop: Math.abs(e[1] - y0), out: !t.ride.driven, calls, ...seen };
    }, vanished.toString());
    const over = await page.evaluate(kerbs, KERBS);
    // One tile fails the first time it is asked for: the game must fetch it again and say nothing.
    let broken = 0;
    await page.context().route('**/world/t_*.json', (r) => (broken++ ? r.continue() : r.abort()));
    const edge = await page.evaluate(border, [401, 2816, 7, 9]);
    const map = await page.evaluate(maps);
    const hud = await page.evaluate(() => ({ start: document.getElementById('start').hidden, touch: !document.getElementById('touch').hidden }));
    const bad = wanted([
      ['Hebrew is right to left', ui.dir === 'rtl' && /[א-ת]/.test(ui.title), JSON.stringify(ui)], ['English is left to right', en[0] === 'ltr' && /[A-Z]/.test(en[1]), en],
      ['walks 2 s', r.walk > 2.5 && r.walk < 5, r.walk], ['runs 2 s', r.run > 6 && r.run < 13, r.run], ['stands on the ground', r.gap < 0.25, r.gap],
      ['gets in the car', r.inside, r.inside], ['drives 4 s without hitting anything', r.drive > 28, r.drive], ['the car stays on the road', r.drop < 5, r.drop], ['gets out', r.out, r.out],
      ['draws', r.calls > 20, r.calls], ['trees never vanish while moving', r.trees > 50 && !r.lost, `${r.lost} of ${r.trees}`], ['drives over kerbs', over.every((d) => d > 7), over.join(' ')], ['a failed tile is fetched again', broken > 1 && edge.loaded, broken], ['the far end of the town loads', edge.loaded && edge.stands, JSON.stringify(edge)], ['tiles left behind are dropped', !edge.kept, edge.kept], ['stops at the border', edge.least > 0.3 && edge.least < 3, edge.least], ['the maps draw the town', map.mini > 5 && map.open && map.all > 20 && map.moved && map.closed, JSON.stringify(map)], ['start screen closes', hud.start, hud.start], ['touch buttons only on phones', hud.touch === (size !== 'desktop'), hud.touch], ['no errors on the page', !g.errors.length, g.errors.slice(0, 3).join(' | ')],
    ]);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${size}: walked ${r.walk.toFixed(1)} m, ran ${r.run.toFixed(1)} m, drove ${r.drive.toFixed(0)} m to ${(r.speed * 3.6).toFixed(0)} km/h, over kerbs ${over.join(" ")} m`);
    for (const l of bad) console.log('  ' + l);
    return !bad.length;
  } finally { await g.close(); }
}

/** The /map page without the satellite photos, as a public site would serve it, and with them. */
async function map(b, url) {
  const bad = [];
  for (const photos of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = [];
    let asked = 0;
    page.on('pageerror', (e) => errors.push(String(e)));
    const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9BRHn7jFGAAAAAElFTkSuQmCC', 'base64');
    await page.route('**/map/photos/**', (r) => { asked++; return photos ? r.fulfill({ contentType: 'image/png', body: pixel }) : r.fulfill({ status: 404, body: '' }); });
    try {
      await page.goto(`${url}map/?lang=he`);
      await page.waitForFunction(() => document.querySelectorAll('#layers input').length > 8 && /\d/.test(document.getElementById('saved').textContent), null, { timeout: 30000 });
      await page.waitForTimeout(800);
      const shades = await page.evaluate(() => { const c = document.getElementById('map'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; });
      await page.touchscreen.tap(200, 380);
      const ui = await page.evaluate(() => ({ dir: document.documentElement.dir, facts: document.querySelectorAll('#facts dt').length, failed: !document.getElementById('failed').hidden }));
      await page.click('#lang');
      const en = await page.evaluate(() => document.documentElement.dir + document.querySelector('h1').textContent);
      bad.push(...wanted([['map draws', shades > 20, shades], ['a tap tells about the square', ui.facts >= 4, ui.facts], ['Hebrew is right to left', ui.dir === 'rtl', ui.dir], ['English is left to right', en === 'ltrData map', en], ['no failure note', !ui.failed, ui.failed], [photos ? 'asks for the photos' : 'asks once for photos that are not there', photos ? asked > 1 : asked === 1, asked], ['no errors on the map page', !errors.length, errors.slice(0, 3).join(' | ')]]));
    } finally { await ctx.close(); }
  }
  console.log(`${bad.length ? 'FAIL' : 'PASS'} map page`);
  for (const l of bad) console.log('  ' + l);
  return !bad.length;
}

/** The car on a flat plate, in numbers. */
async function feel(b, url) {
  const g = await open(b, url, 'phone');
  try {
    const r = await handling(g.page), bad = wanted(r.checks);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} handling: ${r.line}`);
    for (const l of bad) console.log('  ' + l);
    return !bad.length;
  } finally { await g.close(); }
}

const server = await serve(true), b = await browser();
let ok = false;
try { ok = (await Promise.all((process.argv[2] ? [process.argv[2]] : ['desktop', 'strong', 'phone', 'map', 'handling']).map((s) => (s === 'map' ? map(b, server.url) : s === 'handling' ? feel(b, server.url) : play(b, server.url, s)).catch((e) => { console.log(`FAIL ${s}: ${String(e).slice(0, 600)}`); return false; })))).every(Boolean); } finally { await b.close(); await server.close(); }
process.exit(ok ? 0 : 1);
