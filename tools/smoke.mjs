// npm run smoke: builds the game as it is published and plays it on a desktop, a strong phone and a plain phone: start, walk, drive, language, trees. Also opens the /map page and measures how the car handles. One part: npm run smoke -- phone (or desktop, strong, map, handling)
import { app } from './lib/app.mjs';
import { handling } from './lib/handling.mjs';
import { browser, open, serve } from './lib/page.mjs';
import { malling } from './lib/mall.mjs';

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
  t.me.place(x, 60, -y); t.tiles.around(x, y); // the town loads round the player, so the player goes first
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
const KERBS = [[102.4, -673.7, 1, 0], [102.4, -673.7, 0.6, 1], [168.9, 820, -0.96, 0.27], [337.6, 831.3, 1.3, 0.2]];

/** Drives across kerbs from the road to the pavement, straight and at a flat angle: metres made in 2.5 s each. */
const kerbs = async (places) => {
  const t = window.__test, real = t.renderer.render, out = [];
  t.renderer.render = () => {};
  for (const [x, y, dx, dy] of places) {
    t.ride.driven = false; t.me.place(x, 60, -y); t.tiles.around(x, y); // the town loads round the player, so the player goes first, and on foot
    for (let i = 0; i < 3000 && !t.tiles.complete; i++) { t.tiles.step(); await new Promise((r) => setTimeout(r, 5)); }
    t.frame(1 / 60, {}); // new ground counts from the next step on
    const l = Math.hypot(dx, dy), h = Math.atan2(dx, -dy), b = t.ride.rigid, sx = x - (dx / l) * 6, sy = y - (dy / l) * 6;
    b.setTranslation({ x: sx, y: t.world.ground(sx, 300, -sy, 400) + 0.35, z: -sy }, true); b.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    t.me.place(sx - (dx / l) * 6, t.world.ground(sx - (dx / l) * 6, 300, -sy + (dy / l) * 6, 400) + 0.1, -sy + (dy / l) * 6); t.frame(1 / 60, {});
    t.ride.driven = true; t.ride.health = 1; // the run before may have ended in a wall
    for (let i = 0; i < 150; i++) t.frame(1 / 60, { moveY: 1 });
    out.push(+Math.hypot(t.ride.position.x - sx, -t.ride.position.z - sy).toFixed(1));
  }
  t.ride.driven = false; t.renderer.render = real;
  return out;
};

/** The big map opens from the small one, shows a drawn town in many colours, can be moved and closes again. */
const maps = async () => {
  const t = window.__test, el = (q) => document.querySelector(q), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const small = document.createElement('canvas'), g = small.getContext('2d', { willReadFrequently: true }); small.width = 240; small.height = 160;
  /** Colours in the part of the game's own picture, or of a map's drawing, that lies in a frame. */
  const colors = (c, r = { left: 0, top: 0, width: innerWidth, height: innerHeight }, k = c.width / innerWidth) => { g.clearRect(0, 0, 240, 160); g.drawImage(c, r.left * k, r.top * k, r.width * k, r.height * k, 0, 0, 240, 160); return new Set(new Uint32Array(g.getImageData(0, 0, 240, 160).data.buffer)).size; };
  const own = (q) => { const c = el(q); return colors(c, { left: 0, top: 0, width: c.width, height: c.height }, 1); }, view = el('#view');
  const drawn = async () => { for (let i = 0; i < 200; i++) { await wait(50); if (!t.hud.map.waiting) return; } }, press = async (q) => { el(q).click(); await drawn(); };
  const switches = [...document.querySelectorAll('[data-switch]')].map((b) => b.ariaPressed).join();
  for (let i = 0; i < 100 && !el('#mini').classList.contains('model'); i++) { t.frame(0.02); await wait(50); }
  t.frame(0.02);
  const mini3d = colors(view, el('#mini').getBoundingClientRect());
  await press('#mini');
  const open = !el('#map').hidden, near = colors(view);
  await press('#map [data-do=in]'); await press('#map [data-do=in]'); await press('#map [data-do=in]');
  const world = colors(view), loaded = t.tiles.complete;
  // At the eastern border: town on the left, nothing but mist on the right, in the game's own world and in the model.
  const ends = [];
  for (const distance of [140, 1400]) {
    Object.assign(t.hud.map.model.eye, { x: 1693, y: -155, distance, pitch: 1.5, yaw: 0 }); t.hud.map.redraw(); await drawn();
    ends.push(...[0, 0.85].map((x) => colors(view, { left: innerWidth * x, top: 0, width: innerWidth * 0.15, height: innerHeight })));
  }
  await press('#map [data-switch=big3d]'); await press('#map [data-switch=mini3d]'); await press('#map [data-do=all]');
  const flat = own('#map canvas'), plain = !el('#map').classList.contains('model');
  await press('#map [data-do=close]');
  for (let i = 0; i < 4; i++) t.frame(0.02);
  const miniFlat = own('#mini canvas');
  await press('#mini'); await press('#map [data-switch=big3d]'); await press('#map [data-switch=mini3d]'); await press('#map [data-do=close]');
  return { switches, mini3d, open, near, world, loaded, ends, flat, plain, miniFlat, closed: el('#map').hidden };
};

/** Debug mode: a pin on the big map brings the player, and the car with its driver, to a free spot there; flying goes through walls and lands on the ground. */
/** The car park south of the Karaso centre: most kinds of car stand there; one of them is entered and driven off. */
const carPark = async () => {
  const t = window.__test, G = t.garage, wait = (ms) => new Promise((r) => setTimeout(r, ms)), real = t.renderer.render, x = 853, z = -172.5; t.renderer.render = () => {};
  if (t.ride.driven) t.use();
  const ground = () => t.world.ground(x, 200, z, 300);
  for (let i = 0; i < 1500 && !(t.tiles.complete && t.tiles.under(x, -z) && G.live.length > 1 && G.parked.size > 20); i++) { if (i % 60 === 0) t.me.place(x, (ground() ?? 60) + 0.1, z); t.frame(1 / 60); if (i % 3 === 0) await wait(20); }
  const out = { kinds: new Set([...G.parked].map((p) => p.kind)).size }, car = G.live.find((c) => c !== G.current);
  if (car) {
    const p = car.position, side = p.clone().set(1.7, 0.3, 0).applyQuaternion(car.turn); t.me.place(p.x + side.x, p.y + side.y, p.z + side.z); t.frame(1 / 60);
    t.use(); out.kind = t.ride.kind; out.inside = t.ride.driven && t.ride.kind !== 'leon'; const from = t.ride.position.clone();
    let far = 0; for (const moveY of [1, -1]) for (let i = 0; i < 80; i++) { t.frame(1 / 60, { moveY }); far = Math.max(far, t.ride.position.distanceTo(from)); } out.far = far;
    t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) t.frame(1 / 60, {});
  }
  t.renderer.render = real;
  return out;
};

