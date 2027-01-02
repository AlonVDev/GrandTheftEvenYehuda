/** Into the mall through its own doors, to where one pays in every shop, and up the stairs to the cinema. Everything on foot. */
export const malling = async () => {
  const t = window.__test, wait = (ms) => new Promise((r) => setTimeout(r, ms)), real = t.renderer.render, M = t.mall, p = t.me.position, out = { missed: [] }, O = [996.6, 130.6]; t.renderer.render = () => {};
  const go = (n, a = {}) => { for (let i = 0; i < n; i++) t.frame(1 / 60, a); }, x = 967, y = 154.8; t.me.place(x, 60, -y); t.tiles.around(x, y); for (let i = 0; i < 4000 && !(t.tiles.complete && t.tiles.under(x, y)); i++) { t.tiles.step(20); await wait(3); }
  t.me.place(x, t.world.ground(x, 48, -y, 20) + 0.05, -y); for (let i = 0; i < 1500 && !M.ready; i++) { t.frame(1 / 60, {}); await wait(8); } out.ready = M.ready;
  // To a place in metres from the middle of the hall; false when something is in the way.
  const to = (u, v, near = 0.35, most = 900) => { const gx = O[0] + u, gz = -(O[1] + v); for (let i = 0; i < most; i++) { if (Math.hypot(gx - p.x, gz - p.z) < near) return true; t.view.behind(Math.atan2(gx - p.x, gz - p.z)); go(1, { moveY: 1 }); } (out.stuck ??= []).push([u, v, +(p.x - O[0]).toFixed(1), +(-p.z - O[1]).toFixed(1), +(p.y - 44.165).toFixed(1)]); return false; };
  out.shut = M.door; to(-20.3, 19.3); out.open = M.door; to(-19, 16); out.within = M.within; out.floor = p.y; to(-12.3, 8.9); to(-8.4, 8.8);
  out.hall = M.within && p.y > 44.1 && p.y < 44.3;
  // Every shop by the corridor round the hall.
  const at = (s, a, b) => [s.x - s.ny * a - s.nx * b - O[0], s.y + s.nx * a - s.ny * b - O[1]], ring = [[-8.4, 8.6], [8.4, 8.6], [8.4, -8.4], [-8.4, -8.4]], list = M.shops.filter((s) => s.kind !== 'cinema').map((s) => ({ s, f: at(s, 0, -1.2) })), turn = (q) => (Math.atan2(q[0], q[1]) + 2 * Math.PI + 0.9) % (2 * Math.PI);
  const stops = [...list.map((l) => ({ ...l, a: turn(l.f) })), ...ring.map((f) => ({ f, a: turn(f) }))].sort((a, b) => a.a - b.a);
  for (const { s, f } of stops) { to(...f, 0.4); if (!s) continue; const pay = M.pay(s), q = [pay[0] - O[0], pay[1] - O[1]]; to(...at(s, 0, 0.8), 0.3); const path = s.kind === 'books' ? [at(s, 0.9, 0.9), at(s, 0.9, 2.6), q] : [q]; for (const w of path) to(...w, 0.6, 400); go(3); if (M.till !== s) out.missed.push(s.name); if (s.kind === 'pharm') { const had = t.hud.till.money; go(1, { open: true }); go(3); go(1, { jump: true }); go(3); out.paid = had - t.hud.till.money; go(1, { open: true }); } for (const w of path.slice(0, -1).reverse()) to(...w, 0.5, 400); to(...at(s, 0, 0.8), 0.4); to(...f, 0.4); }
  to(-8.4, -3); to(-5, 0.3); out.up = to(-5, -5.4) && to(0, -5.4); out.high = p.y - 44.165; const c = M.shops.find((s) => s.kind === 'cinema'); to(...at(c, 0, -0.6)); to(...at(c, 0, 1.5)); out.foyer = M.shop === c; out.eyes = t.view.inside;
  t.renderer.render = real; return out;
};
