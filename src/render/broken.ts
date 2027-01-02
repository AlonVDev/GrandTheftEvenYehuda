// What was bent or broken in the street, drawn in place of the whole thing: one shape per tile and material, built anew at every hit.
// It lives as long as its tile; the map itself never changes.
import * as THREE from 'three';
import { type Gap, type Soup, left, soup } from './crumple.ts';
import type { Taken } from './propfield.ts';

/** A piece of the street as loose triangles, with the material it is drawn with. */
export interface Piece { soup: Soup; material: THREE.Material; shadow: boolean }
interface Lot { group: THREE.Group; pieces: Set<Piece>; meshes: Map<THREE.Material, THREE.Mesh> }

const MASONRY = new Set(['plaster', 'stone', 'paint', 'goods']);

export class Broken {
  private readonly lots = new Map<string, Lot>();

  add(key: string, group: THREE.Group, pieces: Piece[]) {
    let lot = this.lots.get(key);
    if (!lot) this.lots.set(key, (lot = { group, pieces: new Set(), meshes: new Map() }));
    for (const p of pieces) lot.pieces.add(p);
    this.build(lot, new Set(pieces.map((p) => p.material)));
  }
  remove(key: string, pieces: Piece[]) {
    const lot = this.lots.get(key);
    if (!lot) return;
    for (const p of pieces) lot.pieces.delete(p);
    this.build(lot, new Set(pieces.map((p) => p.material)));
  }
  drop(key: string) { const lot = this.lots.get(key); if (lot) for (const m of lot.meshes.values()) m.geometry.dispose(); this.lots.delete(key); }

  private build(lot: Lot, materials: Set<THREE.Material>) {
    for (const material of materials) {
      const list = [...lot.pieces].filter((p) => p.material === material && p.soup.pos.length); let mesh = lot.meshes.get(material);
      if (!list.length) { mesh?.removeFromParent(); mesh?.geometry.dispose(); lot.meshes.delete(material); continue; }
      const g = shape(list.map((p) => p.soup));
      if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; continue; }
      mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.castShadow = list[0].shadow; mesh.matrixAutoUpdate = false;
      lot.group.add(mesh); lot.meshes.set(material, mesh);
    }
  }
}

/** One shape of many heaps of triangles of the same material. */
export function shape(list: Soup[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), all = (k: 'pos' | 'nrm' | 'col' | 'uv') => { const out = new Float32Array(list.reduce((n, s) => n + s[k].length, 0)); let i = 0; for (const s of list) { out.set(s[k], i); i += s[k].length; } return out; };
  g.setAttribute('position', new THREE.BufferAttribute(all('pos'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(all('nrm'), 3)); g.setAttribute('color', new THREE.BufferAttribute(all('col'), list[0].tones));
  if (list[0].uv.length) g.setAttribute('uv', new THREE.BufferAttribute(all('uv'), 2));
  g.computeBoundingSphere();
  return g;
}

/** An object of the street as loose triangles where it stands. */
export function loosen(t: Taken, shadow: boolean): Piece[] {
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(t.matrix);
  return t.parts.map(({ geometry: g, material, tint }) => {
    const s = soup(3), pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), col = g.getAttribute('color'), uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined, n = g.index?.count ?? pos.count;
    for (let k = 0; k < n; k++) {
      const i = g.index ? g.index.getX(k) : k;
      v.fromBufferAttribute(pos, i).applyMatrix4(t.matrix); s.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize(); s.nrm.push(v.x, v.y, v.z);
      s.col.push((col?.getX(i) ?? 1) * tint[0], (col?.getY(i) ?? 1) * tint[1], (col?.getZ(i) ?? 1) * tint[2]);
      if (uv) s.uv.push(uv.getX(i), uv.getY(i));
    }
    return { soup: s, material, shadow };
  });
}

/** Take the masonry of one stretch out of the shapes of its tile, also out of the plain sheets that throw shadows. Returns it with the coping apart. */
export function pull(group: THREE.Group, g: Gap, top: number): (Piece & { coping: boolean })[] {
  const out: (Piece & { coping: boolean })[] = [], l = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1, dx = (g.bx - g.ax) / l, dz = (g.bz - g.az) / l, low = Math.min(g.ya, g.yb) - 0.7, high = Math.max(g.ya, g.yb) + top + 0.4;
  for (const o of group.children) {
    const m = o as THREE.Mesh, sheet = (o as THREE.InstancedMesh).isInstancedMesh && !o.name;
    if (!m.isMesh || !(MASONRY.has(m.name) || sheet)) continue;
    const idx = m.geometry.index!, a = idx.array, pos = m.geometry.getAttribute('position').array, nrm = m.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined, col = m.geometry.getAttribute('color') as THREE.BufferAttribute | undefined, s = soup(4);
    const mine = (v: number) => { const y = pos[v * 3 + 1]; if (y < low || y > high) return false; const x = pos[v * 3] - g.ax, z = pos[v * 3 + 2] - g.az, along = x * dx + z * dz; return along > -0.32 && along < l + 0.32 && Math.abs(x * dz - z * dx) < 0.36; };
    let from = Infinity, to = 0;
    for (let t = 0; t < a.length; t += 3) {
      if (!mine(a[t]) || !mine(a[t + 1]) || !mine(a[t + 2]) || a[t] === a[t + 1]) continue;
      if (nrm && col) for (let k = t; k < t + 3; k++) { const v = a[k]; s.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); s.nrm.push(nrm.getX(v), nrm.getY(v), nrm.getZ(v)); s.col.push(col.getX(v), col.getY(v), col.getZ(v), col.getW(v)); }
      a[t + 1] = a[t + 2] = a[t]; from = Math.min(from, t); to = t + 3;
    }
    if (from === Infinity) continue;
    idx.addUpdateRange(from, to - from); idx.needsUpdate = true;
    if (!sheet) out.push({ soup: s, material: m.material as THREE.Material, shadow: true, coping: m.name === 'paint' });
  }
  return out;
}

