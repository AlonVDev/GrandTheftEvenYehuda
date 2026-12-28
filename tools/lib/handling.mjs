// Drives the car on an endless flat plate and compares it with White City's own code doing the same (src/game/whitecity.json). Part of npm run smoke, alone: npm run smoke -- handling

import fs from 'node:fs';

const REF = JSON.parse(fs.readFileSync('src/game/whitecity.json', 'utf8'));

/** Runs in the page. */
const drive = (REF) => {
  const t = window.__test, c = t.ride, P = c.physics, B = c.rigid, { R } = P, H = 300, DT = 1 / 60, real = t.renderer.render, allowed = c.world.allowed;
  t.renderer.render = () => {}; c.world.allowed = (x, y, dx, dy) => [dx, dy];
  const plate = P.world.createCollider(R.ColliderDesc.cuboid(4000, 1, 4000).setTranslation(0, H - 1, 0).setFriction(0.9));
  const none = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0, run: false, jump: false, jumpHeld: false, use: false, map: false }, deg = 180 / Math.PI;
  const step = (a) => { c.step(DT, { ...none, ...a }); P.world.step(); c.read(); }, o = { x: 0, y: 0, z: 0 };
  const put = (v) => {
    B.setTranslation({ x: 0, y: H + 0.05, z: 0 }, true); B.setRotation({ ...o, w: 1 }, true); B.setLinvel(o, true); B.setAngvel(o, true); Object.assign(c.motion, { ahead: 0, aside: 0, yaw: 0, steer: 0 });
    for (let i = 0; i < 90; i++) step({});
    B.setLinvel({ x: 0, y: 0, z: v }, true); c.motion.ahead = v;
  };
  const now = () => {
    const l = B.linvel(), q = B.rotation(), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return { v: Math.hypot(l.x, l.z), h: Math.atan2(fx, fz) * deg, slip: Math.atan2(l.x * fz - l.z * fx, l.x * fx + l.z * fz) * deg, yaw: B.angvel().y, roll: Math.asin(2 * (q.x * q.y + q.w * q.z)) * deg, pitch: Math.asin(2 * (q.w * q.x - q.y * q.z)) * deg };
  };
  const most = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a), out = {};
  c.driven = true; P.world.step();
  const place = () => { const p = B.translation(); return [p.x, p.y, p.z]; };
  put(0); for (let i = 0; i < 90; i++) step({}); const stood = place(); for (let i = 0; i < 60; i++) step({}); out.creep = Math.hypot(...place().map((v, i) => v - stood[i]));
  let n = 0; while (now().v < 27.8 && n < 1800) { step({ moveY: 1 }); n++; } out.to100 = n * DT;
  put(27.8); const z = B.translation().z; out.dive = 0; for (n = 0; now().v > 0.3 && n < 600; n++) { step({ moveY: -1 }); out.dive = most(out.dive, now().pitch); } out.brake = B.translation().z - z;
  put(0); out.speed = REF.speed.map(() => { for (let i = 0; i < 60; i++) step({ moveY: 1 }); return now().v; });
  put(20); for (let i = 0; i < 60; i++) step({}); out.coast = now().v;
  put(0); for (let i = 0; i < 180; i++) step({ moveY: -1 }); out.reverse = -now().v;
  const unroll = () => { let last = 0, all = 0; return () => { const h = now().h; all += ((h - last + 540) % 360) - 180; last = h; return all; }; };
  out.turns = REF.turns.map((t) => {
    put(t.v); const h = [], at = unroll(); let lean = 0;
    for (let i = 0; i < 60; i++) { step({ moveX: 1, moveY: 0.5 }); lean = Math.max(lean, Math.abs(now().roll)); if (i % 10 === 9) h.push(at()); else at(); }
    return { h, end: now().v, lean };
  });
  put(16); { const at = unroll(); out.slide = []; for (let i = 0; i < 60; i++) { step({ moveX: 1, jumpHeld: true }); const h = at(); if (i % 10 === 9) out.slide.push(h); } }
  P.world.removeCollider(plate, false); c.world.allowed = allowed; c.driven = false; t.renderer.render = real;
  return out;
};

export async function handling(page) {
  const r = await page.evaluate(drive, REF), f = (v, d = 1) => v.toFixed(d), checks = [['stands still', r.creep < 0.002, r.creep]];
  const same = (what, mine, theirs, by) => checks.push([`${what} as in White City`, Math.abs(mine - theirs) <= by, `${f(mine, 2)}, White City ${f(theirs, 2)}`]);
  same('0-100 km/h', r.to100, REF.to100, 0.1); same('metres to stop from 100', r.brake, REF.brake, 0.6); same('nose-dive', Math.abs(r.dive), REF.dive, 0.7); same('coasting', r.coast, REF.coast, 0.2); same('reverse', r.reverse, REF.reverse, 0.2);
  r.speed.forEach((v, i) => same(`speed after ${i + 1} s`, v, REF.speed[i], 0.3));
  r.turns.forEach((t, i) => { const w = REF.turns[i]; w.h.forEach((h, k) => same(`bend at ${w.v} m/s, moment ${k + 1}`, t.h[k], h, 2)); same(`speed after the bend at ${w.v}`, t.end, w.end, 0.3); same(`lean at ${w.v}`, t.lean, w.lean, 1.2); });
  r.slide.forEach((h, k) => same(`handbrake, moment ${k + 1}`, h, REF.slide[k][0], 2.5));
  const last = r.turns.at(-1), w = REF.turns.at(-1);
  return { checks, line: `game / White City: 0-100 in ${f(r.to100, 2)} / ${f(REF.to100, 2)} s, stops in ${f(r.brake)} / ${f(REF.brake)} m, bend at 100 km/h ${f(last.h.at(-1), 0)} / ${f(w.h.at(-1), 0)}°, leans ${f(last.lean)} / ${f(w.lean)}°, dives ${f(Math.abs(r.dive))} / ${f(REF.dive)}°, handbrake turn ${f(r.slide.at(-1), 0)} / ${f(REF.slide.at(-1)[0], 0)}°` };
}
