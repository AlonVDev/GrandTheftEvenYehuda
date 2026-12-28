// Drives the car on an endless flat plate and compares it with what a real one does. Part of npm run smoke, alone: npm run smoke -- handling

/** Runs in the page. */
const drive = () => {
  const t = window.__test, c = t.ride, P = c.physics, B = c.rigid, { R } = P, H = 300, DT = 1 / 60, real = t.renderer.render, allowed = c.world.allowed;
  t.renderer.render = () => {}; c.world.allowed = (x, y, dx, dy) => [dx, dy];
  const plate = P.world.createCollider(R.ColliderDesc.cuboid(4000, 1, 4000).setTranslation(0, H - 1, 0).setFriction(0.9));
  const none = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0, run: false, jump: false, jumpHeld: false, use: false, map: false }, deg = 180 / Math.PI;
  const step = (a) => { c.step(DT, { ...none, ...a }); P.world.step(); c.read(); }, o = { x: 0, y: 0, z: 0 };
  const put = (v) => {
    B.setTranslation({ x: 0, y: H + 0.05, z: 0 }, true); B.setRotation({ ...o, w: 1 }, true); B.setLinvel(o, true); B.setAngvel(o, true); c.steer = 0;
    for (let i = 0; i < 90; i++) step({});
    B.setLinvel({ x: 0, y: 0, z: v }, true); for (let i = 0; i < 5; i++) step({ moveY: 0.2 });
  };
  const now = () => {
    const l = B.linvel(), q = B.rotation(), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return { v: Math.hypot(l.x, l.z), slip: Math.atan2(l.x * fz - l.z * fx, l.x * fx + l.z * fz) * deg, yaw: B.angvel().y, roll: Math.asin(2 * (q.x * q.y + q.w * q.z)) * deg, pitch: Math.asin(2 * (q.w * q.x - q.y * q.z)) * deg };
  };
  const most = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a), out = {};
  c.driven = true; P.world.step();
  const place = () => { const p = B.translation(); return [p.x, p.y, p.z]; };
  put(0); for (let i = 0; i < 90; i++) step({}); const stood = place(); for (let i = 0; i < 60; i++) step({}); out.creep = Math.hypot(...place().map((v, i) => v - stood[i]));
  let n = 0; while (now().v < 27.8 && n < 1800) { step({ moveY: 1 }); n++; } out.to100 = n * DT;
  put(27.8); const z = B.translation().z; out.dive = 0; for (n = 0; now().v > 0.3 && n < 600; n++) { step({ moveY: -1 }); out.dive = most(out.dive, now().pitch); } out.brake = B.translation().z - z;
  put(3); for (let i = 0; i < 240; i++) step({ moveX: 1, moveY: now().v < 3 ? 0.25 : 0 }); out.circle = (2 * now().v) / Math.abs(now().yaw);
  out.turns = [8, 14, 22, 28].map((v) => {
    put(v); const r = { kmh: Math.round(v * 3.6), g: 0, lean: 0, slip: 0, after: 0 }, yaws = [];
    for (let i = 0; i < 120; i++) { step({ moveX: 1, moveY: now().v < v ? 0.5 : 0 }); const s = now(); yaws.push(Math.abs(s.yaw)); r.lean = most(r.lean, s.roll); r.slip = most(r.slip, s.slip); }
    const end = yaws.slice(-20).reduce((a, x) => a + x, 0) / 20; r.g = (now().v * end) / 9.81; r.answer = yaws.findIndex((x) => x > end * 0.9) * DT;
    for (let i = 0; i < 90; i++) step({ moveY: 0.3 }); r.after = Math.abs(now().yaw) + Math.abs(now().slip) / deg;
    return r;
  });
  put(16); for (let i = 0; i < 50; i++) step({ moveX: 1, jumpHeld: true }); out.slide = Math.abs(now().slip); for (let i = 0; i < 120; i++) step({ moveY: 0.3 }); out.caught = Math.abs(now().slip);
  P.world.removeCollider(plate, false); c.world.allowed = allowed; c.driven = false; t.renderer.render = real;
  return out;
};

export async function handling(page) {
  const r = await page.evaluate(drive), f = (v, d = 1) => v.toFixed(d), g = Math.max(...r.turns.map((t) => t.g)), lean = Math.max(...r.turns.map((t) => Math.abs(t.lean)));
  return {
    line: `0-100 in ${f(r.to100)} s, 100-0 in ${f(r.brake)} m, ${f(g, 2)} g in a bend, leans ${f(lean)}°, dives ${f(Math.abs(r.dive))}°, turns in ${f(r.circle)} m, handbrake slide ${f(r.slide, 0)}°`,
    turns: r.turns,
    checks: [
      ['stands still', r.creep < 0.002, r.creep], ['0-100 km/h like a hatchback', r.to100 > 6.5 && r.to100 < 11, r.to100], ['100-0 km/h in metres', r.brake > 36 && r.brake < 50, r.brake],
      ['holds bends like a real tyre', g > 0.75 && g < 1.1, g], ['leans in a bend', lean > 2 && lean < 6, lean], ['dives when braking', Math.abs(r.dive) > 0.8 && Math.abs(r.dive) < 3.5, r.dive], ['turning circle', r.circle > 8 && r.circle < 13, r.circle],
      ...r.turns.flatMap((t) => [[`answers the wheel at ${t.kmh}`, t.answer < 0.7, t.answer], [`does not spin at ${t.kmh}`, Math.abs(t.slip) < 14, t.slip], [`straightens at ${t.kmh}`, t.after < 0.06, t.after]]),
      ['the handbrake makes it slide', r.slide > 15, r.slide], ['the slide can be caught', r.caught < 5, r.caught],
    ],
  };
}