/** Others drive and walk about; a driven car is stolen, crashed into a wall of its own and dented, a lamp falls, the driver's own view works. */
/** A visit: up to the nearest front door, in, and out again; the door opens and shuts by itself. */
const visit = async () => {
  const t = window.__test, wait = (ms) => new Promise((r) => setTimeout(r, ms)), real = t.renderer.render; t.renderer.render = () => {};
  // Out of the car, and done climbing: whoever still climbs lands beside the car, wherever they were put meanwhile.
  if (t.ride.driven) t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) t.frame(1 / 60, {});
  // Squares of the map come and go after a jump: wait for them, or the house chosen may be on its way out.
  for (let i = 0; i < 1500 && !(t.tiles.complete && i > 30); i++) { t.frame(1 / 60, {}); if (i % 3 === 0) await wait(10); }
  const p = t.me.position, H = t.homes, far = (h) => Math.hypot(h.x - p.x, h.y + p.z), h = [...H.all()].sort((a, b) => far(a) - far(b))[0], out = { homes: [...H.all()].length, id: h?.id }, seen = t.view.inside;
  const place = (d) => { t.me.place(h.x + h.nx * d, h.base + 0.3, -(h.y + h.ny * d)); t.view.behind(Math.atan2(-h.nx, h.ny)); };
  place(0.75); for (let i = 0; i < 1200 && H.state.ready !== h.id; i++) { t.frame(1 / 60, {}); await wait(10); }
  for (let i = 0; i < 60; i++) t.frame(1 / 60, {}); out.door = H.state.turn; out.rooms = H.state.rooms.length;
  for (let i = 0; i < 60; i++) t.frame(1 / 60, { moveY: 0.7 });
  out.inside = H.within?.id === h.id; out.eyes = t.view.inside; out.floor = p.y - h.base;
  t.renderer.render = real; t.frame(1 / 60, {}); out.calls = t.renderer.info.render.calls; t.renderer.render = () => {};
  t.view.behind(Math.atan2(h.nx, -h.ny)); for (let i = 0; i < 110; i++) t.frame(1 / 60, { moveY: 0.7 });
  out.left = !H.within && t.view.inside === seen; place(8); for (let i = 0; i < 90; i++) t.frame(1 / 60, {}); out.shut = H.state.turn;
  // From two steps away the door waits for the key, opens, and shuts at the next one.
  place(2.2); const still = (n) => { for (let i = 0; i < n; i++) t.frame(1 / 60, {}); return H.state.turn; };
  out.key = [still(50), H.door !== null, (t.frame(1 / 60, { open: true }), still(50)), (t.frame(1 / 60, { open: true }), still(50))]; place(8); still(5);
  t.renderer.render = real; return out;
};

/** Into a shop through its door, to the till, buy the second thing on the list, and out again. */
const shopping = async () => {
  const t = window.__test, wait = (ms) => new Promise((r) => setTimeout(r, ms)), real = t.renderer.render, s = t.shops.list.find((q) => q.kind === 'falafel'), p = t.me.position, out = {}; t.renderer.render = () => {};
  const go = (n, a = {}) => { for (let i = 0; i < n; i++) t.frame(1 / 60, a); }, x = s.x + s.nx * 2.2, y = s.y + s.ny * 2.2;
  t.tiles.around(x, y); for (let i = 0; i < 4000 && !(t.tiles.complete && t.tiles.under(x, y)); i++) { t.tiles.step(20); await wait(3); }
  t.me.place(x, t.world.ground(x, s.base + 1.5, -y, 4) + 0.05, -y); const inward = Math.atan2(-s.nx, s.ny); t.view.behind(inward);
  for (let i = 0; i < 1200 && t.shops.ready !== s; i++) { t.frame(1 / 60, {}); await wait(10); }
  out.ready = t.shops.ready === s; go(50); const depth = () => -((p.x - s.x) * s.nx + (-p.z - s.y) * s.ny);
  for (let i = 0; i < 400 && depth() < 1; i++) go(1, { moveY: 0.6 }); out.inside = t.shops.within === s; out.floor = p.y - s.base; out.eyes = t.view.inside; out.hello = !document.getElementById('say').hidden;
  // Round the tables, to where one pays.
  const c = t.shops.pay, off = () => Math.hypot(c[0] - p.x, c[1] + p.z); for (let i = 0; i < 600 && off() > 0.6; i++) { t.view.behind(Math.atan2(c[0] - p.x, -c[1] - p.z)); go(1, { moveY: 0.5 }); } go(5); out.till = t.shops.till === s; out.off = off();
  const till = t.hud.till, had = till.money; t.renderer.render = real; go(1); out.calls = t.renderer.info.render.calls; t.renderer.render = () => {};
  go(1, { open: true }); go(2); out.open = till.open; go(2, { moveY: -1 }); go(2); go(1, { jump: true }); go(3); out.paid = had - till.money; out.bought = till.bought; go(1, { open: true }); out.closed = !till.open;
  const back = () => Math.atan2(s.x - s.ny * 0 - p.x, -s.y - p.z); for (let i = 0; i < 700 && depth() > 0.5; i++) { t.view.behind(back()); go(1, { moveY: 0.5 }); } t.view.behind(inward + Math.PI); go(110, { moveY: 0.6 }); out.left = t.shops.within === null && depth() < -0.3;
  t.renderer.render = real; return out;
};

// Somebody is hit until they go down, and ducking, sprinting and getting tired do what they should.
const fights = async () => {
  const t = window.__test, L = t.life, m = t.me, real = t.renderer.render, out = {}; t.renderer.render = () => {};
  const go = (n, a = {}) => { for (let i = 0; i < n; i++) t.frame(1 / 60, a); };
  L.traffic.most = 0; if (t.ride.driven) t.use(); for (let i = 0; i < 600 && (t.ride.driven || L.boarding.busy); i++) go(1);
  // The square of the map may have gone while the player was elsewhere: until it is there nobody moves.
  m.place(815, 60, -281); for (let i = 0; i < 4000 && !(t.tiles.complete && t.tiles.under(815, 281) && i > 10); i++) { go(1); if (i % 3 === 0) await new Promise((r) => setTimeout(r, 4)); }
  m.place(815, t.world.ground(815, 200, -281, 300) + 0.1, -281); go(60);
  const free = () => L.crowd.walkers.find((w) => w.mode === 'walk' && !w.who.acting.now); for (let i = 0; i < 6000 && !free(); i++) { go(1); if (i % 25 === 0) await new Promise((r) => setTimeout(r, 4)); }
  const f = free(); out.someone = !!f;
  if (f) {
    f.mind = { shaken: 0, brave: false, wait: 9, more: 0, falls: 0, seen: null, last: '' }; let blows = 0, hurt = 0, fell = 0, low = 9, up = false;
    // No lucky blow that knocks somebody down at once: they go down because they are shaken.
    const dice = Math.random; Math.random = () => 0.95;
    for (let k = 0; k < 24 && !fell; k++) {
      const s = Math.sin(m.heading), c = Math.cos(m.heading); f.x = m.position.x + s * 1.1; f.z = m.position.z + c * 1.1; f.y = m.position.y; f.h = m.heading + Math.PI; f.mode = 'cower'; f.t = -99; f.who.acting.low = false; t.view.yaw = m.heading + Math.PI;
      go(1, k % 3 === 2 ? { kick: true } : { hit: true }); if (m.figure.acting.now?.kind === 'hit') blows++;
      for (let i = 0; i < 55; i++) { f.who.acting.down = 0; go(1); if (f.who.acting.now?.kind === 'react') hurt++; if (f.who.acting.floored) { fell = 1; break; } }
    }
    Math.random = dice;
    for (let i = 0; i < 500 && f.who.acting.floored; i++) { go(1); low = Math.min(low, f.who.bones[0].position.y); } up = !f.who.acting.floored;
    Object.assign(out, { blows, hurt, fell, low, up });
  }
  L.crowd.walkers.forEach((w) => { w.mode = 'run'; w.t = 0; w.mind = undefined; }); go(90);
  const top = () => m.tall; go(1, { duck: true }); go(40); out.ducked = [top(), t.camera.position.y - m.position.y]; const p = m.position.clone(); go(60, { moveY: 1 }); out.sneak = m.position.distanceTo(p); go(1, { duck: true }); go(60); out.stood = top();
  m.place(806, t.world.ground(806, 200, -272.4, 300) + 0.1, -272.4); t.view.yaw = -1.93 + Math.PI; go(30);
  let best = 0; for (let i = 0; i < 260; i++) { go(1, { moveY: 1, run: true }); best = Math.max(best, m.speed); } out.best = best;
  // A garden wall shows where it was hit, and after a fall one stands straight again.
  let wall = null; for (const q of L.p.town.stretches()) for (let i = 0, l = q.bays; i < l.length; i += 9) if (l[i + 6] > 1) { const x = (l[i] + l[i + 3]) / 2, z = (l[i + 2] + l[i + 5]) / 2, far = Math.hypot(x - m.position.x, z - m.position.z); if (!wall || far < wall.far) { const n = Math.hypot(l[i + 3] - l[i], l[i + 5] - l[i + 2]) || 1; wall = { x, z, far, nx: -(l[i + 5] - l[i + 2]) / n, nz: (l[i + 3] - l[i]) / n }; } }
  if (wall) {
    const k = (m.position.x - wall.x) * wall.nx + (m.position.z - wall.z) * wall.nz < 0 ? -1 : 1, x = wall.x + wall.nx * k * 0.85, z = wall.z + wall.nz * k * 0.85, was = L.walls.punch.bind(L.walls), marks = []; L.walls.punch = (...a) => { const r = was(...a); marks.push(r); return r; };
    m.place(x, t.world.ground(x, 200, z, 300) + 0.05, z, Math.atan2(-wall.nx * k, -wall.nz * k)); t.view.yaw = m.heading + Math.PI; go(20); for (let i = 0; i < 3; i++) { go(1, { hit: true }); go(50); } L.walls.punch = was; out.marks = marks;
  }
  go(1, { duck: true }); go(30); m.figure.acting.fall(false, 0.2); for (let i = 0; i < 500 && m.figure.acting.now; i++) go(1); go(100); m.figure.model.updateMatrixWorld(true);
  const head = m.position.clone().setFromMatrixPosition(m.figure.bones[3].matrixWorld), hips = m.position.clone().setFromMatrixPosition(m.figure.bones[0].matrixWorld); out.straight = [m.tall, Math.hypot(head.x - hips.x, head.z - hips.z) / (head.y - hips.y)];
  const buttons = ['hit', 'duck'].map((id) => document.getElementById(id)); out.signs = buttons.every((b) => b && b.querySelector('svg'));
  t.renderer.render = real; return out;
};

