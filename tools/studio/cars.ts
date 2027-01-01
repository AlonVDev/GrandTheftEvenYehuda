// Cars in the same small room as the people: `car=r_corolla,leon` in the address, each as a detailed model in front and as the light models that stand further away behind it.
import * as THREE from 'three';
import { BOOK, type BookKind } from '../../src/game/carbook.ts';
import { type CarKind, SPECS } from '../../src/game/carspecs.ts';
import type { Assets } from '../../src/render/assets.ts';
import { CarModel } from '../../src/render/carmodel.ts';
import { Fleet, type FleetIndex } from '../../src/render/fleet.ts';
import type { Quality } from '../../src/render/quality.ts';

const COLORS = [0xb9bdc2, 0xf2f2f0, 0x20406e, 0x8d1018, 0x3a3d42];
export interface Shown { kind: string; model: CarModel; place(level: number): void; hide(): void; bb: number[] }

export async function showCars(kinds: string[], assets: Assets, q: Quality, env: THREE.Texture, scene: THREE.Scene): Promise<Shown[]> {
  const levels = await Promise.all(q.fine.files.map(async (n) => ({ index: (await (await fetch(`/cars/${n}.json`)).json()) as FleetIndex, data: await assets.file(`cars/${n}.bin`) })));
  const fleet = new Fleet(levels, 64, env, !q.phone, BOOK), out: Shown[] = []; scene.add(fleet.mesh);
  const unknown = kinds.filter((k) => !SPECS[k as CarKind]); if (unknown.length) throw new Error(`no such car: ${unknown}`);
  for (const [i, kind] of kinds.entries()) {
    const made = BOOK.get(kind as BookKind), base = made?.base ?? kind, detail = q.phone ? 'far' : 'full', size = SPECS[kind as CarKind].size, color = COLORS[i % COLORS.length];
    const g = await assets.late(`cars/${base}${q.suffix}.glb`), model = new CarModel(g, color, detail, env, size, made);
    model.line(await assets.late(`cars/${base}_in${q.phone ? '_s' : ''}.glb`)); model.setPaint(color);
    const turn = new THREE.Quaternion(), at = new THREE.Vector3(), id = fleet.add(kind, new THREE.Color(color)); scene.add(model.group); model.group.visible = false; fleet.show(id, false);
    // Level 3 is the detailed model, 0 to 2 the light ones.
    out.push({ kind, model, bb: model.shape.bb, place: (level) => { model.group.visible = level > 2; fleet.show(id, level <= 2); if (level > 2) { model.place(at, turn); (['fl', 'fr', 'rl', 'rr'] as const).forEach((w, k) => model.setWheel(k, w, 0, 0, 0)); } else { fleet.place(id, at, turn, size); fleet.level(id, level); } }, hide: () => { model.group.visible = false; fleet.show(id, false); } });
  }
  return out;
}
