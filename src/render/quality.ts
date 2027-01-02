// One set of numbers per device class. Every system reads its limits here, so phones have a version from the start.
import * as THREE from 'three';

export type Tier = 'desktop' | 'strong' | 'phone';
export interface Quality {
  tier: Tier;
  /** The lightest version: small files, no picture effects. */
  phone: boolean;
  /** Draws are joined where it can't be seen: one shadow shape per plant and tree, one per tile for walls. */
  joined: boolean;
  /** Texture and model file suffix. */
  suffix: '' | '_s';
  /** Sharpness: the game starts at the highest and goes down in steps, never below the lowest, when the device is slow. */
  maxPixelRatio: number;
  minPixelRatio: number;
  /** Shadows near the camera, and one still map of the houses and trees within `reach` metres for everything beyond. */
  shadow: { size: number; radius: number; far: number; reach: number };
  /** The detailed town is loaded this many metres round the player; beyond it stands the distant copy, in blocks of `block` tiles, with ground heights every `land` metres and its windows and garden walls up to the given distances. */
  town: { reach: number; block: number; land: number; windows: number; walls: number };
  /** 3D maps: nearer than `world` metres the big map shows the game's own world; the small one is drawn again every so many frames. */
  map: { world: number; every: number };
  /** Metres to which things are drawn: window frames and fences, street objects, tree models. */
  kits: number;
  props: number;
  /** Garden plants, in metres: the leafy coat of a bush, its denser version, and modelled plants. */
  plants: { coat: number; dense: number; models: number };
  /** The loose furniture of the Karaso centre, metres from its middle. */
  furniture: number;
  /** Real cars round the player besides the one last driven; all others are light models. */
  cars: number;
  /** The finest light model of the other cars: its files, light to fine, metres from the player, and how many at most. */
  fine: { files: string[]; reach: number; most: number };
  /** Pixels of one side of the cube in which cars mirror the real street; 0 mirrors a drawn one. */
  mirror: number;
  /** Pixels across what a door mirror shows, and metres that it sees; null mirrors the same as the lacquer. */
  behind: { size: number; reach: number } | null;
  /** The picture of the lamps' light at night: its width in metres and its points, and how far bulbs are seen. */
  night: { wide: number; points: number; seen: number };
  /** Clouds: points of one side of the map of the sky, steps on a line of sight through them and at least so many metres each, and looks towards the sun from every step. */
  clouds: { size: number; steps: number; near: number; lights: number };
  /** Leaves in the air and on the ground, and flocks of birds. */
  leaves: number; flocks: number;
  /** Samples of the sunrays per pixel, 0 for none. */
  rays: number;
  /** People who walk, and cars that are driven by others. */
  crowd: number; traffic: number;
  treeNear: number;
  treeMid: number;
  treeFar: number;
  /** Pixels per tree in the pictures of distant trees. */
  treePicture: number;
  anisotropy: number;
  /** Contact shading: samples per pixel, 0 for none. */
  shading: number;
  /** Modelled grass: metres round the camera and tufts per square metre, and the same for the dense part at the feet. */
  grass: { reach: number; tufts: number; dense: { reach: number; tufts: number } };
  /** Stones on a square metre of bare earth and metres round the camera; grains that may fly; the picture of the tracks: metres, pixels, prints. */
  earth: { stones: number; reach: number; fly: number; tracks: [number, number, number] };
  /** The map of the ground for all of these: metres and pixels. */
  ground: [number, number];
}