const streets = async () => {
  const t = window.__test, L = t.life, real = t.renderer.render, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}; t.renderer.render = () => {};
  if (t.ride.driven) t.use();
  t.life.traffic.most = 4;
  t.tiles.around(810, 274); t.me.place(815, 70, -281);
  for (let i = 0; i < 3000 && !(t.tiles.complete && t.tiles.under(815, 281)); i++) { t.tiles.step(); await wait(5); }
  t.me.place(815, t.world.ground(815, 200, -281, 300) + 0.1, -281);
  const went = new Map(); let cars = 0, people = 0;
  // Cars turn up by chance: 25 seconds are nearly always enough, and four times that always.
  for (let i = 0; i < 1500 || (i < 6000 && (cars < 2 || people < 2)); i++) { t.frame(1 / 60, {}); if (i % 25 === 0) await wait(4); for (const { car } of L.traffic.pilots) went.set(car, (went.get(car) ?? 0) + Math.abs(car.speed) / 60); cars = Math.max(cars, L.traffic.pilots.length); people = Math.max(people, L.crowd.walkers.length); }
  Object.assign(out, { cars, people, went: Math.max(0, ...went.values()) });
  // Stolen from its left side, on the crossing of a straight street.
  L.traffic.most = 0; const V = t.me.position.constructor, h = -1.93, at = new V(806, 0, -272.4); at.y = t.world.ground(at.x, 200, at.z, 300) + 0.05;
  const clear = () => { for (const c of [...t.garage.live]) if (c !== t.ride && c.position.distanceTo(at) < 40) { c.pilot = null; t.garage.remove(c); } }; clear();
  const c = t.garage.make('micra', 0x5f7890, at, h); c.pilot = () => ({ moveX: 0, moveY: 0, jumpHeld: true }); c.driver = L.crowd.hire();
  const p = at.clone().set(1.5, 0, -0.6).applyQuaternion(c.turn).add(at); t.me.place(p.x, t.world.ground(p.x, 200, p.z, 300) + 0.05, p.z); t.frame(1 / 60, {});
  t.use(); Object.assign(out, { stolen: t.ride === c && c.driven && !c.pilot, thrown: L.crowd.walkers.some((w) => w.mode !== 'walk') });
  const { R, world } = L.p.physics, f = new V(0, 0, 1).applyQuaternion(c.turn), wall = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(c.position.x + f.x * 5, c.position.y + 1, c.position.z + f.z * 5).setRotation(c.turn)); world.createCollider(R.ColliderDesc.cuboid(3, 2, 0.2), wall); t.frame(1 / 60, {});
  c.rigid.setLinvel({ x: f.x * 13, y: 0, z: f.z * 13 }, true); for (let i = 0; i < 60; i++) t.frame(1 / 60, {});
  Object.assign(out, { dents: c.hits.length, deep: Math.max(0, ...c.hits.map((x) => x.depth)), health: c.health }); world.removeRigidBody(wall);
  // Then something stands at its left, and something behind it: each blow has to show where it was.
  out.places = c.hits.map((x) => [x.at.x, x.at.z]);
  const bb = c.shape.bb;
  for (const [x, z, far] of [[1, 0, bb[3] + 0.6], [0, -1, 1 - bb[2]]]) {
    c.place(at.x, at.y, at.z); c.rigid.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); for (let i = 0; i < 20; i++) t.frame(1 / 60, {});
    const d = new V(x, 0, z).applyQuaternion(c.turn), post = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(c.position.x + d.x * far, c.position.y + 1, c.position.z + d.z * far).setRotation(c.turn)); world.createCollider(R.ColliderDesc.cuboid(0.4, 2, 0.4), post); t.frame(1 / 60, {});
    const n = c.hits.length; c.rigid.setLinvel({ x: d.x * 9, y: 0, z: d.z * 9 }, true); for (let i = 0; i < 45; i++) t.frame(1 / 60, {});
    out.places.push(...c.hits.slice(n).map((p) => [p.at.x, p.at.z])); world.removeRigidBody(post);
  }
  out.sides = [out.places.some((p) => p[1] > 1.2), out.places.some((p) => p[0] > 0.5 && Math.abs(p[1]) < 1.2), out.places.some((p) => p[1] < -1.2)];
  // Garden walls and fences nearby: one of the first few that can be driven at from the street has to open where the car goes through.
  const ends = []; for (const { bays: l } of t.town.stretches()) for (let i = 0; i < l.length; i += 9) { const x = (l[i] + l[i + 3]) / 2, z = (l[i + 2] + l[i + 5]) / 2; if (l[i + 7] > 0.7 && Math.hypot(l[i + 3] - l[i], l[i + 5] - l[i + 2]) > 2.5) ends.push([Math.hypot(x - at.x, z - at.z), x, z, Math.atan2(l[i + 5] - l[i + 2], l[i] - l[i + 3])]); }
  const was = L.walls.opened;
  for (const [, x, z, a] of ends.sort((p, q) => p[0] - q[0]).slice(0, 14)) for (const b of [a, a + Math.PI]) {
    const X = x - Math.sin(b) * 5, Z = z - Math.cos(b) * 5, y = t.world.ground(X, 200, Z, 300), under = t.world.ground(x + Math.sin(b), 200, z + Math.cos(b), 300);
    if (L.walls.opened > was || y === null || under === null || Math.abs(y - under) > 0.4) continue;
    c.place(X, y + 0.1, Z); c.rigid.setRotation({ x: 0, y: Math.sin(b / 2), z: 0, w: Math.cos(b / 2) }, true); t.frame(1 / 60, {}); c.rigid.setLinvel({ x: Math.sin(b) * 17, y: 0, z: Math.cos(b) * 17 }, true); for (let i = 0; i < 30; i++) t.frame(1 / 60, {});
  }
  out.walls = L.walls.opened - was; c.place(at.x, at.y, at.z); c.rigid.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
  t.frame(1 / 60, { view: true }); t.frame(1 / 60, {}); out.eye = t.camera.position.distanceTo(c.position); t.frame(1 / 60, { view: true }); t.frame(1 / 60, {});
  // The nearest lamp: the car stands before it and drives into it.
  let lamp = null, least = 1e9; t.town.field.near({ lamp_green: 1, lamp_modern: 1 }, at.x, at.z, 150, (n, l, i) => { const d = Math.hypot(l[i] - at.x, l[i + 2] - at.z); if (d < least) { least = d; lamp = [l[i], l[i + 1], l[i + 2]]; } });
  if (lamp) { const n = L.street.felled; c.place(lamp[0] - Math.sin(h) * 4, lamp[1] + 0.3, lamp[2] - Math.cos(h) * 4); c.rigid.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); t.frame(1 / 60, {}); c.rigid.setLinvel({ x: Math.sin(h) * 12, y: 0, z: Math.cos(h) * 12 }, true); for (let i = 0; i < 40; i++) t.frame(1 / 60, {}); out.fell = L.street.felled - n; }
  // As battered as it gets, it still drives, once the traffic that came to the crossing meanwhile, and a tree that was knocked over on to it, are out of its way; then its boot is opened from outside, and looked into out of the walker's own eyes.
  clear(); for (let i = 0; i < 9 && L.debris.count; i++) L.debris.update(100); c.health = 0; c.place(at.x, at.y, at.z); c.rigid.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
  // The crossing may still be loading after the drive to the lamp, and until then the car is held.
  for (let i = 0; i < 900 && !(i > 20 && t.tiles.complete && t.tiles.under(at.x, -at.z)); i++) { t.frame(1 / 60, {}); await wait(5); }
  c.place(at.x, at.y, at.z); for (let i = 0; i < 90; i++) t.frame(1 / 60, { moveY: 1 }); out.wreck = c.speed;
  for (let i = 0; i < 200 && Math.abs(c.speed) > 0.2; i++) t.frame(1 / 60, { jumpHeld: true });
  // Out of a leaning car: the walker stands straight, on the ground and beside it.
  t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) t.frame(1 / 60, {}); for (let i = 0; i < 40; i++) t.frame(1 / 60, {});
  const me = t.me.model.rotation; out.left = !t.ride.driven && !t.me.busy; out.stands = [Math.abs(me.x) + Math.abs(me.z), Math.abs(t.me.position.y - (t.world.ground(t.me.position.x, t.me.position.y + 1, t.me.position.z, 9) ?? 99)), t.me.position.distanceTo(c.position)];
  const tail = at.clone().set(0, 0, c.shape.bb[2] - 0.45).applyQuaternion(c.turn).add(c.position); t.me.place(tail.x, t.world.ground(tail.x, 200, tail.z, 300) + 0.05, tail.z); t.frame(1 / 60, {});
  for (let i = 0; i < 400 && !c.dressed.full; i++) { t.frame(1 / 60, {}); await wait(10); }
  // The blow from behind may have sprung it open: then the same key shuts it.
  const sprung = c.standsOpen('boot'); out.lid = c.partAt(t.me.position); t.frame(1 / 60, { open: true }); t.frame(1 / 60, {}); out.lifted = c.standsOpen('boot') !== sprung;
  t.frame(1 / 60, { view: true }); t.frame(1 / 60, {}); out.eyes = t.camera.position.y - t.me.position.y; out.body = t.me.model.visible; t.frame(1 / 60, { view: true }); t.frame(1 / 60, {});
  // Everything breaks: the nearest trees, things and house walls that can be driven at, until one of each gave way.
  const ram = (x, y, z, b, v) => { const X = x - Math.sin(b) * 5, Z = z - Math.cos(b) * 5, g = t.world.ground(X, y + 2, Z, 6); if (g === null || Math.abs(g - y) > 0.7) return; c.place(X, g + 0.1, Z); c.rigid.setRotation({ x: 0, y: Math.sin(b / 2), z: 0, w: Math.cos(b / 2) }, true); t.frame(1 / 60, {}); c.rigid.setLinvel({ x: Math.sin(b) * v, y: 0, z: Math.cos(b) * v }, true); for (let i = 0; i < 24; i++) t.frame(1 / 60, {}); };
  const near = (list) => list.map((p) => [Math.hypot(p[0] - at.x, p[2] - at.z), ...p]).filter((p) => p[0] < 120).sort((p, q) => p[0] - q[0]).slice(0, 10), trees = [], things = [], houses = [], S = L.smash, F = L.felling;
  t.town.field.near(Object.fromEntries(t.town.field.names(/^tree_/).map((n) => [n, 1])), at.x, at.z, 120, (n, l, i) => trees.push([l[i], l[i + 1], l[i + 2]]));
  for (const { things: l } of t.town.stretches()) for (let i = 0; i < l.length; i += 13) if (l[i + 5] > 0.5 && l[i + 8] < 400) things.push([l[i], l[i + 1], l[i + 2]]);
  for (let k = 0; k < 72; k++) { const b = (k * Math.PI) / 36, d = L.p.physics.ray({ x: at.x, y: at.y + 2.6, z: at.z }, { x: Math.sin(b), y: 0, z: Math.cos(b) }, 110, c.rigid); if (d === null) continue; const x = at.x + Math.sin(b) * d, z = at.z + Math.cos(b) * d, X = x - Math.sin(b) * 5, Z = z - Math.cos(b) * 5, g = t.world.ground(X, at.y + 2, Z, 6); if (g === null) continue;
    // Only walls with nothing in front of them: behind a fence a car loses its speed before it gets there.
    const clear = [-0.8, 0, 0.8].map((o) => L.p.physics.ray({ x: X + Math.cos(b) * o, y: g + 0.7, z: Z - Math.sin(b) * o }, { x: Math.sin(b), y: 0, z: Math.cos(b) }, 9, c.rigid) ?? 0); if (Math.min(...clear) > 3.8) houses.push([x, at.y, z, b]); }
  const n = [F.felled, S.things, S.houses];
  for (const [, x, y, z] of near(trees)) for (let b = 0; b < 6 && F.felled === n[0]; b += Math.PI / 2) ram(x, y, z, b, 22);
  for (const [, x, y, z] of near(things)) for (let b = 0; b < 6 && S.things === n[1]; b += Math.PI / 2) ram(x, y, z, b, 17);
  for (const [, x, y, z, b] of near(houses)) if (S.houses === n[2]) ram(x, y, z, b, 17);
  out.broke = [F.felled - n[0], S.things - n[1], S.houses - n[2]];
  // A car without doors from 1936: its full model has to be there, or nothing shows whether you can climb in.
  c.place(c.position.x, c.position.y + 60, c.position.z); c.hold(true); const o = t.garage.make('milano', 0xffffff, at.clone(), h); t.me.place(p.x, t.world.ground(p.x, 200, p.z, 300) + 0.05, p.z);
  for (let i = 0; i < 1500 && !o.dressed.full; i++) { t.frame(1 / 60, {}); await wait(10); }
  // Nobody climbs into a rolling car: it was set down on the road, and stands still sooner or later than its model is there.
  for (let i = 0; i < 600 && Math.abs(o.speed) > 0.05; i++) t.frame(1 / 60, {});
  // It may have rolled on while its model was loading.
  { const X = o.position.x + p.x - at.x, Z = o.position.z + p.z - at.z; t.me.place(X, t.world.ground(X, 200, Z, 300) + 0.05, Z); t.frame(1 / 60, {}); }
  if (o.dressed.full) t.use(); out.open = t.ride === o && o.driven; out.how = { full: !!o.dressed.full, ride: t.ride.kind, driven: o.driven, nearest: t.garage.nearest(t.me.position, 3)?.kind, down: !!t.me.busy, boarding: !!t.life.boarding.busy, speed: +o.speed.toFixed(2), tilt: +o.position.clone().set(0, 1, 0).applyQuaternion(o.turn).y.toFixed(2), away: +o.position.distanceTo(t.me.position).toFixed(2) }; if (o.driven) t.use();
  // Every racing car has a wheel to look over; and light cars get finer nearby, coarser far away.
  out.wheel = !!o.shape.steer;
  const { fleet, fine } = t.garage.kit, spot = [...t.garage.parked.values?.() ?? t.garage.parked][0];
  if (spot) { const see = (d) => { t.me.place(spot.at.x + d, spot.at.y + 1, spot.at.z); for (let i = 0; i < 90; i++) t.frame(1 / 60, {}); return fleet.is[spot.id].level; }; out.near = see(8); out.far = see(fine.reach + 45); out.top = fine.files.length - 1; }
  t.renderer.render = real;
  return out;
};

