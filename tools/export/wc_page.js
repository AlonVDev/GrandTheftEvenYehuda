// Runs inside the White City page. Returns the town's facts in our frame: x east, y north, metres.
// `window.__EXPORT` gives each fact file as an object; the caller writes each one to data/in/wc/.
(() => {
  const DX = -1779.4, DZ = 5572.2; // White City world -> our frame
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  const X = (x) => r2(x + DX), Y = (z) => r2(-(z + DZ));
  const IN = { x0: -900, x1: 2100, y0: -1900, y1: 3050 };
  const inside = (x, y) => x > IN.x0 && x < IN.x1 && y > IN.y0 && y < IN.y1;
  const hex = (c) => (c && c.isColor ? '#' + c.clone().convertLinearToSRGB().getHexString() : null);
  const E = window.__EYC;

  function buildings() {
    const out = [];
    for (const b of E.BL) {
      if (!b || !b.P || !inside(b.cx + DX, -(b.cz + DZ))) continue;
      const o = { id: b.i, kind: b.k, floors: b.f, h: r2(b.h), roof: b.roof, ring: b.P.map((p) => [X(p[0]), Y(p[1])]), ground: r2(b.gnd), base: r2(b.base), top: r2(b.top), facade: b.fk, wall: hex(b.wc), roofColor: hex(b.rtC) };
      if (b.door) { o.door = [X(b.door[0]), Y(b.door[1])]; o.doorEdge = b.de; }
      if (b.sgf) o.shopFloor = true;
      if (b.cust) o.custom = b.cust;
      if (b.anx !== undefined) o.annexOf = b.anx;
      if (b.rect) o.rect = [X(b.rect[0]), Y(b.rect[1]), r2(b.rect[2]), r2(b.rect[3]), r3(-b.rect[4])];
      const R = b.roof === 5 && E.shapeOf(b.i);
      if (R) {
        const f = (r) => [X(r.x), Y(r.z), r2(r.w), r2(r.d), r3(-r.a), r.e, r.p];
        o.wings = R.T.map(f); o.pits = R.F.map(f);
      }
      if (b.wo) { o.openings = []; for (let i = 0; i < b.wo.length; i += 6) o.openings.push([b.wo[i], r2(b.wo[i + 1]), r2(b.wo[i + 2]), r2(b.wo[i + 3]), r2(b.wo[i + 4]), b.wo[i + 5]]); }
      out.push(o);
    }
    return { buildings: out };
  }

  /** Bare ground heights in centimetres, rows from south to north. */
  function ground(step = 4) {
    const nx = Math.round((IN.x1 - IN.x0) / step) + 1, ny = Math.round((IN.y1 - IN.y0) / step) + 1, d = new Int16Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = Math.round(window.__EYMY0(IN.x0 + i * step - DX, -(IN.y0 + j * step) - DZ) * 100);
    let s = ''; const u = new Uint8Array(d.buffer);
    for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return { x0: IN.x0, y0: IN.y0, step, nx, ny, cm: btoa(s) };
  }

  /** Every copy of the named repeated props: [x, y, height, yaw, scale]. */
  function places(names) {
    const out = {};
    for (const S of window.__LODI.SETS) {
      const n = S.o.name; if (!names.includes(n)) continue;
      const L = (out[n] ??= []);
      for (let i = 0; i < S.n; i++) {
        const m = S.M.subarray(i * 16, i * 16 + 16), x = m[12] + DX, y = -(m[14] + DZ);
        if (!inside(x, y)) continue;
        const s = Math.hypot(m[0], m[1], m[2]);
        L.push([r2(x), r2(y), r2(m[13]), r3(Math.atan2(-m[2], m[0])), r2(s)]);
      }
    }
    return out;
  }

  function trees() {
    return { kinds: ['ficus', 'olive', 'jacaranda', 'citrus', 'eucalyptus', 'pine'], trees: window.__TRS.filter((t) => inside(t.x + DX, -(t.z + DZ))).map((t) => { const e = t.m.elements; return [X(t.x), Y(t.z), r2(t.y), t.v, r2(Math.hypot(e[0], e[1], e[2])), r2(Math.hypot(e[4], e[5], e[6])), r2(Math.atan2(-e[2], e[0]))]; }) };
  }

  /** A mesh as plain arrays, in its own frame. */
  function geom(g) {
    const A = g.attributes, o = { p: Array.from(A.position.array, r3) };
    if (A.normal) o.n = Array.from(A.normal.array, (v) => r2(A.normal.normalized && A.normal.array instanceof Int8Array ? v / 127 : v));
    if (A.color) { const k = A.color.array instanceof Uint8Array ? 1 / 255 : 1; o.c = Array.from(A.color.array, (v) => r3(v * k)); o.cs = A.color.itemSize; }
    if (A.uv) o.u = Array.from(A.uv.array, r3);
    if (g.index) o.i = Array.from(g.index.array);
    return o;
  }
  /** Named prop sets, three levels each. */
  function props(re) {
    const out = {};
    for (const S of window.__LODI.SETS) {
      const n = S.o.name; if (!n || !new RegExp(re).test(n)) continue;
      let k = n; for (let j = 2; out[k]; j++) k = n + '_' + j;
      out[k] = S.geos.map(geom);
    }
    return out;
  }

  window.__EXPORT = { DX, DZ, buildings, ground, places, trees, props, geom, X, Y };
  return 'ok';
})();