const DESKTOP: Quality = {
  tier: 'desktop', phone: false, joined: false, suffix: '', maxPixelRatio: 2, minPixelRatio: 1, shadow: { size: 4096, radius: 62, far: 4096, reach: 420 }, town: { reach: 250, block: 4, land: 16, windows: 900, walls: 600 }, map: { world: 450, every: 2 },
  kits: 160, props: 220, plants: { coat: 42, dense: 9, models: 100 }, furniture: 260, cars: 2, fine: { files: ['fleet_s', 'fleet', 'fleet_h'], reach: 120, most: 45 }, mirror: 256, behind: { size: 320, reach: 150 }, night: { wide: 170, points: 256, seen: 420 }, clouds: { size: 2048, steps: 64, near: 24, lights: 6 }, leaves: 170, flocks: 3, rays: 24, crowd: 11, traffic: 9, treeNear: 18, treeMid: 55, treeFar: 150, treePicture: 384, anisotropy: 16, shading: 14, grass: { reach: 32, tufts: 60, dense: { reach: 7, tufts: 330 } }, earth: { stones: 110, reach: 11, fly: 420, tracks: [36, 1536, 1600] }, ground: [160, 1024],
};
/** Recent phones and tablets: the desktop's files and effects with shorter reaches. */
const STRONG: Quality = {
  tier: 'strong', phone: false, joined: true, suffix: '', maxPixelRatio: 2, minPixelRatio: 1.25, shadow: { size: 2048, radius: 36, far: 2048, reach: 320 }, town: { reach: 190, block: 11, land: 16, windows: 480, walls: 330 }, map: { world: 320, every: 2 },
  kits: 100, props: 135, plants: { coat: 28, dense: 7, models: 74 }, furniture: 160, cars: 1, fine: { files: ['fleet_s', 'fleet', 'fleet_h'], reach: 100, most: 14 }, mirror: 0, behind: { size: 224, reach: 90 }, night: { wide: 130, points: 192, seen: 300 }, clouds: { size: 1536, steps: 48, near: 30, lights: 5 }, leaves: 100, flocks: 2, rays: 14, crowd: 6, traffic: 5, treeNear: 9, treeMid: 28, treeFar: 80, treePicture: 288, anisotropy: 8, shading: 8, grass: { reach: 18, tufts: 46, dense: { reach: 5, tufts: 230 } }, earth: { stones: 80, reach: 8, fly: 260, tracks: [26, 1024, 1200] }, ground: [160, 1024],
};
const PHONE: Quality = {
  tier: 'phone', phone: true, joined: false, suffix: '_s', maxPixelRatio: 1.5, minPixelRatio: 1, shadow: { size: 1536, radius: 32, far: 1024, reach: 220 }, town: { reach: 65, block: 6, land: 32, windows: 300, walls: 220 }, map: { world: 160, every: 3 },
  kits: 58, props: 70, plants: { coat: 18, dense: 18, models: 45 }, furniture: 60, cars: 0, fine: { files: ['fleet_s', 'fleet'], reach: 60, most: 8 }, mirror: 0, behind: { size: 128, reach: 45 }, night: { wide: 90, points: 96, seen: 160 }, clouds: { size: 1024, steps: 32, near: 44, lights: 4 }, leaves: 40, flocks: 1, rays: 0, crowd: 4, traffic: 4, treeNear: 0, treeMid: 0, treeFar: 20, treePicture: 192, anisotropy: 4, shading: 0, grass: { reach: 8, tufts: 40, dense: { reach: 3.5, tufts: 130 } }, earth: { stones: 34, reach: 4.5, fly: 110, tracks: [16, 512, 600] }, ground: [72, 512],
};
const ALL: Record<Tier, Quality> = { desktop: DESKTOP, strong: STRONG, phone: PHONE };

const KEY = 'gtey-quality', WISH = 'gtey-graphics';
/** A phone counts as strong when it draws the test picture this fast. */
const STRONG_MS = 9;
/** A computer gets everything when it draws the test picture this fast, and the lightest version when it needs longer than the second number. */
const PC_MS = [2.4, 18] as const;

/** What the player chose on the big map, or else what the device can do. Small laptops have weaker graphics than good phones, so computers are measured too. */
export function pickQuality(renderer: THREE.WebGLRenderer): Quality {
  const ask = new URLSearchParams(location.search).get('quality') as Tier | null;
  if (ask && ALL[ask]) return ALL[ask];
  const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100;
  const wish = ({ high: touch ? 'strong' : 'desktop', medium: 'strong', light: 'phone' } as Record<string, Tier>)[localStorage.getItem(WISH) ?? ''], was = localStorage.getItem(KEY) as Tier | null;
  if (touch) return ALL[wish ?? (was === 'phone' ? was : gpuTime(renderer) < STRONG_MS ? 'strong' : 'phone')];
  return { ...ALL[wish ?? (was && ALL[was] ? was : forComputer(gpuTime(renderer), innerWidth * innerHeight * Math.min(devicePixelRatio, 2) ** 2))], minPixelRatio: 0.75 };
}
/** `ms`: for the test picture; `pixels`: of the window. More than full HD weighs more. */
export function forComputer(ms: number, pixels: number): Tier { const cost = ms * Math.max(1, pixels / 2.1e6); return cost < PC_MS[0] ? 'desktop' : cost < PC_MS[1] ? 'strong' : 'phone'; }

