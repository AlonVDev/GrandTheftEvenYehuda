// A small room with the game's own sun, sky and materials, to look at people without opening the town. Opened by tools/people.mjs.
import * as THREE from 'three';
import type { Mood } from '../../src/game/alive.ts';
import { openMoves } from '../../src/game/clips.ts';
import { Figure } from '../../src/game/figure.ts';
import { Assets } from '../../src/render/assets.ts';
import { Border } from '../../src/render/border.ts';
import { MINE, dressFor, outfitOf } from '../../src/render/clothes.ts';
import { LIGHT } from '../../src/render/light.ts';
import { LIT } from '../../src/render/lit.ts';
import { pickQuality } from '../../src/render/quality.ts';
import { type Shown, showCars } from './cars.ts';
import { richPeople } from '../../src/render/people.ts';
import { Post } from '../../src/render/post.ts';
import { Sky, patchLights } from '../../src/render/sky.ts';
import { toneCurve } from '../../src/render/tone.ts';

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), q = pickQuality(renderer);
patchLights(q); richPeople(!q.phone); toneCurve(renderer, LIGHT.exposure); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 400), assets = new Assets(q, '/'), sky = new Sky(renderer, scene, q);
const post = q.shading ? new Post(renderer, q, new Border([[-500, -500], [500, -500], [500, 500], [-500, 500]], () => 100)) : null, look = new THREE.Vector3();
await assets.textures(); openMoves(await assets.file('people/moves.bin'));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: assets.tex.asphalt_c, roughness: 0.95 })), wall = new THREE.Mesh(new THREE.BoxGeometry(60, 5, 0.3), new THREE.MeshStandardMaterial({ color: '#c9bda6', roughness: 0.95 }));
assets.tex.asphalt_c.repeat.set(20, 20); wall.position.set(0, 2.5, -7); floor.receiveShadow = wall.receiveShadow = true; scene.add(floor, wall);
dressFor(+(ask.get('warm') ?? 22));
// The player first, then whoever the address asks for, side by side and looking at +z.
const names = (ask.get('who') ?? 'player').split(',').filter(Boolean), people: Figure[] = [];
for (const [k, n] of names.entries()) {
  const g = await assets.late(n.startsWith('/') ? n.slice(1) : `people/${n}.glb`), me = n.startsWith('player');
  const f = new Figure(g, me ? MINE : outfitOf(k), false, true, k, 0); f.model.position.set((k - (names.length - 1) / 2) * 0.8, 0, 0); scene.add(f.model); f.stand(0); f.level(+(ask.get('level') ?? 0)); people.push(f);
}
const cars: Shown[] = ask.get('car') ? await showCars(ask.get('car')!.split(','), assets, q, sky.street, scene) : [];
const at = (f: Figure, bone: number) => new THREE.Vector3().setFromMatrixPosition(f.bones[bone].matrixWorld), info = { ready: true, tris: 0, calls: 0 };
const FRONT = new THREE.Vector3(0.3, 1.66, 6);
/** A roof against the sun, to see people in the shade. */
const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 14), wall.material); roof.castShadow = true; roof.visible = false; scene.add(roof);
/** Somebody in the middle of a movement: `go=7/0.25` metres a second and share of a round, `duck=1/0.25` the same ducked, `hook=..` any name of moves.bin and its second. */
function act(f: Figure, how: string, when: number) {
  const a = f.acting, step = (v: number, n: number) => { for (let i = 0; i < n; i++) { f.walk(1 / 60, v); f.model.translateX(a.gone.x); f.model.translateZ(a.gone.z); f.model.rotation.y += a.gone.turn; } }, [name, v] = how.split('=');
  a.stop(); f.stand(f.model.rotation.y); a.low = name === 'duck';
  if (name === 'go' || name === 'duck') { step(+v, 60); f.round = when - 1 / 60; step(+v, 1); return; }
  a.guard = 9; step(0, 50); if (name === 'fall' || name === 'face') a.fall(name === 'face', 0.5); else if (name !== 'guard') a.play(name, 'hit'); step(0, Math.round(when * 60));
}
/** One picture. `what`: face, head, eyes, hand, body, group; `turn`: radians the person stands away from the camera. */
function shoot(what: string, k: number, hour: number, o: { w: number; h: number; turn?: number; wet?: number; walk?: number; shade?: boolean; mood?: Mood; shut?: number }) {
  renderer.setPixelRatio(1); renderer.setSize(o.w, o.h, false); camera.aspect = o.w / o.h; sky.set(hour); LIT.uWet.value.set(o.wet ?? 0, 0, o.wet ?? 0, 3); LIGHT.haze.from.value = 320; roof.visible = !!o.shade; roof.position.copy(sky.toSun).multiplyScalar(9).setY(Math.max(4, sky.toSun.y * 9));
  for (const f of people) { f.model.rotation.y = o.turn ?? 0; f.life.mood = o.mood ?? 'calm'; f.life.target = FRONT; for (let i = 0; i < 30; i++) f.walk(1 / 30, o.walk ?? 0); if (o.shut !== undefined) f.living.face.x = o.shut; f.model.updateMatrixWorld(true); }
  if (cars.length) { const c = cars[k], [side, level = '3'] = what.split('/'), z = c.bb[5]; for (const o of cars) o.hide(); c.place(+level);
    const from: Record<string, number[]> = { front: [2.5, 1.35, z + 2.9], rear: [-2.5, 1.4, -z - 2.9], side: [5.6, 1.3, 0.2], nose: [1.0, 0.95, z + 1.3], tail: [-1.0, 1.05, -z - 1.3], flank: [2.3, 1.2, 0.9] }, to: Record<string, number[]> = { nose: [0.35, 0.62, z - 0.3], tail: [-0.35, 0.75, -z + 0.3], flank: [0.6, 0.75, 0.3] };
    camera.position.set(...(from[side] as [number, number, number])); camera.fov = side === 'side' ? 42 : 40; camera.lookAt(new THREE.Vector3(...((to[side] ?? [0, 0.68, 0]) as [number, number, number]))); camera.updateProjectionMatrix(); return finish(); }
  const f = people[k], [move, when] = what.split('/'), film = when !== undefined; people.forEach((o, i) => { o.model.visible = !film || i === k; if (film) o.model.position.set((i - (names.length - 1) / 2) * 0.8, 0, 0); });
  const x = f.model.position.x; if (film) { act(f, move, +when); f.model.updateMatrixWorld(true); }
  const set = (fx: number, fy: number, fz: number, t: THREE.Vector3, fov: number) => { camera.position.set(fx, fy, fz); camera.fov = fov; camera.lookAt(t); camera.updateProjectionMatrix(); };
  const head = at(f, 3), hand = at(f, 9);
  if (film && o.w === o.h) { const h = at(f, 9); set(h.x + 0.5, h.y + 0.1, h.z + 1, h, 22); }
  else if (film) set(x + 0.9, 1.25, 6, new THREE.Vector3(x, 0.95, 0), 26);
  else if (what === 'face') set(head.x + 0.3, head.y + 0.13, head.z + 1.2, head.clone().add(new THREE.Vector3(0, 0.1, 0.03)), 15);
  // The whole head of hair down to the shoulder blades; the person turns, the light stays.
  else if (what === 'head') set(head.x + 0.25, head.y + 0.08, head.z + 2.1, head.clone().add(new THREE.Vector3(0, -0.02, 0)), 18);
  else if (what === 'eyes') set(head.x + 0.1, head.y + 0.17, head.z + 1.0, head.clone().add(new THREE.Vector3(0, 0.15, 0.06)), 7);
  else if (what === 'hand') set(hand.x - 0.5, hand.y + 0.15, hand.z + 0.75, hand.clone().add(new THREE.Vector3(0, -0.07, 0)), 20);
  else if (what === 'chest') set(x + 0.5, 1.45, 1.9, new THREE.Vector3(x, 1.25, 0), 22);
  else if (what === 'group') set(0.6, 1.45, 2.6 + names.length * 0.62, new THREE.Vector3(0, 0.95, 0), 42);
  else set(x + 0.7, 1.35, 4.2, new THREE.Vector3(x, 0.92, 0), 28);
  return finish();
}
function finish() {
  sky.update(1 / 60, camera.position); LIT.uShadeAt.value.w = 0; camera.updateMatrixWorld(); sky.follow(camera, camera.getWorldDirection(look)); post?.resize();
  renderer.info.autoReset = false;
  for (let i = 0; i < 2; i++) { renderer.info.reset(); if (post) { post.reach.value = 1.7; post.render(scene, camera, false, { dir: sky.toSun, rays: 0 }); } else renderer.render(scene, camera); }
  info.tris = renderer.info.render.triangles; info.calls = renderer.info.render.calls;
  return canvas.toDataURL('image/jpeg', 0.95);
}
Object.assign(window, { __studio: { shoot, info, people, scene, renderer, camera, sky } });
