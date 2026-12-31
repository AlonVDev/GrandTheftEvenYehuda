// Things that were knocked loose: car doors and bonnets, bins and lumps of masonry. They fall and roll for a while, then they are cleared away.
import type * as Rapier from '@dimforge/rapier3d';
import * as THREE from 'three';
import type { Physics } from '../world/physics.ts';

/** Collision group of loose things: wheels don't stand on them. The high half is what a thing is, the low half what it touches. */
export const LOOSE = 0x0002ffff, NOT_LOOSE = 0xfffffffd;
const MOST = 60, LIFE = 45;
interface Piece { body: Rapier.RigidBody; look: THREE.Object3D; middle: THREE.Vector3; t: number; life: number }

export class Debris {
  private readonly pieces: Piece[] = [];
  private readonly v = new THREE.Vector3();
  constructor(private readonly physics: Physics, private readonly scene: THREE.Scene) {}

  /** `size` is the box round the thing, `middle` its centre in the thing's own frame, `push` its speed at the start. */
  add(look: THREE.Object3D, size: THREE.Vector3, middle: THREE.Vector3, mass: number, push: THREE.Vector3, spin: THREE.Vector3) {
    if (this.pieces.length >= MOST) this.remove(this.pieces[0]);
    const { R, world } = this.physics, p = this.v.copy(middle).applyQuaternion(look.quaternion).add(look.position);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(look.quaternion).setLinvel(push.x, push.y, push.z).setAngvel(spin).setLinearDamping(0.2).setAngularDamping(0.8));
    const round = look.userData.round ? R.ColliderDesc.cylinder(size.x / 2, size.y / 2).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : null;
    world.createCollider((round ?? R.ColliderDesc.cuboid(Math.max(0.03, size.x / 2), Math.max(0.03, size.y / 2), Math.max(0.03, size.z / 2))).setMass(mass).setFriction(0.8).setRestitution(0.15).setCollisionGroups(LOOSE), body);
    this.scene.add(look); this.hold(look, body, middle.clone(), LIFE);
  }

  /** Look after a body that somebody else made, for `life` seconds. */
  hold(look: THREE.Object3D, body: Rapier.RigidBody, middle: THREE.Vector3, life: number) { this.pieces.push({ body, look, middle, t: 0, life }); }

  update(dt: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i], b = p.body.translation(), r = p.body.rotation();
      p.t += dt;
      if (p.t > p.life || b.y < -20) { this.remove(p); continue; }
      p.look.quaternion.set(r.x, r.y, r.z, r.w); p.look.position.copy(p.middle).negate().applyQuaternion(p.look.quaternion); p.look.position.x += b.x; p.look.position.y += b.y; p.look.position.z += b.z;
    }
  }
  private remove(p: Piece) { this.pieces.splice(this.pieces.indexOf(p), 1); this.scene.remove(p.look); if (p.look.userData.own) p.look.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.physics.world.removeRigidBody(p.body); }
  get count() { return this.pieces.length; }
}
