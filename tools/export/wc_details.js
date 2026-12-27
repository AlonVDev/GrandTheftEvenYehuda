// Runs inside the White City page after wc_page.js. Adds what v178 to v191 brought: garden plants, parts on house walls,
// power poles and cracks in the roads. `__EXPORT.details()` returns the contents of data/in/wc/details.json.
(() => {
  const E = window.__EXPORT, X0 = -900, Y0 = -1900, X1 = 2100, Y1 = 3050, UNIT = 0.08;
  const b64 = (a) => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const inside = (x, y) => x > X0 && x < X1 && y > Y0 && y < Y1;
  const sets = (re) => window.__LODI.SETS.filter((S) => re.test(S.o.name || ''));
  const turn = (a) => Math.round((((a / (2 * Math.PI)) % 1) + 1) % 1 * 65535);
  const table = (columns, rows) => ({ columns, count: rows.length, data: b64(Uint16Array.from(rows.flat())) });

  /** Every bush and modelled plant. `row` is White City's number for kind and colour; hedge bushes are left out, our hedges stand on our own plots. */
  function plants() {
    const rows = [];
    for (const S of sets(/^(bush|flo_)/)) for (let i = 0; i < S.n; i++) {
      const m = S.M.subarray(i * 16, i * 16 + 16), x = m[12] + E.DX, y = -(m[14] + E.DZ), sx = Math.hypot(m[0], m[1], m[2]), sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10]);
      if (!inside(x, y) || (S.o.name === 'bush' && Math.abs(sx - sz) > 1e-3)) continue;
      rows.push([Math.round((x - X0) / UNIT), Math.round((y - Y0) / UNIT), turn(Math.atan2(-m[2], m[0])), Math.round(sx * 100), Math.round(sy * 100), S.C[i * 3]]);
    }
    return table(['x', 'y', 'turn', 'width', 'height', 'row'], rows);
  }

  /** Parts on walls, by building, wall and metres along and up it, so they go where the house goes. */
  function onWalls() {
    const cells = new Map(), key = (x, y) => Math.floor(x / 8) * 1e4 + Math.floor(y / 8);
    for (const b of window.__EYC.BL) if (b && b.P) b.P.forEach((p, e) => {
      const q = b.P[(e + 1) % b.P.length], a = [E.X(p[0]), E.Y(p[1])], c = [E.X(q[0]), E.Y(q[1])], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (l < 0.3) return;
      const w = { id: b.i, e, a, u: [(c[0] - a[0]) / l, (c[1] - a[1]) / l], l, base: b.base }, used = new Set();
      for (let t = 0; t <= l + 4; t += 4) { const s = Math.min(t, l), k = key(a[0] + w.u[0] * s, a[1] + w.u[1] * s); if (!used.has(k)) { used.add(k); (cells.get(k) ?? cells.set(k, []).get(k)).push(w); } }
    });
    const kinds = [], rows = []; let lost = 0;
    for (const S of sets(/^kit_w_/)) {
      const kind = kinds.push(S.o.name.slice(6)) - 1;
      for (let i = 0; i < S.n; i++) {
        const m = S.M.subarray(i * 16, i * 16 + 16), x = m[12] + E.DX, y = -(m[14] + E.DZ), h = Math.hypot(m[0], m[2]), fx = m[8] / Math.hypot(m[8], m[10]), fy = -m[10] / Math.hypot(m[8], m[10]);
        if (!inside(x, y)) continue;
        let best = null, d = 0.5;
        for (let i2 = -1; i2 <= 1; i2++) for (let j = -1; j <= 1; j++) for (const w of cells.get(key(x + i2 * 8, y + j * 8)) ?? []) {
          const t = (x - w.a[0]) * w.u[0] + (y - w.a[1]) * w.u[1], off = Math.abs((x - w.a[0]) * w.u[1] - (y - w.a[1]) * w.u[0]), flat = Math.abs(fx * w.u[0] + fy * w.u[1]);
          if (t > -0.1 && t < w.l + 0.1 && off < d && flat < 0.2) { d = off; best = [w.id, w.e, Math.max(0, Math.round(t * 100)), Math.max(0, Math.round((m[13] - w.base) * 100) + 500), Math.round(Math.hypot(m[4], m[5], m[6]) * 100), kind]; }
        }
        if (best && h > 0.1) rows.push(best); else lost++;
      }
    }
    return { kinds, lost, ...table(['building', 'edge', 'along', 'up5m', 'height', 'kind'], rows) };
  }

  /** Poles: x, y, direction of their street, kind (0 wood, 1 concrete, 2 steel), cable (0 four wires on a cross-arm, 1 one twisted cable); spans join two of them; transformers hang on some. */
  function poles() {
    const P = window.__EYPOL, r = (v) => Math.round(v * 1000) / 1000, trafo = new Set();
    for (const S of sets(/^pole_trafo$/)) for (let i = 0; i < S.n; i++) {
      const x = S.M[i * 16 + 12], z = S.M[i * 16 + 14]; let best = 0, d = 1e9;
      P.PO.forEach((q, k) => { const e = Math.hypot(q[0] - x, q[2] - z); if (e < d) { d = e; best = k; } });
      if (d < 1.5) trafo.add(best);
    }
    return { poles: P.PO.map((q, i) => [E.X(q[0]), E.Y(q[2]), r(q[3]), q[4], q[5], trafo.has(i) ? 1 : 0]), spans: P.SP.map((s) => [P.PO.indexOf(s[0]), P.PO.indexOf(s[1])]) };
  }

  /** Cracks and holes in the asphalt: middle, direction along, width, length, picture cell (row * 4 + column), mirrored (1 across, 2 along).
   *  `__CRKREC` holds the arguments of every call of `dec` in eycracks.js; serve the page with that function wrapped. */
  function cracks() {
    const rows = [];
    for (const [i, j, x, z, dx, dz, w, l, mx, my] of window.__CRKREC) {
      const X = x + E.DX, Y = -(z + E.DZ);
      if (inside(X, Y)) rows.push([Math.round((X - X0) / UNIT), Math.round((Y - Y0) / UNIT), turn(Math.atan2(-dz, dx)), Math.round(w * 100), Math.round(l * 100), j * 4 + i, mx + 2 * my]);
    }
    return table(['x', 'y', 'turn', 'width', 'length', 'cell', 'flip'], rows);
  }

  E.details = () => ({ note: `White City v191. Tables are base64 Uint16; x and y count ${UNIT} m from (${X0}, ${Y0}), turn is 65536ths of a circle, sizes are cm (plant width and height: hundredths of the model).`, x0: X0, y0: Y0, unit: UNIT, plants: plants(), walls: onWalls(), ...poles(), cracks: cracks() });
  /** The picture of the cracks: four by four cells, see-through. */
  E.crackPicture = () => { const i = window.__CRKM.map.image, c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/png'); };
  return 'ok';
})();