// The day: by day it is bright, in the evening dark with lamps and windows lit; leaves fall, and later goes to another hour.
const daylight = () => {
  const t = window.__test, out = {}, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = 64; c.height = 36;
  // The middle of the picture, below the sky, as light 0 to 255.
  const see = () => { t.frame(1 / 60, {}); g.drawImage(t.renderer.domElement, 0, 0, 64, 36); const d = g.getImageData(12, 19, 40, 12).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length * 0.75); };
  const real = t.renderer.render, go = (n, a = {}) => { t.renderer.render = () => {}; for (let i = 0; i < n; i++) t.frame(1 / 60, a); t.renderer.render = real; }, lamps = t.scene.getObjectByName('lamps');
  // Under a tree: leaves fall where trees are.
  const f = t.town.field, at = t.me.position, kinds = Object.fromEntries([...f.models.keys()].filter((k) => k.startsWith('tree_')).map((k) => [k, 1])); let best = null;
  f.near(kinds, at.x, at.z, 60, (n, l, i) => { const d = Math.hypot(l[i] - at.x, l[i + 2] - at.z); if (!best || d < best[2]) best = [l[i], l[i + 2], d]; });
  if (best) t.me.place(best[0] + 1.5, (t.world.ground(best[0] + 1.5, 200, best[1], 300) ?? at.y) + 0.05, best[1]);
  go(400); out.leaves = t.scene.getObjectByName('falling leaves').count;
  // Light is compared on a street in the open (the place "street" of data/config/places.json): in the shade of that tree, with a lit shop behind it, night can be the brighter one.
  t.me.place(822, (t.world.ground(822, 200, -271.5, 300) ?? at.y) + 0.05, -271.5); go(200); see(); out.day = see(); out.off = lamps.visible;
  t.clock.hour = 20.5; see(); out.night = see(); out.lamps = lamps.visible ? lamps.geometry.drawRange.count : 0;
  go(1, { later: true }); go(400); out.hour = t.clock.hour; t.clock.hour = 9.5; see(); out.again = see();
  return out;
};

