// Starts the game: loads, puts the pieces together and runs the frame loop.
import * as THREE from 'three';
import playArea from '../data/in/gey/playarea.json';
import { Car } from './game/car.ts';
import { ChaseCamera } from './game/camera.ts';
import { CAR, VIEW } from './game/config.ts';
import { Person } from './game/person.ts';
import { type Actions, Input, NO_ACTIONS } from './input/input.ts';
import { Assets } from './render/assets.ts';
import { CarModel } from './render/carmodel.ts';
import { pickQuality } from './render/quality.ts';
import { LIGHT, Sky } from './render/sky.ts';
import { Town } from './render/town.ts';
import type { XY } from './world/geom.ts';
import { Tiles } from './world/load.ts';
import { Physics, STEP } from './world/physics.ts';
import { PlayArea } from './world/playarea.ts';
import { World } from './world/query.ts';
import type { WorldIndex } from './world/schema.gen.ts';
import { installTest } from './test.ts';
import { Hud } from './ui/hud.ts';
import { START_FAILED } from './ui/text.ts';

/** The car waits at the kerb: x, y (data frame) and heading. */
const PARKED = [810.7, 277.8, -1.91] as const;
const TEST = new URLSearchParams(location.search).has('test');
const BASE = import.meta.env.BASE_URL;

async function start() {
  const hud = new Hud(), q = pickQuality(), canvas = document.getElementById('view') as HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: TEST, powerPreference: 'high-performance' }); } catch { hud.fail('no_webgl'); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.maxPixelRatio));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = LIGHT.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEW.foot.fov, 1, VIEW.near, VIEW.far), assets = new Assets(q, BASE);
  assets.onProgress = (s) => hud.progress(s);
  const index = await assets.json<WorldIndex>('world/index.json');
  const sky = new Sky(renderer, scene, q);
  const [physics, person, car] = await Promise.all([Physics.create(), assets.model(`people/player${q.suffix}.glb`), assets.model(`cars/hatch${q.suffix}.glb`), assets.textures()]);
  const town = new Town(scene, assets, q, index), tiles = new Tiles(index, BASE), world = new World(physics, new PlayArea(playArea.ring as XY[]), index);
  tiles.onTile = (t) => { town.add(t); physics.addTile(t); };
  tiles.onDrop = (k) => { town.drop(k); physics.dropTile(k); };
  tiles.onError = () => hud.fail('failed');
  tiles.around(index.spawn[0], index.spawn[1]);
  const [, solid] = await Promise.all([town.models(renderer), town.landmark()]);
  physics.mesh(solid.pos, solid.idx);
  while (!tiles.complete) { tiles.step(); await new Promise((r) => setTimeout(r, 0)); }
  physics.world.step();

  const put = (x: number, y: number) => new THREE.Vector3(x, (world.ground(x, 200, -y, 300) ?? 50) + 0.05, -y);
  const me = new Person(physics, world, person, q.phone, put(index.spawn[0], index.spawn[1]), index.spawn[2]);
  scene.add(me.model);
  const ride = new Car(physics, world, new CarModel(car, 0x9b1d1d, q.phone ? 'far' : 'full'), put(PARKED[0], PARKED[1]), PARKED[2]);
  scene.add(ride.model.group);
  const view = new ChaseCamera(camera, physics), input = new Input(canvas, hud.touch);
  view.behind(me.heading);

  let playing = false, left = 0, last = performance.now(), jump = false, near = false, tick = 0;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); town.field.refresh(); };
  addEventListener('resize', resize); resize();
  input.onDevice = (d) => hud.setDevice(d); hud.setDevice(input.device);
  canvas.addEventListener('click', () => { if (playing) input.lock(); });
  hud.onPlay = () => { playing = true; hud.start(); input.lock(); };

  const swap = () => {
    if (ride.driven) {
      const out = ride.exit(); ride.driven = false; me.setPresent(true); me.place(out.x, out.y, out.z, ride.heading);
    } else if (near) { ride.driven = true; me.setPresent(false); }
  };

  /** Advance the game by dt seconds and draw it. */
  const frame = (dt: number, forced?: Partial<Actions>) => {
    const read = input.read(dt, ride.driven), a: Actions = forced ? { ...NO_ACTIONS, ...forced } : playing ? read : NO_ACTIONS;
    jump ||= a.jump;
    if (a.use) swap();
    left = Math.min(left + dt, 0.1);
    while (left >= STEP) {
      left -= STEP;
      if (!ride.driven) { me.step(STEP, { ...a, jump }, view.yaw); jump = false; }
      ride.step(STEP, ride.driven ? a : null);
      physics.world.step();
      ride.read();
    }
    const alpha = left / STEP;
    if (!ride.driven) me.draw(dt, alpha);
    ride.draw(alpha);
    const at = ride.driven ? ride.position : me.position;
    near = !ride.driven && me.position.distanceTo(ride.position) < CAR.enter;
    view.update(dt, a, at, ride.driven ? ride.rigid : me.rigid, ride.driven ? ride : null);
    if (++tick % 20 === 0) tiles.around(at.x, -at.z);
    tiles.step();
    test.pose?.(camera, view.look);
    camera.updateMatrixWorld();
    sky.follow(camera, view.look);
    town.update(camera, view.look);
    renderer.info.reset();
    renderer.render(scene, camera);
    hud.update(ride.driven, near, ride.speed, world.toEdge(at.x, -at.z) < 1.5);
  };
  const test = installTest({ renderer, scene, camera, me, ride, view, world, town, tiles, frame, play: () => hud.onPlay() });
  renderer.setAnimationLoop((now) => {
    const ms = now - last; last = now;
    if (test.paused) return;
    if (playing) hud.frame(ms);
    frame(Math.min(ms / 1000, 0.1));
  });
  hud.ready();
  test.ready = true;
}

start().catch((e) => { console.error(e); const t = document.getElementById('loading-text'); if (t) t.textContent = START_FAILED; });
