// Starts the game: loads, puts the pieces together and runs the frame loop.
import * as THREE from 'three';
import playArea from '../data/in/gey/playarea.json';
import { Car } from './game/car.ts';
import { ChaseCamera } from './game/camera.ts';
import { openMoves } from './game/clips.ts';
import { BOOK } from './game/carbook.ts';
import { SPECS } from './game/carspecs.ts';
import { CAR, VIEW } from './game/config.ts';
import { Clock } from './game/clock.ts';
import { Outdoors } from './game/outdoors.ts';
import { type SeasonChoice, Weather, type WeatherChoice } from './game/weather.ts';
import { Travel } from './game/travel.ts';
import { Homes } from './game/homes.ts';
import type { Crowd } from './game/crowd.ts';
import { Mall } from './game/mall.ts';
import { Shops } from './game/shops.ts';
import { Life } from './game/life.ts';
import { Dash } from './render/dash.ts';
import type { CarPart } from './render/carmodel.ts';
import { Garage, type Spot } from './game/garage.ts';
import { Person } from './game/person.ts';
import { type Actions, Input, NO_ACTIONS } from './input/input.ts';
import { Air } from './render/air.ts';
import { Assets } from './render/assets.ts';
import { Border } from './render/border.ts';
import { EYES, ownBody } from './render/eyes.ts';
import { Lamps } from './render/lamps.ts';
import { LampShades } from './render/lampshade.ts';
import { CarModel } from './render/carmodel.ts';
import { Grains } from './render/grains.ts';
import { Grass, GroundMap } from './render/grass.ts';
import { Tracks } from './render/tracks.ts';
import { Post } from './render/post.ts';
import { Governor, pickQuality } from './render/quality.ts';
import { shadeFirst } from './render/uses.ts';
import { Fleet, type FleetIndex } from './render/fleet.ts';
import { richPeople } from './render/people.ts';
import { LIGHT } from './render/light.ts';
import { LIT } from './render/lit.ts';
import { Mirror } from './render/mirror.ts';
import { RearView } from './render/rearview.ts';
import { Rain } from './render/rain.ts';
import { Rooms } from './render/rooms.ts';
import { Sky, patchLights } from './render/sky.ts';
import { toneCurve } from './render/tone.ts';
import { Town } from './render/town.ts';
import { TownModel3D } from './render/townmodel.ts';
import type { XY } from './world/geom.ts';
import { Heights } from './world/heights.ts';
import { Tiles } from './world/load.ts';
import { Physics, STEP } from './world/physics.ts';
import { loadPlan } from './world/plan.ts';
import { PlayArea } from './world/playarea.ts';
import { type Home, World } from './world/query.ts';
import { SOFT } from './world/soft.ts';
import type { RoadGraph } from './world/roadgraph.ts';
import type { WorldIndex } from './world/schema.gen.ts';
import { TAB, takeTile, tileMiddle } from './map/link.ts';
import { installTest } from './test.ts';
import { App } from './ui/app.ts';
import { Hud } from './ui/hud.ts';
import type { Player } from './ui/minimap.ts';
import { START_FAILED } from './ui/text.ts';

/** The car waits at the kerb: x, y (data frame) and heading, in line with the street so that it can drive straight off. */
const PARKED = [810.7, 274.1, -1.93] as const;
/** People in the streets, White City's numbers. Phones take the first four, strong phones and tablets eight, computers all. */
const WALKERS = ['M07', 'F02', 'M05', 'F06', 'M01', 'F14', 'M12', 'F09', 'F10', 'M11', 'F12', 'M09', 'F01', 'M10', 'F07', 'M04', 'F05', 'M02'];
const ASKED = new URLSearchParams(location.search), TEST = ASKED.has('test');
const BASE = import.meta.env.BASE_URL;

