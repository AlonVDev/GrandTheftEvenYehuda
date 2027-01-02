// Handles for the browser tests and picture tools. Exists on the page only with ?test in the address.
import type * as THREE from 'three';
import type { Car } from './game/car.ts';
import type { Garage } from './game/garage.ts';
import type { Clock } from './game/clock.ts';
import type { Homes } from './game/homes.ts';
import type { Mall } from './game/mall.ts';
import type { Shops } from './game/shops.ts';
import type { Outdoors } from './game/outdoors.ts';
import type { Life } from './game/life.ts';
import type { Mirror } from './render/mirror.ts';
import type { ChaseCamera } from './game/camera.ts';
import type { Person } from './game/person.ts';
import type { Actions } from './input/input.ts';
import type { Sky } from './render/sky.ts';
import type { Town } from './render/town.ts';
import type { Tiles } from './world/load.ts';
import type { World } from './world/query.ts';
import type { Hud } from './ui/hud.ts';

export interface TestHandles {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  me: Person; ride: Car; garage: Garage; view: ChaseCamera; world: World; town: Town; tiles: Tiles;
  outdoors: Outdoors; hud: Hud; life: Life; homes: Homes; shops: Shops; mall: Mall; mirror: Mirror | null; clock: Clock; sky: Sky;
  frame: (dt: number, a?: Partial<Actions>) => void; play: () => void;
}

export interface TestState extends Partial<TestHandles> {
  ready: boolean;
  /** Plants, poles and road cracks have arrived too. */
  extras: boolean;
  /** Stops the frame loop, so a test can step the game itself. */
  paused: boolean;
  /** Fixed camera: position, target (Three.js frame) and field of view. */
  shot: { from: [number, number, number]; to: [number, number, number]; fov: number } | null;
  /** Press the car button and play on until the player sits, or stands, for good. */
  use?: () => void;
  pose?: (camera: THREE.PerspectiveCamera, look: THREE.Vector3) => void;
}

declare global { interface Window { __test?: TestState } }

export function installTest(h: TestHandles): TestState {
  const on = new URLSearchParams(location.search).has('test');
  const state: TestState = on ? { ...h, get ride() { return h.garage.current; }, ready: false, extras: false, paused: false, shot: null } : { ready: false, extras: false, paused: false, shot: null };
  if (!on) return state;
  state.pose = (camera, look) => {
    const s = state.shot;
    if (!s) return;
    camera.position.set(...s.from); camera.fov = s.fov; camera.updateProjectionMatrix(); camera.lookAt(...s.to); camera.getWorldDirection(look);
  };
  state.use = () => { h.frame(1 / 60, { use: true }); for (let i = 0; i < 1000 && h.life.boarding.busy; i++) h.frame(1 / 60, {}); };
  window.__test = state;
  return state;
}
