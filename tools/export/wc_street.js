// Runs inside the White City page (opened with wc_open.mjs, after wc_page.js): what lies and stands on the streets.
// Returns lines, islands, humps, rails and signs in our frame; street_items.py turns them into data/in/wc/street_items.json.
(() => {
  const E = window.__EXPORT, R = window.__REC, X0 = -900, Y0 = -1900, X1 = 2100, Y1 = 3050;
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  const inside = ([x, y]) => x > X0 && x < X1 && y > Y0 && y < Y1, at = (x, z) => [E.X(x), E.Y(z)], dir = (x, z) => [r3(x), r3(-z)];
  const BUMP = window.__EYBUMP, old = [3257.5 - 1500, -422.5 - 4800];
  return {
    marks: R.mark.map(([a, b, c, d, color]) => ({ color, ring: [a, b, c, d].map((p) => at(p[0], p[2])) })).filter((m) => inside(m.ring[0])),
    items: R.item.map(([i, j, x, z, dx, dz, w, l]) => [i + 4 * j, ...at(x, z), ...dir(dx, dz), r2(w), r2(l)]).filter((q) => inside(q.slice(1))),
    medians: R.median.map((K) => K.map((p) => [...at(p[0], p[1]), r2(p[2])])).filter((K) => K.some(inside)),
    medianLamps: window.__EYMED.LM2.map((o) => [...at(o[0], o[1]), r3(o[3])]).filter(inside),
    rounds: [...R.round.map((q) => [...at(q.x, q.z), r2(q.r), r2(q.bed), r2(q.h)]), [...at(...old), 0, 0, 0]].filter(inside),
    splitters: R.splitter.map((Q) => Q.map((p) => at(p[0], p[1]))).filter((Q) => inside(Q[0])),
    roundSigns: R.post.map((q) => [...at(q[0], q[1]), ...dir(q[2], q[3])]).filter(inside),
    nameSigns: R.name.map((q) => [...at(q[0], q[1]), ...dir(q[2], q[3]), q[4]]).filter(inside),
    noiseWalls: R.noise.map((Q) => Q.map((p) => at(p[0], p[1]))).filter((Q) => Q.some(inside)),
    bumps: BUMP.BMP.map((o) => [...at(o.x, o.z), ...dir(o.dx, o.dz), ...at(o.x + o.nx * o.W0, o.z + o.nz * o.W0), ...at(o.x + o.nx * o.W1, o.z + o.nz * o.W1)]).filter(inside),
    stairs: BUMP.STP.map((o) => [...at(o.x0, o.z0), ...dir(o.dx, o.dz), r2(o.l), r2(o.w), r2(o.ya), r2(o.yb), o.n]).filter(inside),
    bays: window.__PKS.map((q) => [...at(q[0], q[1]), ...at(q[4], q[5]), r3(q[2]), q[3]]).filter(inside),
    rails: window.__EYGR_.GP.map((q) => [...at(q[0], q[1]), ...at(q[2], q[3]), q[4]]).filter(inside),
  };
})();