async function start() {
  performance.setResourceTimingBufferSize(4000);
  const hud = new Hud(), canvas = document.getElementById('view') as HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: TEST, powerPreference: 'high-performance' }); } catch { hud.fail('no_webgl'); return; }
  const q = pickQuality(renderer), area = new PlayArea(playArea.ring as XY[]), border = new Border(area.poly, (x, y) => area.signed(x, y).d);
  // Light phones draw straight to the screen; only the big map's close view needs the extra step.
  let post = q.shading ? new Post(renderer, q, border) : null;
  patchLights(q); richPeople(!q.phone);
  toneCurve(renderer, LIGHT.exposure);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; shadeFirst(renderer);
  // Asking the graphics card whether a shader is right makes it finish at once, which is a jerk in the game.
  renderer.debug.checkShaderErrors = TEST && new URLSearchParams(location.search).get('shaders') !== 'trust';
  renderer.info.autoReset = false;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEW.foot.fov, 1, VIEW.near, VIEW.far), assets = new Assets(q, BASE);
  assets.onProgress = (s) => hud.progress(s);
  const index = await assets.json<WorldIndex>('world/index.json');
  const [physics, person, car] = await Promise.all([Physics.create(), assets.model(`people/player${q.joined ? '_m' : q.suffix}.glb`), assets.model(`cars/leon${q.suffix}.glb`), assets.textures(), assets.file('people/moves.bin').then(openMoves)]);
  const sky = new Sky(renderer, scene, q), weather = new Weather();
  // The browser tests need the same weather every time: a clear summer's day, or what the address asks for.
  if (TEST) weather.pick((ASKED.get('weather') ?? 'clear') as WeatherChoice, (ASKED.get('season') ?? 'summer') as SeasonChoice, LIGHT.start); else weather.pick(hud.settings.choice('weather'), hud.settings.choice('season'), LIGHT.start);
  const town = new Town(scene, assets, q, index, border), tiles = new Tiles(index, BASE, q.town.reach), world = new World(physics, area, index.size);
  for (const k of ['glass', 'shop'] as const) town.surfaces.material[k].envMap = sky.street;
  const map = new GroundMap(index.landmarks[0].street, q.ground[0], q.ground[1], q.phone), tracks = new Tracks(...q.earth.tracks);
  const rooms = new Rooms(scene, q.phone), build = (h: Home) => tiles.inside(h, q.tier === 'desktop', !q.phone);
  const homes = new Homes(physics, town, rooms, scene, build), shops = new Shops(physics, town, rooms, scene, () => crowd, sky.street, !q.phone, build), mall = new Mall(physics, town, rooms, scene, () => crowd, sky.street, q.phone, build); let crowd: Crowd | null = null;
  tiles.onTile = (t) => [() => { town.add(t); world.soft.add(t.key, t.soft); map.stale = true; }, ...physics.addTile(t), () => homes.add(t.key, t.homes)];
  tiles.onDrop = (k) => { homes.drop(k); shops.drop(k); mall.drop(k); town.drop(k); world.soft.drop(k); physics.dropTile(k); };
  tiles.onError = () => hud.fail('failed');
  tiles.around(index.spawn[0], index.spawn[1]);
  const distant = tiles.far(q.town.block, q.town.land), [, solid, picture] = await Promise.all([town.models(renderer, weather.day), town.landmark(), assets.land()]);
  const built = await distant, far = town.far(built, picture), land = new Heights(built.land, index, q.town.land);
  physics.landmark(solid.pos, solid.idx);
  while (!tiles.complete) { tiles.step(20); await new Promise((r) => setTimeout(r, 0)); }
  physics.world.step();
  const grass = new Grass(scene, q, map, town.surfaces, assets.tex.lawn_c, index.landmarks[0].street, (x, z) => world.soft.near(x, -z, [SOFT.lawn, SOFT.wild])), grains = new Grains(scene, q.earth, map, town.surfaces, assets.tex.soil_c, index.landmarks[0].street, (x, z) => world.soft.near(x, -z, [SOFT.wild, SOFT.sand, SOFT.earth]));

  const put = (x: number, y: number) => new THREE.Vector3(x, (world.ground(x, 200, -y, 300) ?? 50) + 0.05, -y);
  const me = new Person(physics, world, person, put(index.spawn[0], index.spawn[1]), index.spawn[2]);
  scene.add(me.model); ownBody(me.model);
  const red = new CarModel(car, 0x8a1214, q.phone ? 'far' : 'full', sky.street, 1, undefined, q.tier === 'desktop'); scene.add(red.group);
  let ride = new Car(physics, world, red.shape, red, SPECS.leon, put(PARKED[0], PARKED[1]), PARKED[2]);
  const spots = fetch(`${BASE}cars/spots.json`).then((r) => r.json() as Promise<Spot[]>);
  const garage = new Garage(physics, world, scene, ride, await spots, (x, y) => tiles.under(x, y));
  const view = new ChaseCamera(camera, physics), input = new Input(canvas, hud.touch);
  view.behind(me.heading); view.body = me.figure;
  // Who asked their device for less movement gets a calmer head.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) view.nods.much = 0.2;
  const free = () => { const p = me.position; me.setPresent(true); me.place(p.x, p.y, p.z); view.jump(); };
  const life = new Life({ scene, physics, world, me, garage, town, phone: q.phone, crowd: q.crowd, traffic: q.traffic, reach: q.town.reach, shadows: !q.phone, tracks, grains: q.earth.fly, there: (x, y) => tiles.under(x, y), free, seated: (car) => { garage.enter(car); ride = car; car.sitInside(view.inside); view.jump(); } });
  crowd = life.crowd;
  // The browser tests need the same light every time, so there the clock stands.
  const clock = new Clock(LIGHT.start, !TEST), lamps = new Lamps(renderer, scene, q, town.field, () => town.glows(), () => town.windows(), life.flares), air = new Air(scene, q, town.field, town.cards.size, (x, y, z) => world.ground(x, y, z, 30));
  const outdoors = new Outdoors({ sky, air, town, world, rain: new Rain(scene, q.phone ? 900 : q.joined ? 2200 : 4200, q.phone ? null : map, index.landmarks[0].street) }, weather);
  const shades = q.shading ? new LampShades(scene, q.tier === 'desktop' ? 2048 : 1024, sky.sun) : null;
  const behind = q.behind && new RearView(renderer, scene, q.behind.size, q.behind.reach);
  const mirror = q.mirror ? new Mirror(renderer, scene, q.mirror, 60) : null;
  life.brawl.onSound = (much, far) => outdoors.sounds.blow(much, far); life.brawl.onJolt = (much) => { view.jolt = Math.min(1.2, view.jolt + much); };
  const travel = new Travel(physics, world, tiles, land, me, () => ride);

  let playing = false, left = 0, last = performance.now(), jump = false, near = false, tick = 0, part: { car: Car; name: CarPart } | null = null;
  const governor = new Governor(q, () => resize());
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(governor.ratio); renderer.setSize(w, h, false); post?.resize(); camera.aspect = w / h; camera.updateProjectionMatrix(); town.field.refresh(); };
  addEventListener('resize', resize); resize();
  // The menu and the app: see src/ui/menu.ts and src/ui/app.ts.
  const app = new App(hud.text), LOOK = { slow: 0.6, normal: 1, fast: 1.6 }, chosen = hud.settings, hush = () => outdoors.sounds.quiet(hud.menu.open || document.hidden || chosen.choice('sound') === 'off');
  const fingers = () => { input.fingers = { arrows: chosen.choice('steer') === 'arrows', lefty: chosen.choice('hand') === 'right', look: LOOK[chosen.choice('look')], buzz: chosen.choice('buzz') === 'on' }; hud.hand(); };
  const fill = () => { if (!TEST && input.device === 'touch') void app.fill(chosen.choice('screen') === 'full'); };
  fingers(); app.watch(canvas);
  hud.menu.onOpen = () => { input.rest(); document.exitPointerLock?.(); hush(); };
  hud.menu.onClose = () => { left = 0; hush(); if (playing) { input.lock(); fill(); } };
  // Whoever answers a call comes back to a game that waited.
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing && input.device === 'touch' && !hud.map.open) hud.menu.show(true); hush(); });
  input.onDevice = (d) => hud.setDevice(d); hud.setDevice(input.device);
  canvas.addEventListener('click', () => { if (playing) input.lock(); });
  hud.onPlay = () => { playing = true; if (!TEST) outdoors.sounds.start(); hush(); fill(); hud.start(); input.lock(); void loadPlan(BASE).then((p) => hud.town(p, model), (e) => console.error(e)); arrive(); };
  const player: Player = { x: 0, y: 0, heading: 0, yaw: 0, driving: false, car: [0, 0] };
  const where = () => {
    const at = ride.driven ? ride.position : me.position;
    player.x = at.x; player.y = at.z; player.heading = ride.driven ? ride.heading : me.heading; player.yaw = view.yaw; player.driving = ride.driven; player.car[0] = ride.position.x; player.car[1] = ride.position.z;
    return player;
  };
  hud.map.onTime = () => clock.later();
  // Maps are always shown by day.
  hud.onMap = () => { Object.assign(sky.air1, { gloom: 0, dust: 0, haze: 0, flash: 0 }); LIT.uWet.value.set(0, 0, 0, 0); sky.set(LIGHT.start); document.exitPointerLock?.(); hud.map.show(where()); };
  hud.map.onClose = () => { model.leave(); view.jump(); left = 0; tiles.around(where().x, -player.y); input.lock(); };
  hud.map.onTravel = (x, y) => { if (life.boarding.busy) { life.boarding.cancel(); free(); } travel.go(x, y); };
  /** The data map sent a tile: go there, in debug mode, to which teleporting belongs. */
  const arrive = () => {
    const tile = playing && takeTile();
    if (!tile) return;
    const [x, y] = tileMiddle(tile);
    hud.settings.set('debug', true); hud.map.close(); hud.map.onTravel(x, -y);
  };
  window.name = TAB.game; addEventListener('hashchange', arrive);
  hud.settings.onChange = (s) => {
    if (s === 'steer' || s === 'hand' || s === 'look' || s === 'buzz') fingers();
    if (s === 'sound') hush(); if (s === 'screen' && playing) fill();
    if (s === 'graphics') { localStorage.removeItem('gtey-quality'); location.reload(); }
    if (s === 'season' || s === 'weather') outdoors.pick(hud.settings.choice('weather'), hud.settings.choice('season'), clock.hour);
    if (s === 'debug') { if (me.flying) fly(); hud.help(); } };

  const dash = new Dash(q.phone); let keyed: Car | null = null;
  // Rooms are too small to look over somebody's shoulder: inside, one sees with one's own eyes, and outside again as before.
  let before = false;
  homes.onStep = shops.onStep = mall.onStep = (inside) => { if (inside) before = view.inside; view.inside = inside || before; view.jump(); };
  shops.onGuest = mall.onGuest = (s) => hud.till.welcome(s.name);
  const indoors = () => !!(homes.within || shops.within || mall.within);
  const swap = () => {
    if (life.boarding.busy) return;
    if (ride.driven) {
      // Nobody steps out of a moving car: it brakes first. Asked again, it drives on.
      if (ride.stopping || (Math.abs(ride.speed) > CAR.leave && !ride.aloft)) { ride.stopping = !ride.stopping; return; }
      ride.sitInside(false);
      if (life.boarding.leave(ride)) return;
      const out = ride.exit(); ride.driven = false; me.setPresent(true); me.place(out.x, out.y, out.z, ride.heading);
    } else if (!me.flying) {
      const car = garage.nearest(me.position, CAR.enter);
      if (car && Math.abs(car.speed) < CAR.stopped) { garage.ready(car); life.boarding.enter(car); }
    }
  };

  /** Debug mode: take off, out of the car if need be, or land. */
  const fly = () => {
    if (me.flying) { const p = me.position; me.setFlying(false); travel.go(p.x, p.z, p.y); return; }
    if (life.boarding.busy) { life.boarding.cancel(); free(); }
    if (ride.driven) { const out = ride.exit(); ride.sitInside(false); ride.driven = false; me.setPresent(true); me.place(out.x, out.y, out.z, ride.heading); }
    me.setFlying(true);
  };

  /** Draws the game's world as the camera stands, for a map only up to the border. `at` is where the action is. */
  const show = (at: THREE.Vector3, dt: number, ends = false) => {
    const shut = !ends && mall.deep(camera.position, view.look), peep = !ends && mall.within, reach = shut ? 48 : peep ? 130 : VIEW.far; if (camera.far !== reach) { camera.far = reach; camera.updateProjectionMatrix(); grass.squares.show(!shut && !peep); grains.squares.show(!shut && !peep); }
    camera.updateMatrixWorld();
    sky.follow(camera, view.look); sky.update(dt, camera.position);
    lamps.update(dt, camera.position, view.look, garage.live, sky.dark); shades?.update(dt, sky.dark, at, lamps.bulbs, garage.live, ride.driven ? ride : null, lamps.shine);
    town.field.indoors(indoors()); town.update(camera, view.look, dt);
    far.update(camera, view.look);
    sky.updateFar(renderer, scene, at, far);
    if (map.stale) { grass.squares.renew(); grains.squares.renew(); } map.update(renderer, camera.position.x, camera.position.z, () => town.grounds()); tracks.update(renderer, dt, at);
    renderer.info.reset();
    grass.update(dt, camera, view.look); grains.update(camera, view.look);
    if (post) { post.reach.value = indoors() ? 0.6 : 1.7; post.render(scene, camera, ends, { dir: sky.toSun, rays: ends || indoors() ? 0 : sky.rays }, EYES.value && !ends ? { dt, dark: sky.dark, lids: view.lids, fresh: travel.busy } : null); } else renderer.render(scene, camera);
  };
  const model = new TownModel3D({
    renderer, camera, far, built, index, quality: q, landmark: town.centre, land, border,
    world: (at) => { if (!post) { post = new Post(renderer, q, border); post.resize(); } town.onlyInside(true); tiles.around(at.x, -at.z); tiles.step(8); camera.getWorldDirection(view.look); show(at, 0, true); return !tiles.complete; },
    left: () => { town.onlyInside(false); if (!q.shading) { post?.dispose(); post = null; } },
  });

  /** Advance the game by dt seconds and draw it. */
  const frame = (dt: number, forced?: Partial<Actions>) => {
    const read = input.read(dt, ride.driven), asked: Actions = forced ? { ...NO_ACTIONS, ...forced } : playing ? read : NO_ACTIONS;
    // While one buys, the keys choose from the list.
    const buying = hud.till.open; const sells = shops.till ?? mall.till; hud.till.update(!!sells, asked.moveY, asked.jump); const a: Actions = buying ? { ...NO_ACTIONS, open: asked.open, map: asked.map } : asked;
    if (a.open && buying) { hud.till.close(); input.lock(); a.open = false; } else if (a.open && sells && !part) { hud.till.show(sells); a.open = false; }
    jump ||= a.jump;
    if (!ride.driven && !me.busy) { if (a.hit || a.kick) life.brawl.press(a.kick); if (a.duck && !me.flying) me.duck(); }
    if (a.use) swap();
    else if (ride.stopping && Math.abs(ride.speed) < CAR.leave * 0.4) { ride.stopping = false; if (ride.driven) swap(); }
    if (a.view && !me.flying && !life.boarding.busy) { view.inside = !view.inside; if (ride.driven) ride.sitInside(view.inside); view.jump(); }
    if (a.open && part) { part.car.toggle(part.name); if (!ride.driven) life.boarding.touch(part.car.grip(part.name, view.look.clone().copy(me.position).setY(me.position.y + 1))); }
    if (a.open && !part && homes.door && !me.busy) { homes.toggle(); life.boarding.touch(homes.door.at); }
    if (a.map) hud.onMap();
    if (a.later) clock.later();
    if (a.fly && hud.settings.get('debug') && !travel.busy) fly();
    if (travel.step()) view.jump();
    hud.travelling(travel.busy);
    // Nobody moves while the ground under them is still loading.
    const here = ride.driven ? ride.rigid.translation() : me.position, still = travel.busy || (!me.flying && !tiles.under(here.x, -here.z));
    for (const c of garage.live) { const p = c.rigid.translation(); c.hold((c === ride && travel.busy) || !tiles.under(p.x, -p.z)); }
    left = Math.min(left + dt, 0.1);
    while (left >= STEP) {
      left -= STEP;
      if (still) jump = false;
      else if (me.flying) me.fly(STEP, a, view.yaw, view.pitch, land.at(me.position.x, me.position.z));
      else if (!me.busy) { me.step(STEP, { ...a, jump }, view.yaw); jump = false; }
      for (const c of garage.live) c.step(STEP, c.driven ? a : null);
      if (!still) life.step(STEP);
      physics.world.step();
      for (const c of garage.live) c.read();
    }
    const alpha = left / STEP;
    me.facing = view.inside && !me.flying ? view.yaw + Math.PI : null;
    if (!ride.driven) { life.brawl.update(dt, !view.inside && Math.hypot(a.moveX, a.moveY) > 0.3 ? view.yaw + Math.PI + Math.atan2(-a.moveX, a.moveY) : view.yaw + Math.PI); me.draw(dt, alpha); }
    for (const c of garage.live) c.draw(alpha, dt);
    life.update(dt, ride.driven ? ride.position : me.position, view.look, ride.driven ? ride : null, weather.wet, indoors());
    if (keyed && (keyed !== ride || !ride.driven)) { keyed.off(); keyed = null; }
    if (ride.driven) (keyed = ride).instruments(dt, dash, clock.hour, view.inside);
    const at = ride.driven ? ride.position : me.position;
    if (!travel.busy) garage.update(at);
    const beside = ride.driven || me.busy || me.flying ? null : garage.nearest(me.position, CAR.enter), name = ride.driven ? ride.glovebox : beside?.partAt(me.position) ?? null;
    near = beside !== null; part = name && { car: beside ?? ride, name };
    if (!ride.driven && !me.busy) me.model.visible = true;
    EYES.value = view.inside && !me.flying ? 1 : 0; view.fell = me.landed();
    view.pace = me.speed; view.update(dt, a, at, ride.driven ? ride.rigid : me.rigid, ride.driven ? ride : null, me.flying, !me.busy && !me.figure.acting.floored);
    if (++tick % 20 === 0) { const to = travel.at ?? at; tiles.around(to.x, -to.z); }
    tiles.step(travel.busy ? 20 : 0);
    clock.tick(dt); outdoors.update(dt, clock.hour, camera, ride.driven && view.inside, indoors(), (p, up, far) => physics.ray(p, up, far, ride.driven ? ride.rigid : me.rigid)); life.crowd.rain = weather.now.rain; life.crowd.warm = weather.warm(clock.hour); me.figure.life.sweat = Math.max(0, Math.min(0.8, (life.crowd.warm - 27) / 11)); me.figure.life.dry = indoors() || ride.driven ? 1 : 0; sky.set(clock.hour); air.update(dt, at, sky.height);
    homes.update(dt, at, camera.position, !ride.driven && !me.busy && !me.flying);
    shops.update(dt, at, camera.position, !ride.driven && !me.busy && !me.flying, !!homes.within || homes.state.turn > 0 || mall.ready);
    mall.update(dt, at, camera.position, !ride.driven && !me.busy && !me.flying, !!homes.within || homes.state.turn > 0);
    test.pose?.(camera, view.look);
    show(at, dt);
    hud.where(where());
    model.showMini();
    const drawn = renderer.info.render.calls;
    hud.update(ride.driven, me.flying, near, part?.name ?? (hud.till.open ? null : shops.till || mall.till ? 'buy' : homes.door ? 'home' : null), part ? !!part.car.standsOpen(part.name) : !!homes.door?.open, ride.speed, world.toEdge(at.x, -at.z) < 1.5);
    // Door mirrors: of the car you look out of, or stand beside.
    if (behind && renderer.info.render.calls === drawn) behind.update(ride.driven ? (view.inside ? ride : null) : garage.live.find((c) => c.dressed.full && c.position.distanceToSquared(camera.position) < 12) ?? null);
    // The mirror waits while the small map is drawn: together they are too much for one frame.
    if (mirror && renderer.info.render.calls === drawn) { const full = garage.live.filter((c) => c.dressed.full); mirror.update(dt, sky.hour, full.reduce<Car | null>((a, c) => (!a || c.position.distanceToSquared(at) < a.position.distanceToSquared(at) ? c : a), null), full); }
  };
  const test = installTest({ renderer, scene, camera, me, ride, garage, view, world, town, tiles, hud, life, homes, shops, mall, mirror, clock, sky, outdoors, frame, play: () => hud.onPlay() });
  renderer.setAnimationLoop((now) => {
    // The first picture's time can lie before `last`, which was taken when loading ended.
    const ms = Math.max(0, now - last); last = now;
    if (test.paused || hud.menu.open) return;
    if (hud.map.open) {
      const a = input.read(ms / 1000, false);
      if (a.map) hud.map.close(); else { hud.map.steer(Math.min(ms / 1000, 0.1), a.moveX, a.moveY, Math.sign(a.lookX), -Math.sign(a.lookY)); if (a.jump) hud.map.accept(); }
      return;
    }
    if (playing) { hud.frame(ms); governor.frame(ms); }
    frame(Math.min(ms / 1000, 0.1));
  });
  hud.ready();
  // Kept only once everything for the start is here, so that it is in nobody's way.
  if (import.meta.env.PROD && (!TEST || ASKED.has('app'))) void app.keep(BASE, [...tiles.asked, new URL(`${BASE}world/plan.json`, location.href).href]).catch((e) => console.warn(e));
  const fleet = async () => {
    const level = async (name: string) => { const [index, data] = await Promise.all([fetch(`${BASE}cars/${name}.json`).then((r) => r.json() as Promise<FleetIndex>), assets.file(`cars/${name}.bin`)]); return { index, data }; };
    const levels = await Promise.all(q.fine.files.map(level));
    garage.open({ fleet: new Fleet(levels, 512, sky.street, !q.phone, BOOK), load: (kind) => assets.late(`cars/${kind}${q.suffix}.glb`), inner: (kind) => assets.late(`cars/${kind}_in${q.phone ? '_s' : ''}.glb`), envMap: sky.street, detail: q.phone ? 'far' : 'full', slots: q.tier === 'desktop', live: q.cars, fine: q.fine });
  };
  void assets.late(`cars/leon_in${q.phone ? '_s' : ''}.glb`).then((g) => red.line(g), (e) => console.error(e));
  const people = async () => {
    const suffix = q.joined || q.phone ? '_s' : '', file = (n: string) => assets.late(`people/walk_${n}${suffix}.glb`), first = q.phone ? 4 : suffix ? 8 : 6;
    const [graph, files] = await Promise.all([import('../data/in/gey/roads_graph.json'), Promise.all(WALKERS.slice(0, first).map(file))]);
    const roads = graph.default as unknown as RoadGraph; dash.roads(roads.edges); life.open(roads, files);
    // On computers the others come one after another, so that the first minutes stay light.
    if (!suffix) void (async () => { for (const n of WALKERS.slice(first)) { await new Promise((r) => setTimeout(r, 4000)); life.crowd.add(await file(n)); } })().catch((e) => console.error(e));
  };
  void Promise.all([town.extras(), fleet().then(people)]).then(() => { rooms.prepare(); test.extras = true; }, (e) => console.error(e));
  test.ready = true;
}

start().catch((e) => { console.error(e); const t = document.getElementById('loading-text'); if (t) t.textContent = START_FAILED; });