/** Milliseconds this device needs for a picture of 1024 x 1024 heavy pixels, the best of three. */
function gpuTime(renderer: THREE.WebGLRenderer): number {
  const target = new THREE.WebGLRenderTarget(1024, 1024), pixel = new Uint8Array(4), scene = new THREE.Scene(), camera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: 'varying vec2 v; uniform float t; void main(){ vec3 p = vec3(v*3.,t); for(int i = 0; i < 160; i++) p = abs(p.yzx*1.31-vec3(.7,.4,.9)*sin(p.zxy)); gl_FragColor = vec4(fract(p),1.); }',
  }));
  quad.frustumCulled = false; scene.add(quad);
  let best = Infinity;
  renderer.setRenderTarget(target);
  // A card that rested needs a moment to get up to speed.
  for (let i = 0, from = performance.now(); i < 5 || (i < 40 && performance.now() - from < 70); i++) {
    quad.material.uniforms.t.value = i;
    const t0 = performance.now();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
    if (i > 1) best = Math.min(best, performance.now() - t0);
  }
  renderer.setRenderTarget(null);
  target.dispose(); quad.geometry.dispose(); quad.material.dispose();
  return best;
}

const WINDOW = 90, SLOW = 21, VERY_SLOW = 30, /** More than a device that holds itself at 30 pictures a second. */ HOPELESS = 38, STEP = 0.25;
const LOWER: Record<Tier, Tier | null> = { desktop: 'strong', strong: 'phone', phone: null };
type Limits = Pick<Quality, 'tier' | 'maxPixelRatio' | 'minPixelRatio'>;
/** Watches the frame time while playing and trades sharpness for speed, never what is on screen. */
export class Governor {
  private sum = 0;
  private n = 0;
  private slow = 0;
  private before = 0;
  private stopped = false;
  ratio: number;
  private readonly least: number;

  private readonly q: Limits;
  private readonly apply: (ratio: number) => void;
  private readonly lower: (t: Tier) => void;

  constructor(q: Limits, apply: (ratio: number) => void, screen = devicePixelRatio, lower = (t: Tier) => localStorage.setItem(KEY, t)) {
    this.q = q; this.apply = apply; this.lower = lower; this.ratio = Math.min(screen, q.maxPixelRatio); this.least = Math.min(q.minPixelRatio, this.ratio);
  }

  frame(ms: number) {
    // Longer than a second is a page that was away, not a slow picture.
    if (this.stopped || ms > 1000) return;
    this.sum += ms;
    // Who gets ten pictures a second shouldn't wait half a minute for help.
    if (++this.n < WINDOW && this.sum < WINDOW * SLOW) return;
    const mean = this.sum / this.n;
    this.sum = this.n = 0;
    // A step that brought nothing means the picture size is not what holds this device back (a battery saver, for example).
    if (this.before && mean > this.before * 0.93) { this.set(this.ratio + STEP); this.give(mean); return; }
    this.before = 0;
    this.slow = mean > SLOW ? this.slow + 1 : 0;
    if (this.slow < 2) return;
    this.slow = 0;
    if (this.ratio - STEP >= this.least - 0.01) { this.before = mean; this.set(this.ratio - STEP); } else this.give(mean);
  }

  /** Sharpness can't help any more: much too slow, and the game starts one version lighter next time. */
  private give(mean: number) {
    const next = LOWER[this.q.tier];
    if (next && mean > (this.least === this.ratio && this.q.tier === 'strong' ? VERY_SLOW : HOPELESS)) this.lower(next);
    this.stopped = true;
  }

  private set(r: number) { this.ratio = r; this.apply(r); }
}
