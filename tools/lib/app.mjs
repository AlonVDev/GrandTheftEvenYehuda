// The game on a phone: real touches on the stick, pedals and menu, and the installed app started without a network. Part of npm run smoke, alone: npm run smoke -- app
import { open } from './page.mjs';

/** Real fingers on a phone: the stick walks and runs, the pedals and the stick drive, a finger on the screen looks round, and the menu holds the game. */
const fingers = async () => {
  const t = window.__test, real = t.renderer.render, el = (id) => document.getElementById(id), out = {}; t.renderer.render = () => {};
  const send = (on, type, id, x, y) => on.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 1 })), go = (n) => { for (let i = 0; i < n; i++) t.frame(1 / 60); };
  const mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }, root = el('touch'), W = innerWidth, H = innerHeight;
  if (t.ride.driven) t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) t.frame(1 / 60, {});
  send(root, 'pointerdown', 1, W * 0.2, H * 0.7); send(root, 'pointermove', 1, W * 0.2, H * 0.7 - 45); go(40); out.walk = t.me.speed; send(root, 'pointermove', 1, W * 0.2, H * 0.7 - 84); go(40); out.run = t.me.speed; send(root, 'pointerup', 1, 0, 0); go(40); out.stop = t.me.speed;
  const yaw = t.view.yaw; send(root, 'pointerdown', 2, W * 0.7, H * 0.4); send(root, 'pointermove', 2, W * 0.7 + 80, H * 0.4); go(1); const first = Math.abs(t.view.yaw - yaw); go(30); out.look = Math.abs(t.view.yaw - yaw); out.glides = first < out.look * 0.8; send(root, 'pointerup', 2, 0, 0);
  const c = t.ride, side = c.position.clone().set(1.7, 0.3, 0).applyQuaternion(c.turn).add(c.position); t.me.place(side.x, side.y, side.z); go(3); t.use(); out.in = t.ride.driven; go(3);
  const [gx, gy, gw, gh] = mid(el('gas')), [bx, by] = mid(el('brake')); out.pedal = Math.min(gw, gh);
  const from = t.ride.position.clone(); send(el('gas'), 'pointerdown', 3, gx, gy); go(70); out.gas = t.ride.position.distanceTo(from); const fast = t.ride.speed; send(el('gas'), 'pointermove', 3, bx, by); go(45); out.brake = fast - t.ride.speed; send(el('brake'), 'pointerup', 3, bx, by);
  out.held = document.querySelectorAll('#touch .held').length; go(60);
  // Everything a thumb needs is on the screen, and nothing lies on something else.
  const shown = [...document.querySelectorAll('#touch button, #mini, #stick')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width), box = (e) => e.getBoundingClientRect(); out.off = shown.filter((e) => { const r = box(e); return r.left < 0 || r.top < 0 || r.right > W || r.bottom > H; }).map((e) => e.id);
  out.over = shown.flatMap((a, i) => shown.slice(i + 1).filter((b) => { const p = box(a), q = box(b); return p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1; }).map((b) => `${a.id} on ${b.id}`));
  out.small = shown.filter((e) => Math.min(box(e).width, box(e).height) < 44).map((e) => e.id);
  el('menu-open').click(); out.menu = t.hud.menu.open && el('menu').textContent.length > 60; el('menu-close').click(); out.back = !t.hud.menu.open;
  t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) t.frame(1 / 60, {});
  t.renderer.render = real; return out;
};

/** What the device kept, once it stopped growing. */
const kept = async () => {
  let n = -1, same = 0;
  for (let i = 0; i < 120 && same < 6; i++) { await new Promise((r) => setTimeout(r, 500)); const now = (await (await caches.open('gtey-app')).keys()).length; same = now === n && now > 40 ? same + 1 : 0; n = now; }
  return n;
};

export async function app(b, url) {
  const g = await open(b, url, 'phone', { query: '&app' }), { page } = g;
  try {
    await page.evaluate(() => window.__test.play());
    const f = await page.evaluate(fingers), sheet = await page.evaluate(async () => { const at = document.querySelector('link[rel=manifest]').href, m = await (await fetch(at)).json(); return { name: m.name, show: m.display, icons: (await Promise.all(m.icons.map((i) => fetch(new URL(i.src, at))))).every((r) => r.ok && r.headers.get('content-type') === 'image/png') }; });
    const files = await page.evaluate(kept);
    await page.context().setOffline(true);
    const cut = await page.evaluate(() => fetch('README-is-not-here?' + Math.random()).then(() => false, () => true));
    await page.reload(); await page.waitForFunction(() => window.__test?.ready, null, { timeout: 100000 }).catch(() => {});
    const alone = await page.evaluate(() => !!window.__test?.ready && !document.getElementById('play').hidden);
    const t = JSON.stringify(f);
    return {
      line: `walks ${f.walk.toFixed(1)} and runs ${f.run.toFixed(1)} m/s, ${files} files kept, starts without a network`,
      checks: [
        ['the stick walks, runs and stops', f.walk > 0.8 && f.run > f.walk * 1.5 && f.stop < 0.3, t], ['a finger looks round, gliding', f.look > 0.2 && f.glides, t],
        ['the pedals drive and brake, and let go', f.in && f.pedal > 60 && f.gas > 2 && f.brake > 1 && f.held === 0, t], ['buttons are on the screen, apart and big enough', !f.off.length && !f.over.length && !f.small.length, t],
        ['the menu holds the game and lets go', f.menu && f.back, t], ['it can be installed', sheet.show === 'fullscreen' && /[א-ת]/.test(sheet.name) && sheet.icons, JSON.stringify(sheet)], ['it starts without a network', files > 40 && cut && alone, JSON.stringify({ files, cut, alone })],
        ['no errors while playing', g.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|404|ERR_FAILED/.test(e)).length === 0, g.errors.slice(0, 3).join(' | ')],
      ],
    };
  } finally { await g.close(); }
}