// Clouds: a whole map of the sky is painted, with clouds and with gaps, and the wind moves them on.
const clouds = () => {
  const t = window.__test, k = t.sky.clouds, eye = t.camera.position.clone(), sun = t.sky.toSun, from = k.wind.x;
  // Other tests let time pass without drawing: paint a new one, quickly.
  k.hurry = true; k.row = 0;
  for (let i = 0; i < 90; i++) k.update(1 / 30, eye, sun, sun, false, false);
  const moved = k.wind.x - from, m = k.uniforms.tNew.value, size = m.image.width, target = { ...k.maps }[1].target, px = new Uint8Array(size * size * 4);
  t.renderer.readRenderTargetPixels(target, 0, 0, size, size, px); let sum = 0; for (let i = 3; i < px.length; i += 4) sum += px[i] > 128;
  return { cover: sum / (size * size), moved };
};

// A winter storm and back to a summer's day: every shader of rain, wet streets, umbrellas and other crowns is made and drawn, the road turns slippery, and it all goes away again.
const storm = async () => {
  const t = window.__test, o = t.outdoors, h = t.clock.hour, seen = () => { let n = 0; t.scene.traverseVisible((m) => { if (m.isMesh && m.material.uniforms?.uWet && m.material.transparent) n++; }); return n; };
  o.pick('storm', 'winter', h); o.weather.settle(); for (let i = 0; i < 4; i++) t.frame(1 / 30, {});
  const out = { drops: seen(), road: t.world.road, grass: o.weather.growth.grass, cold: o.weather.warm(h) };
  o.pick('clear', 'summer', h); o.weather.settle(); for (let i = 0; i < 3; i++) t.frame(1 / 30, {});
  return Object.assign(out, { dry: seen(), again: t.world.road, straw: o.weather.growth.grass, warm: o.weather.warm(h) });
};

// Out of one's own eyes: standing, walking, getting into a car, driving, getting out. The head moves, a little, and the eyes never jump.
const ownEyes = async () => {
  const t = window.__test, c = t.camera, v = t.view, was = v.inside, real = t.renderer.render, car = t.ride, out = { jump: 0, turn: 0, bob: 0, off: 0, left: 0, doors: 0, seat: 0, back: false };
  const P = c.position.clone(), Q = c.quaternion.clone(), side = c.position.clone().set(2.1, 0, -0.8).applyQuaternion(car.turn).add(car.position);
  t.renderer.render = () => {}; v.inside = true;
  // The square of the map may have gone while the player was elsewhere: wait for it, and for the car to stand on it.
  let still = 0;
  for (let i = 0; i < 4000 && !(t.tiles.complete && i > 30 && still > 20); i++) { still = Math.abs(car.position.y - (t.world.ground(car.position.x, car.position.y + 1, car.position.z, 300) ?? -99)) < 0.6 && car.velocity.length() < 0.1 ? still + 1 : 0; side.set(2.1, 0, -0.8).applyQuaternion(car.turn).add(car.position); t.me.place(side.x, car.position.y + 0.2, side.z); t.frame(1 / 60, {}); if (i % 3 === 0) await new Promise((r) => setTimeout(r, 10)); }
  t.me.place(side.x, t.world.ground(side.x, 200, side.z, 300) + 0.05, side.z);
  const go = (n, a = {}, see = () => {}) => { for (let i = 0; i < n; i++) { P.copy(c.position); Q.copy(c.quaternion); t.frame(1 / 60, a); const d = P.distanceTo(c.position), move = t.ride.driven ? Math.abs(t.ride.speed) / 60 : t.me.speed / 60; if (d - move > out.jump) { out.jump = d - move; out.where = `${v.doing} ${i} of ${n}, at ${[P, c.position, t.me.position, t.ride.position].map((q) => q.toArray().map((x) => x.toFixed(2)).join(" ")).join(" | ")}, ${t.ride.kind}`; } out.turn = Math.max(out.turn, Q.angleTo(c.quaternion)); see(); } };
  t.frame(1 / 60, {}); t.frame(1 / 60, {}); v.jump(); t.frame(1 / 60, {}); go(30);
  // Both hands stay on the rim, and the wheel turns the way the car does.
  const wheel = c.position.clone(), hand = c.position.clone(), hold = () => { const r = t.ride, m = r.dressed.full?.rim, h = r.hands; if (!m) return; out.left = Math.max(out.left, h.angle * Math.sign(r.steering)); wheel.copy(m.middle).applyQuaternion(r.turn).add(r.position); for (const [i, b] of [[0, 6], [1, 9]]) if (h.hands[i].k === 1 && h.lever === 0) { const d = hand.setFromMatrixPosition(t.me.figure.bones[b].matrixWorld).distanceTo(wheel); if (h.reach < 0.45 && t.ride.driven) out.off = Math.max(out.off, Math.abs(d - m.far[0])); } };
  let lo = 9, hi = -9, flat = 0, floor = t.me.position.y; go(25, { moveY: -1 });
  // Only on even ground: down a kerb the knees give way too.
  go(80, { moveY: -1 }, () => { const y = c.position.y - t.me.position.y; flat = Math.abs(t.me.position.y - floor) < 0.004 ? flat + 1 : 0; floor = t.me.position.y; if (flat < 25) return; lo = Math.min(lo, y); hi = Math.max(hi, y); }); out.bob = Math.max(0, hi - lo);
  t.me.place(side.x, t.world.ground(side.x, 200, side.z, 300) + 0.05, side.z); for (let i = 0; i < 40; i++) t.frame(1 / 60, {}); // until he has landed
  go(1, { use: true }); go(500, {}, () => { if (v.doing === 'door') out.doors++; }); out.in = t.ride.driven; out.kind = v.doing;
  const stood = t.ride.position.clone(); go(60, { moveY: 1, moveX: -0.4 }, () => { hold(); out.seat = Math.max(out.seat, v.nods.off.length()); out.fast = Math.max(out.fast ?? 0, Math.abs(t.ride.speed)); }); out.went = stood.distanceTo(t.ride.position); go(60, { moveY: -1 }); go(120);
  // Back where there is room beside the door to get out.
  t.ride.place(stood.x, stood.y + 0.1, stood.z); for (let i = 0; i < 90; i++) t.frame(1 / 60, {}); go(1, { use: true }); go(400);
  out.back = !t.ride.driven && v.doing === 'foot'; v.inside = was; t.renderer.render = real; v.jump(); t.frame(1 / 60, {});
  return out;
};

