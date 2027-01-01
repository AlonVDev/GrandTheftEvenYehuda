// What the door mirrors of the car you sit in or stand beside show: the street behind it with its traffic, drawn for one mirror at a time.
import * as THREE from 'three';
import { MIRROR_LAYER } from './mirror.ts';

/** What is seen in a door mirror besides what lacquer mirrors: the traffic. */
export const BEHIND_LAYER = 4;
/** Degrees of the street that a mirror shows from side to side, and how far it is turned outwards and down. */
const WIDE = 34, OUT = 7, DOWN = 3;

export interface Glasses { /** The middle of each mirror in the car's frame, left and right; width by height. */ at: readonly (readonly [THREE.Vector3, number] | null)[]; show(picture: THREE.Texture | null): void }
export interface Seen { position: THREE.Vector3; turn: THREE.Quaternion; dressed: { full: { mirrors: Glasses } | null } }

export class RearView {
  private readonly picture: THREE.WebGLRenderTarget;
  private readonly eye: THREE.PerspectiveCamera;
  private tick = 0;
  private shown: Glasses | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, /** Pixels across one mirror. */ private readonly size: number, reach: number) {
    this.picture = new THREE.WebGLRenderTarget(size * 2, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.eye = new THREE.PerspectiveCamera(WIDE, 1, 0.25, reach); this.eye.layers.set(MIRROR_LAYER); this.eye.layers.enable(BEHIND_LAYER);
  }

  /** Once a frame: `car` is the one whose mirrors can be seen, or null. */
  update(car: Seen | null) {
    const glasses = car?.dressed.full?.mirrors ?? null;
    if (glasses !== this.shown) { this.shown?.show(null); this.shown = glasses; this.tick = 0; }
    if (!car || !glasses) return;
    // One mirror in every second frame: thirty pictures a second in all.
    const turn = this.tick++; if (turn % 2 && turn > 3) return;
    const side = (turn > 3 ? turn / 2 : turn) % 2, at = glasses.at[side]; if (at) this.draw(car, at, side);
    if (turn >= 1) glasses.show(this.picture.texture);
  }

  private draw(car: Seen, [middle, shape]: readonly [THREE.Vector3, number], side: number) {
    const r = this.renderer, e = this.eye, d = THREE.MathUtils.DEG2RAD, before = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate, clear = r.autoClear;
    e.aspect = shape; e.fov = (2 * Math.atan(Math.tan((WIDE / 2) * d) / shape)) / d; e.updateProjectionMatrix();
    // A camera looks along -z, as a mirror on a car that points to +z does.
    e.rotation.set(-DOWN * d, (side ? OUT : -OUT) * d, 0, 'YXZ'); e.quaternion.premultiply(car.turn); e.position.copy(middle).applyQuaternion(car.turn).add(car.position); e.updateMatrixWorld(true);
    r.shadowMap.autoUpdate = false; this.picture.viewport.set(side * this.size, 0, this.size, this.size); this.picture.scissor.copy(this.picture.viewport); this.picture.scissorTest = true;
    r.setRenderTarget(this.picture); r.autoClear = true; r.render(this.scene, e);
    r.setRenderTarget(before); r.shadowMap.autoUpdate = shadows; r.autoClear = clear;
  }
}