type P3 = [number, number, number];
/** Takes the triangles that `mine` chooses by their corners and the upright share of their direction out of the named shapes of a tile. */
export function pick(group: THREE.Object3D, names: Set<string>, mine: (a: P3, b: P3, c: P3, up: number) => boolean): (Piece & { name: string })[] {
  const out: (Piece & { name: string })[] = [], c: [P3, P3, P3] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const o of group.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !names.has(m.name)) continue;
    const g = m.geometry, idx = g.index, pos = g.getAttribute('position').array, nrm = g.getAttribute('normal') as THREE.BufferAttribute, col = g.getAttribute('color') as THREE.BufferAttribute | undefined, uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (!idx) continue;
    const a = idx.array, s = soup(col?.itemSize ?? 3); let from = Infinity, to = 0;
    for (let t = 0; t < a.length; t += 3) {
      if (a[t] === a[t + 1]) continue;
      for (let k = 0; k < 3; k++) { const v = a[t + k] * 3, p = c[k]; p[0] = pos[v]; p[1] = pos[v + 1]; p[2] = pos[v + 2]; }
      if (!mine(c[0], c[1], c[2], nrm.getY(a[t]))) continue;
      for (let k = t; k < t + 3; k++) {
        const v = a[k]; s.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); s.nrm.push(nrm.getX(v), nrm.getY(v), nrm.getZ(v));
        for (let i = 0; i < s.tones; i++) s.col.push(col ? col.getComponent(v, i) : 1);
        if (uv) s.uv.push(uv.getX(v), uv.getY(v));
      }
      a[t + 1] = a[t + 2] = a[t]; from = Math.min(from, t); to = t + 3;
    }
    if (from === Infinity) continue;
    idx.addUpdateRange(from, to - from); idx.needsUpdate = true;
    out.push({ soup: s, material: m.material as THREE.Material, shadow: m.castShadow, name: m.name });
  }
  return out;
}

/** A hedge is pressed down where somebody drove through it. `behind`: metres it stands beside its line. */
export function press(group: THREE.Group, g: Gap, behind: number) {
  const m = group.getObjectByName('hedge') as THREE.Mesh | undefined;
  if (!m) return;
  const at = m.geometry.getAttribute('position') as THREE.BufferAttribute, p = at.array, l = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1, dx = (g.bx - g.ax) / l, dz = (g.bz - g.az) / l; let from = Infinity, to = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - g.ax, z = p[i + 2] - g.az, s = x * dx + z * dz;
    if (s < -0.4 || s > l + 0.4 || Math.abs(x * dz - z * dx) > behind + 0.6 || left(g, s) === Infinity) continue;
    const ground = g.ya + ((g.yb - g.ya) * s) / l, up = p[i + 1] - ground;
    if (up > 3 || up < 0) continue;
    p[i + 1] = ground + up * 0.24; p[i] += g.dx * 0.25; p[i + 2] += g.dz * 0.25; from = Math.min(from, i); to = i + 3;
  }
  if (from !== Infinity) { at.addUpdateRange(from, to - from); at.needsUpdate = true; }
}