/** A car of its own is hit all round: it loses mirrors, panes, bumpers and wheels, one wheel stays on every axle, and it still drives; mended it has every triangle again. */
const wreck = async () => {
  const t = window.__test, G = t.garage, real = t.renderer.render, was = t.ride, V = t.camera.position.constructor; t.renderer.render = () => {};
  const go = async (n, a = {}, until = () => false) => { for (let i = 0; i < n && !until(); i++) { t.frame(1 / 60, a); if (i % 3 === 0) await new Promise((r) => setTimeout(r, 10)); } };
  const at = was.position.clone(), turn = was.turn.clone(), side = new V(3, 0.2, 0).applyQuaternion(turn).add(at), h = Math.atan2(2 * (turn.w * turn.y + turn.x * turn.z), 1 - 2 * (turn.x ** 2 + turn.y ** 2));
  G.remove(was); const c = G.make('leon', 0xa01018, at.clone().setY(at.y + 0.3), h); G.live.splice(G.live.indexOf(c), 1); G.live.unshift(c);
  t.me.place(side.x, side.y, side.z); await go(1500, {}, () => !!c.dressed.full);
  const m = c.dressed.full, B = c.shape.bb, sum = () => m.joined.reduce((s, { mesh }) => mesh.geometry.index.array.reduce((q, i) => (q * 31 + i) >>> 0, s), 7), whole = sum();
  for (const [a, d] of [[[B[3] * 0.8, 0.6, B[5]], [0, 0, -1]], [[B[0] * 0.8, 0.6, B[2]], [0, 0, 1]], [[B[3], 0.7, 0.2], [-1, 0, 0]], [[B[0], 0.7, 0.2], [1, 0, 0]]]) { c.sore = 0; c.hurt(new V(...a), new V(...d), 19, 1, null); t.frame(1 / 60, {}); }
  const w = c.wreck, broken = sum(), out = { off: w.off.size, burst: [...w.panes.values()].filter((v) => v === 'burst').length, wheels: w.wheels.filter((v) => v === 'off').length, axles: (w.wheels[0] !== 'off' || w.wheels[1] !== 'off') && (w.wheels[2] !== 'off' || w.wheels[3] !== 'off'), fire: w.burning !== null, broken: broken !== whole };
  G.enter(c); c.place(at.x, at.y, at.z); await go(120, { moveY: 1 }); c.driven = false; let far = 0; far = at.distanceTo(c.position); out.far = far;
  m.mend(); out.mended = sum() === whole; t.renderer.render = real; return out;
};

