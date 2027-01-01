// A yard with the game's own sun, sky and materials, to look at cars without opening the town. Opened by tools/cars.mjs.
import * as THREE from 'three';
import { BOOK, type BookKind } from '../../src/game/carbook.ts';
import { type CarKind, SPECS } from '../../src/game/carspecs.ts';
import { Assets } from '../../src/render/assets.ts';
import { Border } from '../../src/render/border.ts';
import { CarModel } from '../../src/render/carmodel.ts';
import { LIGHT } from '../../src/render/light.ts';
import { LIT } from '../../src/render/lit.ts';
import { Post } from '../../src/render/post.ts';
import { prepare } from '../../src/render/prepare.ts';
import { pickQuality } from '../../src/render/quality.ts';
import { Sky, patchLights } from '../../src/render/sky.ts';
import { toneCurve } from '../../src/render/tone.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), q = pickQuality(renderer);
patchLights(q); toneCurve(renderer, LIGHT.exposure); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 400), assets = new Assets(q, '/'), sky = new Sky(renderer, scene, q), look = new THREE.Vector3();
const post = q.shading ? new Post(renderer, q, new Border([[-500, -500], [500, -500], [500, 500], [-500, 500]], () => 100)) : null;
await assets.textures();
const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: assets.tex.asphalt_c, roughness: 0.95 }));
assets.tex.asphalt_c.repeat.set(30, 30); floor.receiveShadow = true; scene.add(floor);

const COLORS = [0xa3161c, 0xc9ccd0, 0x1d3c78, 0x2b2e31], ALL = Object.keys(SPECS) as CarKind[], detail = q.phone ? 'far' : 'full';
/** Metres from the middle of the car, in shares of its half width, height and half length: the eye, what it looks at, the lens. */
const VIEWS: Record<string, [number, number, number, number, number, number, number]> = { corner: [-3.2, 0.9, 1.5, -0.9, 0.42, 0.86, 22], tail: [3.2, 0.9, -1.5, 0.9, 0.42, -0.86, 22], front: [-3, 0.95, 2.15, 0, 0.42, 0.08, 32], rear: [3, 1, -2.15, 0, 0.42, -0.08, 32], side: [6.6, 0.85, 0.1, 0, 0.45, 0, 42], door: [2.5, 1, 0.75, 1, 0.56, -0.02, 34], sill: [1.75, 0.8, 0.22, 1, 0.66, 0.06, 30], nose: [-1.1, 0.95, 1.55, 0, 0.45, 0.85, 34], cabin: [0.02, 0.86, -0.12, 0.05, 0.6, 0.5, 72] };
const info = { calls: 0, tris: 0, ms: 0 };
let shown: CarModel | null = null, name = '';
async function show(kind: CarKind, color: number) {
  if (shown) { scene.remove(shown.group); shown.dispose(); }
  const made = BOOK.get(kind as BookKind), base = made?.base ?? kind, g = await assets.late(`cars/${base}${q.suffix}.glb`), faces = made && (await prepare(g, made, detail)), t = performance.now();
  shown = new CarModel(g, color, detail, sky.street, SPECS[kind].size, made, faces); info.ms = performance.now() - t; name = kind;
  await assets.late(`cars/${base}_in${q.phone ? '_s' : ''}.glb`).then((i) => shown!.line(i), () => {});
  for (const [i, k] of (['fl', 'fr', 'rl', 'rr'] as const).entries()) shown.setWheel(i, k, 0, 0, 0);
  await shown.look.seams.done; scene.add(shown.group);
}
/** One picture of a car. `view`: a name in VIEWS. */
async function shoot(kind: CarKind, view: string, o: { w: number; h: number; hour: number; wet?: number; color?: number }) {
  if (name !== kind) await show(kind, o.color ?? COLORS[ALL.indexOf(kind) % 4]);
  const bb = shown!.shape.bb, v = VIEWS[view], L = bb[5], W = bb[3], H = bb[4], far = view === 'side' ? Math.max(1, L / 2.15) : 1;
  renderer.setPixelRatio(1); renderer.setSize(o.w, o.h, false); camera.aspect = o.w / o.h; camera.fov = v[6]; camera.position.set(v[0] * W * far, v[1] * H, v[2] * L); camera.lookAt(v[3] * W, v[4] * H, v[5] * L); camera.updateProjectionMatrix();
  sky.set(o.hour); LIT.uWet.value.set(o.wet ?? 0, 0, o.wet ?? 0, 3); LIGHT.haze.from.value = 320;
  sky.update(1 / 60, camera.position); LIT.uShadeAt.value.w = 0; camera.updateMatrixWorld(); sky.follow(camera, camera.getWorldDirection(look)); post?.resize(); renderer.info.autoReset = false;
  for (let i = 0; i < 2; i++) { renderer.info.reset(); if (post) { post.reach.value = 3; post.render(scene, camera, false, { dir: sky.toSun, rays: 0 }); } else renderer.render(scene, camera); }
  info.tris = renderer.info.render.triangles; info.calls = renderer.info.render.calls;
  return canvas;
}
/** What lies at this place of the last picture, 0 to 1 from the left and from the top: material, part, place on the car. */
function pick(x: number, y: number) {
  const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera);
  return r.intersectObject(shown!.group, true).slice(0, 4).map((h) => { const m = h.object as THREE.Mesh, a = m.geometry.getAttribute('color'), v = h.face!.a; return [m.name, (m.material as THREE.Material).name || (m.material as THREE.Material).type, a ? [a.getX(v), a.getY(v), a.getZ(v)].map((c) => c.toFixed(2)).join('/') : '', shown!.group.worldToLocal(h.point.clone()).toArray().map((c) => c.toFixed(3)).join(' ')].join(' | '); });
}
Object.assign(window, { __cars: { pick, load: (kind: string) => assets.late(`cars/${kind}${q.suffix}.glb`), shoot, info, all: ALL, base: ALL.filter((k) => !BOOK.get(k as BookKind)) } });
