// The shadows of lamps. All lamps shine through one picture (lamps.ts); the two that matter most to the eye also get a shadow map:
// the street lamp overhead, and the headlamps close by or else the next street lamp. Each takes away only its own share of the light.
import * as THREE from 'three';
import type { Beam } from './lamps.ts';
import { LIT } from './lit.ts';
import { MIRROR_LAYER } from './mirror.ts';

/** Half the angle a street lamp and a headlamp shine over, and how far; degrees and metres. */
const WIDE = { lamp: 75, head: 42 }, REACH = { lamp: 24, head: 34 };
/** Seconds in which a shadow fades when another lamp takes the place, and metres by which the other one must be nearer. */
const FADE = 0.35, NEARER = 3;
/** Metres to which the headlamps of others throw shadows. */
const OTHERS = 22;
/** Frames between two drawings of the moon's shadows, and of the sun's while the lamps are being lit. */
const MOON = 12, DUSK = 2;

type Source = { bulb: number; car: null } | { bulb: null; car: Beam };
interface Slot { light: THREE.SpotLight; from: Source | null; at: THREE.Vector3; much: number }

export class LampShades {
  private readonly slots: Slot[];
  private frame = 0;

  constructor(scene: THREE.Scene, size: number, private readonly sun: THREE.DirectionalLight) {
    this.slots = [0, 1].map(() => {
      const light = new THREE.SpotLight(0x000000, 0), s = light.shadow; light.castShadow = true;
      s.mapSize.set(size, size); s.autoUpdate = false; s.needsUpdate = true; s.camera.near = 0.5; s.bias = -0.0012; s.normalBias = 0.05; s.radius = 2.4;
      light.layers.enable(MIRROR_LAYER); scene.add(light, light.target);
      return { light, from: null, at: new THREE.Vector3(), much: 0 };
    });
  }

  /** `bulbs`: x, y, z of the street lamps near `at`; `mine`: the car the player drives. */
  update(dt: number, dark: number, at: THREE.Vector3, bulbs: readonly number[], cars: readonly Beam[], mine: Beam | null, shine: (x: number, z: number) => number) {
    const s = this.sun.shadow; this.frame++;
    if (dark <= 0) { s.autoUpdate = true; for (const [i, l] of this.slots.entries()) { l.from = null; l.much = 0; LIT.uCast.value[i].w = 0; } return; }
    s.autoUpdate = false; if (this.frame % (dark < 1 ? DUSK : MOON) === 0) s.needsUpdate = true;
    const far = (i: number) => Math.hypot(bulbs[i * 3] - at.x, bulbs[i * 3 + 2] - at.z), order: number[] = [];
    for (let i = 0; i < bulbs.length / 3; i++) if (far(i) < REACH.lamp * 1.6) order.push(i);
    order.sort((a, b) => far(a) - far(b));
    let beam: Beam | null = mine, near = OTHERS;
    if (!beam) for (const c of cars) { const d = c.position.distanceTo(at); if ((c.driven || c.pilot) && d < near) { near = d; beam = c; } }
    this.take(0, order.length ? { bulb: order[0], car: null } : null, dt, bulbs, at);
    this.take(1, beam ? { bulb: null, car: beam } : order.length > 1 ? { bulb: order[1], car: null } : null, dt, bulbs, at);
    // A lamp that flickers loses its shadow with its light.
    for (const [i, l] of this.slots.entries()) if (l.from && !l.from.car) LIT.uCastWay.value[i].z = shine(l.at.x, l.at.z);
    // One map a frame: at night they take turns, so that a frame costs no more than by day.
    const turn = this.slots[this.frame & 1].much > 0 ? this.frame & 1 : (this.frame + 1) & 1, l = this.slots[turn]; if (l.much > 0) l.light.shadow.needsUpdate = true;
  }

  private take(i: number, want: Source | null, dt: number, bulbs: readonly number[], eye: THREE.Vector3) {
    const l = this.slots[i], place = LIT.uCast.value[i], way = LIT.uCastWay.value[i], here = new THREE.Vector3();
    if (want?.bulb != null) here.fromArray(bulbs, want.bulb * 3);
    const flat = (v: THREE.Vector3) => Math.hypot(v.x - eye.x, v.z - eye.z);
    // The lists of lamps are made anew all the time: a lamp is known by where it stands.
    const same = !!want && !!l.from && (want.car ? l.from.car === want.car : !l.from.car && (here.distanceTo(l.at) < 0.1 || flat(here) > flat(l.at) - NEARER));
    if (!same && l.much > 0) { l.much = Math.max(0, l.much - dt / FADE); place.w = l.much; if (l.from?.car) this.aim(l, l.from.car, place, way); return; }
    if (!want) { l.from = null; place.w = 0; return; }
    if (!same) { l.from = want; if (want.bulb !== null) l.at.copy(here); }
    l.much = Math.min(1, l.much + dt / FADE);
    if (want.car) this.aim(l, want.car, place, way);
    else {
      const { light, at } = l; light.angle = (WIDE.lamp * Math.PI) / 180; light.distance = REACH.lamp + 6; light.position.copy(at); light.target.position.set(at.x, at.y - 5, at.z + 0.01);
      place.set(at.x, at.y, at.z, l.much); way.set(0, 0, 1, 5.8);
    }
    place.w = l.much;
  }

  private aim(l: Slot, c: Beam, place: THREE.Vector4, way: THREE.Vector4) {
    const s = Math.sin(c.heading), o = Math.cos(c.heading), p = c.position, bb = c.shape.bb, x = p.x + s * (bb[5] - 0.3), z = p.z + o * (bb[5] - 0.3), { light } = l;
    light.angle = (WIDE.head * Math.PI) / 180; light.distance = REACH.head; light.position.set(x, p.y + Math.min(0.75, bb[4] * 0.45), z); light.target.position.set(x + s * 10, light.position.y - 0.6, z + o * 10);
    place.set(x, light.position.y, z, l.much); way.set(s, o, 2.2, 3.4);
  }
}
