// Takes off a car's model what wreck.ts says is broken.
import type * as THREE from 'three';
import type { CarModel } from '../render/carmodel.ts';
import type { Break, Wreck } from './wreck.ts';

function drop(o: THREE.Object3D) { o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); }

/** What broke just now. `loose` gets the parts that fly off, `glass` the places of panes that burst. */
export function show(list: Break[], w: Wreck, full: CarModel | null, loose: (o: THREE.Object3D) => void, glass: (at: THREE.Vector3) => void) {
  if (!full) return;
  for (const b of list) {
    if ('lamp' in b) continue;
    if ('wheel' in b) { const o = full.wheelOff(b.wheel, b.how); if (o) loose(o); continue; }
    if (b.how === 'craze') { full.craze(b.bit); continue; }
    const o = full.snap(b.bit, b.how === 'hang');
    if (!o || b.how === 'hang') continue;
    if (b.how === 'off') loose(o); else { glass(o.position); drop(o); }
  }
  full.dark(w.lamps);
}

/** All of it at once and in silence, on a model that is as new: a car that was far away is drawn in full again. */
export function redo(w: Wreck, full: CarModel) {
  for (const [bit, how] of w.panes) if (how === 'craze') full.craze(bit); else { const o = full.snap(bit); if (o) drop(o); }
  for (const bit of w.off) { const o = full.snap(bit); if (o) drop(o); }
  for (const bit of w.hanging.keys()) full.snap(bit, true);
  w.wheels.forEach((t, i) => full.wheelOff(i, t)); full.dark(w.lamps);
}