const debug = async () => {
  const t = window.__test, el = (q) => document.querySelector(q), wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
  const settle = async () => { for (let i = 0; i < 400; i++) { t.frame(1 / 60); if (el('#travel').hidden && i > 2) break; await wait(20); } for (let i = 0; i < 90; i++) t.frame(1 / 60); };
  const real = t.renderer.render; t.renderer.render = () => {}; // only where things are is asked here
  const gap = (p) => p.y - (t.world.ground(p.x, p.y + 1, p.z, 60) ?? -99);
  t.frame(1 / 60, { fly: true }); out.off = t.me.flying;
  el('#mini').click(); el('[data-switch=debug]').click();
  const go = async (x, z) => { if (el('#map').hidden) el('#mini').click(); const page = t.hud.map.page; page.x = x; page.y = z; do await wait(50); while (t.hud.map.waiting); /* a pin lands where the last drawn picture looks */ t.hud.map.accept(); out.link = el('.go').hidden ? '' : el('.go a').href; el('[data-do=go]').click(); await settle(); };
  const away = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  await go(600, -900); out.foot = [away(t.me.position, 600, -900), gap(t.me.position)];
  // A tile sent by the data map: the middle of the one round 810 east, 274 north.
  location.hash = '#tile=625908/424889'; await wait(50); await settle(); out.sent = [away(t.me.position, 810, -274), gap(t.me.position), location.hash];
  await go(4000, -900); out.beyond = t.world.toEdge(t.me.position.x, -t.me.position.z);
  const m = t.me, start = m.position.clone();
  t.frame(1 / 60, { fly: true }); out.flying = m.flying;
  for (let i = 0; i < 60; i++) t.frame(1 / 60, { jumpHeld: true });
  out.up = m.position.y - start.y;
  t.view.yaw = Math.PI / 2; t.view.pitch = 0.2;
  for (let i = 0; i < 120; i++) t.frame(1 / 60, { moveY: 1, run: true });
  out.far = Math.hypot(m.position.x - start.x, m.position.z - start.z);
  t.frame(1 / 60, { fly: true }); await settle(); out.landed = [m.flying, gap(m.position)];
  await go(t.ride.position.x, t.ride.position.z);
  for (let i = 0; i < 3 && !t.ride.driven; i++) { m.place(t.ride.position.x + 2, t.ride.position.y + 0.3, t.ride.position.z); t.frame(1 / 60); t.use(); }
  await go(700, 400); out.car = [t.ride.driven, away(t.ride.position, 700, 400), gap(t.ride.position)];
  t.use();
  el('#mini').click(); el('[data-switch=debug]').click(); el('[data-do=close]').click();
  t.renderer.render = real;
  return out;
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
      t.life.traffic.most = 0; // an empty street for the first part
      const go = (n, a) => { for (let i = 0; i < n; i++) t.frame(1 / 60, a); };
      go(30, {});
      const a = at(t.me); go(120, { moveY: 1 }); const b = at(t.me); go(120, { moveY: 1, run: true }); const c = at(t.me);
      const ground = t.world.ground(c[0], c[1] + 1, c[2], 5);
      const door = { x: t.ride.position.x + 1.3, z: t.ride.position.z + 1.6 };
      t.me.place(door.x, t.world.ground(door.x, 200, door.z, 300) + 0.05, door.z); go(5, {}); t.use();
      const inside = t.ride.driven, d = at(t.ride), y0 = t.ride.position.y; go(240, { moveY: 1 }); const e = at(t.ride), speed = t.ride.speed;
      go(240, { moveY: -1 }); go(30, {}); t.use(); for (let i = 0; i < 400 && (t.ride.driven || t.life.boarding.busy); i++) go(1, {}); go(10, {});
      draws = false; const seen = (0, eval)('(' + check + ')')(); draws = true; go(1, {}); const calls = t.renderer.info.render.calls;
      return { walk: far(a, b), run: far(b, c), gap: ground === null ? 99 : Math.abs(c[1] - ground), inside, drive: far(d, e), speed, drop: Math.abs(e[1] - y0), out: !t.ride.driven, calls, ...seen };
    }, vanished.toString());
    const over = await page.evaluate(kerbs, KERBS);
    // One tile fails the first time it is asked for: the game must fetch it again and say nothing.
    let broken = 0;
    await page.context().route('**/world/t_*.json', (r) => (broken++ ? r.continue() : r.abort()));
    const edge = await page.evaluate(border, [401, 2816, 7, 9]);
    const map = await page.evaluate(maps), pins = await page.evaluate(debug), lot = await page.evaluate(carPark), home = await page.evaluate(visit), shop = await page.evaluate(shopping), mall = await page.evaluate(malling), life = await page.evaluate(streets), fight = await page.evaluate(fights), sky = await page.evaluate(daylight), own = await page.evaluate(ownEyes), above = size === 'phone' ? await page.evaluate(clouds) : null, hurt = await page.evaluate(wreck), rain = await page.evaluate(storm);
    const hud = await page.evaluate(() => ({ start: document.getElementById('start').hidden, touch: !document.getElementById('touch').hidden }));
    const bad = wanted([
      ['Hebrew is right to left', ui.dir === 'rtl' && /[א-ת]/.test(ui.title), JSON.stringify(ui)], ['English is left to right', en[0] === 'ltr' && /[A-Z]/.test(en[1]), en],
      ['walks 2 s', r.walk > 2.5 && r.walk < 5, r.walk], ['runs 2 s', r.run > 6 && r.run < 13, r.run], ['stands on the ground', r.gap < 0.25, r.gap],
      ['others drive and walk', life.cars > 1 && life.people > 1 && life.went > 25, JSON.stringify(life)], ['a car is stolen, its driver thrown out', life.stolen && life.thrown, JSON.stringify(life)], ['a crash dents the car', life.dents > 0 && life.deep > 0.1 && life.health < 1, JSON.stringify(life)],
      ['dents are where it was hit: front, left, back', life.sides.every(Boolean), JSON.stringify(life.places)], ['a wall opens where a car goes through', life.walls > 0, life.walls], ['stands straight beside the car', life.stands[0] < 0.01 && life.stands[1] < 0.3 && life.stands[2] < 4, life.stands.join(' ')],
      ['somebody is hit, goes down and gets up', fight.someone && fight.blows > 1 && fight.hurt > 0 && fight.fell === 1 && fight.low < 0.3 && fight.up, JSON.stringify(fight)], ['ducks, sneaks, stands up and sprints', fight.ducked[0] < 1.4 && fight.sneak > 0.5 && fight.sneak < 1.6 && fight.stood > 1.7 && fight.best > 6, JSON.stringify(fight)], ['a wall shows where it was hit', fight.marks?.includes('wall'), JSON.stringify(fight)], ['stands straight after a fall', fight.straight[0] > 1.7 && fight.straight[1] < 0.15, JSON.stringify(fight)], ['fist and duck have buttons', fight.signs, fight.signs],
      ["the driver's view", life.eye < 1.8, life.eye], ['a wreck still drives', life.wreck > 4, life.wreck], ['mirrors, panes, bumpers and wheels come off, it still drives and can be mended', hurt.off >= 3 && hurt.burst >= 4 && hurt.wheels >= 1 && hurt.axles && hurt.fire && hurt.broken && hurt.mended, JSON.stringify(hurt)], ['the boot opens from outside', life.lid === 'boot' && life.lifted, `${life.lid} ${life.lifted}`], ['first person on foot', Math.abs(life.eyes - 1.64) < 0.1 && life.body, life.eyes], ['a lamp bends', life.fell > 0, life.fell], ['a tree falls, a thing flies apart and a house gets a crater', life.broke.every((k) => k > 0), life.broke.join(' ')], ['gets out of the stolen car', life.left, life.left], ['climbs into a car without doors', life.open, JSON.stringify(life.how)], ['a racing car has a steering wheel', life.wheel, life.wheel], ['cars are fine nearby and light far away', life.near === life.top && life.far === 0, `${life.near} ${life.far} of ${life.top}`],
      ['gets in the car', r.inside, r.inside], ['drives 4 s without hitting anything', r.drive > 28, r.drive], ['the car stays on the road', r.drop < 5, r.drop], ['gets out', r.out, r.out],
      ['draws', r.calls > 20, r.calls], ['trees never vanish while moving', r.trees > 50 && !r.lost, `${r.lost} of ${r.trees}`], ['drives over kerbs', over.every((d) => d > 7), over.join(' ')], ['a failed tile is fetched again', broken > 1 && edge.loaded, broken], ['the far end of the town loads', edge.loaded && edge.stands, JSON.stringify(edge)], ['tiles left behind are dropped', !edge.kept, edge.kept], ['stops at the border', edge.least > 0.3 && edge.least < 3, edge.least], ['the maps draw the town, in 3D and flat', map.switches === 'true,true,false' && map.mini3d > 20 && map.open && map.near > 200 && map.world > 200 && map.loaded && map.ends[0] > 200 && map.ends[1] < 12 && map.ends[2] > 20 && map.ends[3] < 12 && map.flat > 20 && map.plain && map.miniFlat > 5 && map.closed, JSON.stringify(map)],
      ['own eyes go with the steps, into a car and out again without a jump', own.bob > 0.008 && own.bob < 0.12 && own.doors > 40 && own.in && own.seat > 0.004 && own.back && own.jump < 0.1 && own.turn < 0.2, JSON.stringify(own)],
      ['the driver holds the rim, and the wheel turns the way the car does', own.off > 0 && own.off < 0.13 && own.left > 0.3, JSON.stringify(own)],
      ['clouds stand in the sky, with gaps, and the wind moves them', !above || (above.cover > 0.05 && above.cover < 0.8 && above.moved > 5), JSON.stringify(above)],
      ['it is bright by day and dark at night', sky.day > 50 && sky.night > 2 && sky.night < sky.day * 0.6 && sky.again > sky.night * 1.6, JSON.stringify(sky)], ['lamps burn only at night', !sky.off && sky.lamps > 3, JSON.stringify(sky)], ['leaves fall', sky.leaves > 3, sky.leaves], ['T goes on to the next part of the day', Math.abs(sky.hour - 6.25) < 0.1, sky.hour],
      ['a winter storm falls, wets the road and goes away', rain.drops > 0 && rain.road < 0.76 && rain.grass > 0.8 && rain.cold < 18 && !rain.dry && rain.again === 1 && rain.straw < 0.1 && rain.warm > 22, JSON.stringify(rain)],
      ['a shop can be entered, sells, and lets one out', shop.ready && shop.inside && Math.abs(shop.floor) < 0.2 && shop.eyes && shop.hello && shop.till && shop.open && shop.paid === 14 && shop.bought === 1 && shop.closed && shop.left, JSON.stringify(shop)],
      ['the mall is walked into from the street, its doors open by themselves', mall.ready && mall.shut === 0 && mall.open > 0.9 && mall.within && mall.hall, JSON.stringify(mall)], ['every shop of the mall is reached and sells', !mall.missed.length && !mall.stuck && mall.paid > 0, JSON.stringify(mall)], ['the stairs lead to the cinema', mall.up && Math.abs(mall.high - 3.7) < 0.1 && mall.foyer && mall.eyes, JSON.stringify(mall)],
      ['a house opens its door', home.door === 1 && home.rooms > 0, JSON.stringify(home)], ['one walks in and sees with his own eyes', home.inside && home.eyes && Math.abs(home.floor) < 0.2, JSON.stringify(home)], ['a key opens and shuts the door', String(home.key) === '0,true,1,0', JSON.stringify(home)], ['one walks out and the door shuts', home.left && home.shut === 0, JSON.stringify(home)],
      ['no flying without debug mode', !pins.off, pins.off], ['teleports on foot', pins.foot[0] < 90 && Math.abs(pins.foot[1]) < 0.3, pins.foot], ['a pin links to its tile on the data map', /\/map\/#tile=\d+\/\d+$/.test(pins.link), pins.link], ['a tile sent by the data map is a place to go to', pins.sent[0] < 60 && Math.abs(pins.sent[1]) < 0.3 && !pins.sent[2], pins.sent], ['a place beyond the border is moved inside', pins.beyond > 0, pins.beyond], ['flies', pins.flying && pins.up > 5 && pins.far > 40, JSON.stringify(pins)], ['lands', !pins.landed[0] && Math.abs(pins.landed[1]) < 0.3, pins.landed], ['teleports with the car', pins.car[0] && pins.car[1] < 90 && Math.abs(pins.car[2]) < 0.6, pins.car], ['the car park is full', lot.kinds > 15, lot.kinds], ['another car can be entered and driven', lot.inside && lot.far > 1.5, JSON.stringify(lot)], ['start screen closes', hud.start, hud.start], ['touch buttons only on phones', hud.touch === (size !== 'desktop'), hud.touch], ['no errors on the page', !g.errors.length, g.errors.slice(0, 3).join(' | ')],
    ]);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${size}: walked ${r.walk.toFixed(1)} m, ran ${r.run.toFixed(1)} m, drove ${r.drive.toFixed(0)} m to ${(r.speed * 3.6).toFixed(0)} km/h, over kerbs ${over.join(" ")} m`);
    for (const l of bad) console.log('  ' + l);
    return !bad.length;
  } finally { await g.close(); }
}

/** The search of the /map page: a shop by a part of its name, a street, and a house by its number. */
async function searching(page) {
  const top = (text) => page.fill('#find', text).then(() => page.textContent('#hits [role=option] span')), picture = () => page.evaluate(() => document.getElementById('map').toDataURL());
  const before = await picture(), shop = await top('סטופ'), street = await top('השומרון'), house = await top('השומרון 6');
  await page.press('#find', 'Enter');
  await page.waitForTimeout(500);
  return { shop: shop === 'סטופמרקט', street: street === 'השומרון', house: house === 'השומרון 6' && (await page.textContent('#found')) === house, moved: (await picture()) !== before };
}

/** "Images and data" on the /map page, with one made-up photo: a tap on its name brings the map there, a switch draws its file. */
async function usedSection(page) {
  const picture = () => page.evaluate(() => document.getElementById('map').toDataURL());
  const closed = await page.evaluate(() => !document.getElementById('used').open && document.querySelectorAll('#used details').length === 0);
  await page.click('#used > summary');
  await page.waitForSelector('#used .photos button');
  await page.click('#used .photos button');
  await page.click('#fit'); // the search before this left the map close to one house, where no tree may be
  await page.waitForTimeout(400);
  const before = await picture();
  await page.click('#used details:nth-of-type(2) > summary');
  await page.check('[name=used_wc_trees]');
  let drawn = false;
  for (let i = 0; i < 40 && !drawn; i++) { await page.waitForTimeout(100); drawn = (await picture()) !== before; }
  return { closed, drawn, ...(await page.evaluate(() => ({ files: document.querySelectorAll('#used .file').length, sources: document.querySelectorAll('#used .sources li').length, picked: !!document.querySelector('#used .photos .picked') }))) };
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
    const place = { id: 'test', page: 'https://example.org/', title: 'Test', author: 'unknown', licence: 'unknown', taken: null, at: [1690, -160], heading: 90, sure: 'near', copy: null };
    await page.route('**/used*.json', async (r) => { const body = await (await r.fetch()).json(); return r.fulfill({ json: body.photos ? { ...body, photos: [place] } : body }); });
    try {
      await page.goto(`${url}map/?lang=he`);
      await page.waitForFunction(() => document.querySelectorAll('#layers input').length > 8 && /\d/.test(document.getElementById('saved').textContent), null, { timeout: 30000 });
      await page.waitForTimeout(800);
      const shades = await page.evaluate(() => { const c = document.getElementById('map'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; });
      await page.touchscreen.tap(200, 380);
      const ui = await page.evaluate(() => ({ dir: document.documentElement.dir, facts: document.querySelectorAll('#facts dt').length, failed: !document.getElementById('failed').hidden, street: document.getElementById('street_link').href }));
      await page.click('#lang');
      const en = await page.evaluate(() => document.documentElement.dir + document.querySelector('h1').textContent);
      await page.evaluate(() => { location.hash = '#tile=625908/424889'; });
      await page.waitForTimeout(200);
      const sent = await page.evaluate(() => ({ facts: document.getElementById('facts').textContent, link: document.getElementById('game_link').href, hash: location.hash }));
      const found = await searching(page), used = await usedSection(page);
      bad.push(...wanted([['map draws', shades > 20, shades], ['a tap tells about the square', ui.facts >= 4, ui.facts], ['Hebrew is right to left', ui.dir === 'rtl', ui.dir], ['English is left to right', en === 'ltrData map', en], ['a tap offers Street View of that place', /map_action=pano&viewpoint=32\.\d+,34\.\d+$/.test(ui.street), ui.street], ['a tile sent by the game is picked, with a way back', sent.facts.includes('20/625908/424889.jpg') && sent.link === `${url}#tile=625908/424889` && !sent.hash, JSON.stringify(sent)], ['search finds a shop, a street and a house', found.shop && found.street && found.house && found.moved, JSON.stringify(found)], ['images and data: closed, then lists, draws and finds a photo', used.closed && used.files > 30 && used.sources > 5 && used.drawn && used.picked, JSON.stringify(used)], ['no failure note', !ui.failed, ui.failed], [photos ? 'asks for the photos' : 'asks once for photos that are not there', photos ? asked > 1 : asked === 1, asked], ['no errors on the map page', !errors.length, errors.slice(0, 3).join(' | ')]]));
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

/** The game in the hand: fingers on a phone, and the app that starts without a network. */
async function hand(b, url) {
  const r = await app(b, url), bad = wanted(r.checks);
  console.log(`${bad.length ? 'FAIL' : 'PASS'} app: ${r.line}`);
  for (const l of bad) console.log('  ' + l);
  return !bad.length;
}

const server = await serve(true);
const todo = process.argv[2] ? [process.argv[2]] : ['desktop', 'strong', 'phone', 'map', 'handling', 'app'], one = (b, s) => (s === 'map' ? map(b, server.url) : s === 'handling' ? feel(b, server.url) : s === 'app' ? hand(b, server.url) : play(b, server.url, s));
let ok = true;
// Two browsers at a time: they draw without a graphics card, and more of them starve each other until one gives up.
const run = async () => { const b = await browser(); try { for (let s = todo.shift(); s; s = todo.shift()) ok = (await one(b, s).catch((e) => { console.log(`FAIL ${s}: ${String(e).slice(0, 600)}`); return false; })) && ok; } finally { await b.close(); } };
try { await Promise.all([run(), run()]); } finally { await server.close(); }
process.exit(ok ? 0 : 1);
