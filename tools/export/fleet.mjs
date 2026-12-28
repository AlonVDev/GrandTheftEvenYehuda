// Thins out the cars that fleet.py joined and packs them into public/cars/. Run by fleet.py with a folder, the faces per car and the name of the file.
import fs from 'node:fs';
import { MeshoptSimplifier as S } from '../../node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';

const FACES = Number(process.argv[3]), to_ = process.argv[4], from = process.argv[2], index = JSON.parse(fs.readFileSync(`${from}/index.json`, 'utf8')), parts = [], out = {}, bad = [];
let at = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = at; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
await S.ready;
for (const [kind, k] of Object.entries(index)) {
  const raw = fs.readFileSync(`${from}/${kind}.bin`), n = k.points, buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const p = new Float32Array(buf, 0, n * 3), nr = new Float32Array(buf, n * 12, n * 3), c = new Float32Array(buf, n * 24, n * 4), f = new Uint32Array(buf, n * 40, k.faces * 3);
  // Points that share place, colour and rough direction become one, or thinning stops at every seam.
  const seen = new Map(), to = new Uint32Array(n), keep = [];
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((d) => Math.round(p[i * 3 + d] * 400)).join() + '|' + [0, 1, 2].map((d) => Math.round(nr[i * 3 + d] * 1.5)).join() + '|' + [0, 1, 2, 3].map((d) => Math.round(c[i * 4 + d] * 5)).join();
    if (!seen.has(key)) { seen.set(key, keep.length); keep.push(i); }
    to[i] = seen.get(key);
  }
  const m = keep.length, P = new Float32Array(m * 3), A = new Float32Array(m * 7);
  keep.forEach((i, o) => { P.set(p.subarray(i * 3, i * 3 + 3), o * 3); A.set(nr.subarray(i * 3, i * 3 + 3), o * 7); A.set(c.subarray(i * 4, i * 4 + 4), o * 7 + 3); });
  let F = f.map((i) => to[i]); F = F.filter((_, i) => { const t = i - (i % 3); return F[t] !== F[t + 1] && F[t + 1] !== F[t + 2] && F[t] !== F[t + 2]; });
  const weights = [0.35, 0.35, 0.35, 0.5, 0.5, 0.5, 0.5];
  let [I] = S.simplifyWithAttributes(F, P, 3, A, 7, weights, null, Math.min(F.length, FACES * 3), 0.03, ['Prune']);
  if (I.length > FACES * 3 * 1.15) [I] = S.simplifySloppy(I, P, 3, null, Math.min(I.length, FACES * 3), 0.03);
  const used = [...new Set(I)], place = new Map(used.map((v, o) => [v, o])), pos = new Int16Array(used.length * 4), nrm = new Int8Array(used.length * 4), col = new Uint8Array(used.length * 4);
  used.forEach((v, o) => {
    for (let d = 0; d < 3; d++) { pos[o * 4 + d] = Math.round((P[v * 3 + d] / 8) * 32767); nrm[o * 4 + d] = Math.round(A[v * 7 + d] * 127); col[o * 4 + d] = Math.round(Math.min(1, A[v * 7 + 3 + d]) ** (1 / 2.2) * 255); }
    col[o * 4 + 3] = Math.round(A[v * 7 + 6] * 3) * 85;
  });
  out[kind] = { points: used.length, faces: I.length / 3, pos: put(pos), nrm: put(nrm), col: put(col), idx: put(new Uint16Array([...I].map((v) => place.get(v)))), bb: k.bb, wheels: k.wheels, tireR: k.tireR, eye: k.eye, steer: k.steer };
  if (I.length / 3 > FACES * 1.2 || used.length > 65535) bad.push(`${kind}: ${I.length / 3} faces`);
}
fs.writeFileSync(`public/cars/${to_}.bin`, Buffer.concat(parts)); fs.writeFileSync(`public/cars/${to_}.json`, JSON.stringify(out));
const all = Object.values(out).map((k) => k.faces);
console.log(`${bad.length ? 'FAIL' : 'PASS'} ${to_}: ${all.length} cars, ${Math.min(...all)}-${Math.max(...all)} faces, ${(at / 1e6).toFixed(2)} MB`); for (const b of bad.slice(0, 20)) console.log('  ' + b);
process.exit(bad.length ? 1 : 0);
