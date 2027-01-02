// Drives the hatchback on an endless flat plate and compares it with what real ones of 150 hp do on dry and on wet asphalt; only its steering is better than real: the same at any speed. Part of npm run smoke, alone: npm run smoke -- handling

/** Speeds of the bends, metres per second. */
const BENDS = [8, 14, 27.8, 40];

/** Runs in the page. */
const drive = (BENDS) => {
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
  c.world.road = 0.68; put(27.8); const y = B.translation().z; for (n = 0; now().v > 0.3 && n < 900; n++) step({ moveY: -1 }); out.wet = B.translation().z - y; c.world.road = 1;
  put(20); for (let i = 0; i < 60; i++) step({}); out.coast = now().v;
  put(0); for (let i = 0; i < 180; i++) step({ moveY: -1 }); out.reverse = -now().v;
  const unroll = () => { let last = 0, all = 0; return () => { const h = now().h; all += ((h - last + 540) % 360) - 180; last = h; return all; }; };
  out.turns = BENDS.map((v) => {
    put(v); const at = unroll(); let lean = 0, slip = 0, side = 0;
    for (let i = 0; i < 60; i++) { step({ moveX: 1, moveY: 0.5 }); const w = now(); lean = Math.max(lean, Math.abs(w.roll)); slip = Math.max(slip, Math.abs(w.slip)); side = Math.max(side, Math.abs(w.yaw * w.v)); at(); }
    return { h: Math.abs(at()), lean, slip, side };
  });
  // The same turn on a wet road, and with the brake pressed.
  const turned = (a) => { put(27.8); const at = unroll(); for (let i = 0; i < 60; i++) { step({ moveX: 1, ...a }); at(); } return Math.abs(at()); };
  c.world.road = 0.68; out.rain = turned({ moveY: 0.5 }); c.world.road = 1; out.braking = turned({ moveY: -1 });
  // How long after the key goes down the car turns at 80% of its full rate, and after it goes up at less than 20%.
  out.answers = BENDS.map((v) => {
    put(v); const rate = []; for (let i = 0; i < 40; i++) { step({ moveX: 1, moveY: 0.3 }); rate.push(Math.abs(now().yaw)); } const full = Math.max(...rate); let off = 0; while (Math.abs(now().yaw) > full * 0.2 && off < 60) { step({ moveY: 0.3 }); off++; }
    return [(rate.findIndex((w) => w > full * 0.8) + 1) * DT, off * DT];
  });
  put(16); { const at = unroll(); out.slide = []; for (let i = 0; i < 60; i++) { step({ moveX: 1, jumpHeld: true }); const h = at(); if (i % 10 === 9) out.slide.push(h); } }
  // Every kind of car there is, asleep as after parking: full gas for two and a half seconds, and then a bend.
  out.stuck = []; out.kinds = 0;
  for (const kind of t.garage.kinds) {
    const d = t.garage.make(kind, 0x888888, c.position.clone().set(40, H + 0.05, 0), 0); if (!d) { out.stuck.push(`${kind}: none`); continue; }
    const go = (a) => { d.step(DT, a && { ...none, ...a }); P.world.step(); d.read(); };
    for (let i = 0; i < 60; i++) go(null); d.rigid.sleep(); d.driven = true;
    const from = d.rigid.translation(); for (let i = 0; i < 150; i++) go({ moveY: 1 }); const to = d.rigid.translation(), far = Math.hypot(to.x - from.x, to.z - from.z), was = d.rigid.rotation().y;
    for (let i = 0; i < 40; i++) go({ moveY: 0.3, moveX: 1 }); const bent = Math.abs(d.rigid.rotation().y - was); out.kinds++;
    // At 100 km/h full lock must turn it as well, on its wheels.
    { const q = d.rigid.rotation(), v = 27.8; d.rigid.setLinvel({ x: 2 * (q.x * q.z + q.w * q.y) * v, y: 0, z: (1 - 2 * (q.x * q.x + q.y * q.y)) * v }, true); let low = 1; for (let i = 0; i < 60; i++) { go({ moveY: 0.5, moveX: 1 }); const k = d.rigid.rotation(); low = Math.min(low, 1 - 2 * (k.x * k.x + k.z * k.z)); } const w = Math.abs(d.rigid.angvel().y); out.tilt = Math.max(out.tilt ?? 0, Math.acos(low) * deg); if (w < 0.95 || low < 0.96) out.stuck.push(`${kind}: turns ${w.toFixed(2)} at 100 km/h, tilts ${(Math.acos(low) * deg).toFixed(0)}`); }
    if (!(far > 6) || !(bent > 0.02)) out.stuck.push(`${kind}: ${far.toFixed(1)} m, turned ${bent.toFixed(2)}`);
    d.driven = false; t.garage.remove(d);
  }
  P.world.removeCollider(plate, false); c.world.allowed = allowed; c.driven = false; t.renderer.render = real;
  return out;
};

export async function handling(page) {
  const r = await page.evaluate(drive, BENDS), f = (v, d = 1) => v.toFixed(d), checks = [['stands still', r.creep < 0.002, r.creep]];
  const real = (what, v, from, to) => checks.push([`${what} like a real one`, v >= from && v <= to, `${f(v, 2)}, real ones ${from} to ${to}`]);
  checks.push(['every kind of car drives off and turns', r.kinds > 140 && !r.stuck.length, `${r.kinds} kinds, ${r.stuck.length} bad: ${r.stuck.slice(0, 8).join('; ')}`]);
  real('seconds to 100 km/h', r.to100, 7, 10.5); real('metres to stop from 100', r.brake, 37, 47); real('metres on a wet road', r.wet, 57, 78); real('nose-dive in degrees', Math.abs(r.dive), 0.8, 4); real('20 m/s after a second without gas', r.coast, 18, 19.6); real('reverse', Math.abs(r.reverse), 4, 9);
  const same = (what, v) => checks.push([`turn in a second ${what}`, v > 50 && v < 66, `${f(v)}°, wanted 50 to 66 at any speed`]);
  same('on a wet road at 27.8 m/s', r.rain); same('while braking from 27.8 m/s', r.braking);
  r.turns.forEach((t, i) => { const at = `at ${BENDS[i]} m/s`; same(at, t.h); real(`lean in a bend ${at}`, t.lean, 0.8, 6.5); checks.push([`goes where it points ${at}`, t.slip < 6, `${f(t.slip)}° off, at most 6`]); });
  r.answers.forEach(([on, off], i) => checks.push([`steering answers at once at ${BENDS[i]} m/s`, on <= 0.1 && off <= 0.1, `${f(on * 1000, 0)} ms in, ${f(off * 1000, 0)} ms out, at most 100`]));
  real('handbrake turn in a second', Math.abs(r.slide.at(-1)), 45, 120);
  return { checks, line: `${r.kinds} kinds of car drive, 0-100 in ${f(r.to100, 2)} s, stops from 100 in ${f(r.brake)} m and ${f(r.wet)} m on a wet road, a second of full lock turns ${r.turns.map((t, i) => `${f(t.h, 0)}° at ${BENDS[i]} m/s`).join(', ')}, in rain ${f(r.rain, 0)}°, braking ${f(r.braking, 0)}°, leans ${f(r.turns[1].lean)}°, any kind tilts at most ${f(r.tilt)}°, dives ${f(Math.abs(r.dive))}°, steering answers in ${r.answers.map(([on]) => f(on * 1000, 0)).join('/')} ms, handbrake turn ${f(Math.abs(r.slide.at(-1)), 0)}°` };
}