// Models: the grown trees and the Karaso centre.
(() => {
  const E = window.__EXPORT, scene = window.__wc.scene;

  /** [kind][level] = { wood, leaves }, in the order White City builds them. */
  E.treeModels = () => {
    const L = [];
    scene.traverse((o) => { if (o.isInstancedMesh && o.material.map && o.material.color.getHexString() === '635446') L.push([o, null]); else if (o.isInstancedMesh && o.material.defines && 'WCLEAF' in o.material.defines && o.material.map && o.material.alphaTest === 0.5 && L.length && !L.at(-1)[1]) L.at(-1)[1] = o; });
    return L.map(([w, l]) => ({ wood: E.geom(w.geometry), leaves: E.geom(l.geometry), leafColor: '#' + l.material.color.getHexString() }));
  };

  /** Triangles of the town's merged meshes whose material is in `names` and whose first corner lies in the ring (world x, z). */
  E.cut = (ringOurs, names, origin) => {
    const ring = ringOurs.map(([x, y]) => [x - E.DX, -y - E.DZ]), O = [origin[0] - E.DX, origin[1], -origin[2] - E.DZ];
    const pip = (x, z) => { let s = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
    const nm = new Map(); for (const src of [window.__N3, window.__EYMATS]) for (const k in src) if (src[k] && src[k].isMaterial) nm.set(src[k], k);
    const out = {}, V = new THREE.Vector3(), Nn = new THREE.Vector3(), M3 = new THREE.Matrix3();
    scene.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
      const n = nm.get(o.material) || o.name; if (!names.includes(n)) return;
      const g = o.geometry, P = g.attributes.position?.array; if (!P) return;
      const A = g.attributes, I = g.index && g.index.array, c = I ? I.length : P.length / 3, D = (out[n] ??= { p: [], n: [], c: [], u: [], i: [], cs: 3 });
      const mats = []; if (o.isInstancedMesh) for (let k = 0; k < o.count; k++) mats.push(new THREE.Matrix4().fromArray(o.instanceMatrix.array, k * 16)); else mats.push(o.matrixWorld);
      mats.forEach((m, mi) => {
        const map = new Map(); M3.getNormalMatrix(m); const ic = o.isInstancedMesh && o.instanceColor ? o.instanceColor.array.subarray(mi * 3, mi * 3 + 3) : [1, 1, 1];
        for (let t = 0; t < c; t += 3) {
          const a = I ? I[t] : t; V.fromArray(P, a * 3).applyMatrix4(m); if (!pip(V.x, V.z)) continue;
          for (let k = 0; k < 3; k++) {
            const v = I ? I[t + k] : t + k; let q = map.get(v);
            if (q === undefined) {
              q = D.p.length / 3; map.set(v, q); V.fromArray(P, v * 3).applyMatrix4(m); D.p.push(+(V.x - O[0]).toFixed(3), +(V.y - O[1]).toFixed(3), +(V.z - O[2]).toFixed(3));
              const nk = A.normal.array instanceof Int8Array ? 127 : 1; Nn.set(A.normal.array[v * 3] / nk, A.normal.array[v * 3 + 1] / nk, A.normal.array[v * 3 + 2] / nk).applyMatrix3(M3).normalize(); D.n.push(+Nn.x.toFixed(2), +Nn.y.toFixed(2), +Nn.z.toFixed(2));
              if (A.color) { const s = A.color.itemSize, ck = A.color.array instanceof Uint8Array ? 1 / 255 : 1; for (let j = 0; j < 3; j++) D.c.push(+(A.color.array[v * s + j] * ck * ic[j]).toFixed(3)); } else D.c.push(...ic);
              D.u.push(A.uv ? +A.uv.array[v * 2].toFixed(4) : 0, A.uv ? +A.uv.array[v * 2 + 1].toFixed(4) : 0);
            }
            D.i.push(q);
          }
        }
      });
    });
    return out;
  };

  /** A canvas texture drawn by White City's own code, as a data URL. */
  E.picture = (name) => { const m = window.__N3[name] || window.__EYMATS[name], i = m && m.map && m.map.image; if (!i) return ''; if (i.src) return i.src; const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/jpeg', 0.86); };
  return 'ok';
})();
