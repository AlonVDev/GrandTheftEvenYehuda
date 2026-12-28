// Runs inside the White City page (opened with wc_open.mjs, after wc_page.js): everything that was built from boxes and faces while a
// tag was set (parks, the mall, Hadassim, Irus HaArgaman, house extras), in White City's own frame; built.py turns it into data/in/wc/.
(() => {
  const E = window.__EXPORT, R = window.__REC, round = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, round(q)])) : v);
  const old = R.had ?? {}, had = {};
  for (const [k, g] of Object.entries(old)) had[k] = { p: round(Array.from(g.p)), n: round(Array.from(g.n)), c: round(Array.from(g.c)), u: round(Array.from(g.u)), i: Array.from(g.i) };
  const names = 'kit_gas kit_gset play_big0 play_big1 play_tower0 play_tower1 spring_rider0 spring_rider1 rope_net seesaw sandbox carousel drink_fountain park_bin bball_hoop goal_big goal_mini tennis_net volley_net dog_agility sail_mast mast_foot reeds water_tower tombstone orchard_tree bin_240 trash_bag recycling_point pylon_hv'.split(' ');
  const at = {}, models = {}, places = E.places([...names, 'kit_gas', 'kit_gset']);
  for (const S of window.__LODI.SETS) {
    const n = S.o.name;
    if (names.includes(n) && !models[n]) { models[n] = S.geos.map(E.geom); at[n] = S.M ? S.M.length : 0; }
  }
  // masts are stretched upwards only
  for (const S of window.__LODI.SETS) if (S.o.name === 'sail_mast') places.sail_mast = Array.from({ length: S.n }, (_, i) => { const m = S.M.subarray(i * 16, i * 16 + 16); return round([m[12] + E.DX, -(m[14] + E.DZ), m[13], 0, m[5]]); });
  const m4 = new Float32Array(16);
  window.__wc.scene.traverse((o) => {
    if (!o.isInstancedMesh || !/^(swing_|bin_)/.test(o.name)) return;
    models[o.name] = [E.geom(o.geometry)]; places[o.name] = [];
    for (let i = 0; i < o.count; i++) { m4.set(o.instanceMatrix.array.subarray(i * 16, i * 16 + 16)); places[o.name].push(round([m4[12] + E.DX, -(m4[14] + E.DZ), m4[13], Math.atan2(-m4[2], m4[0]), Math.hypot(m4[0], m4[1], m4[2])])); }
  });
  const digits = window.__LODI.SETS.filter((S) => S.o.name === 'house_digit').map((S) => { const l = []; for (let i = 0; i < S.n; i++) { const m = S.M.subarray(i * 16, i * 16 + 16); l.push(round([m[12] + E.DX, -(m[14] + E.DZ), m[13], Math.atan2(-m[2], m[0])])); } return l; });
  const houses = {};
  for (const b of window.__EYC.BL) if (b) houses[b.i] = round([b.cx, b.cz, b.base, b.top]);
  for (const g of Object.values(had)) g.land = Array.from({ length: g.p.length / 3 }, (_, i) => round(window.__EYMY(g.p[i * 3], g.p[i * 3 + 2])));
  // height of White City's ground under every piece, so that it can stand on ours
  const land = (x, z) => round(window.__EYMY(x, z));
  const under = { box: R.box.map((b) => land(b[2], b[4])), tri: R.tri.map((t) => land(t[2][0], t[2][2])), face: R.face.map((t) => land(t[2][0], t[2][2])), other: R.other.map((b) => land(b[2], b[4])), flag: R.flag.map((f) => land(f[0], f[2])), board: R.board.map((f) => land(f[3], f[5])) };
  // the walls against traffic noise: x, height, z of both ends of every piece and how tall it is
  const noise = [];
  window.__wc.scene.traverse((o) => { if (o.name === 'ey_noisewall') { const p = o.geometry.attributes.position.array; for (let k = 0; k < p.length; k += 12) noise.push([...p.slice(k, k + 6), p[k + 7] - p[k + 4]]); } });
  return JSON.stringify({ noise: round(noise), letters: round(window.__SOLP), irus: round({ beds: window.__IRUS.BED, cycles: window.__IRUS.BK, site: window.__IRSITE }), under, other: round(R.other), board: round(R.board), flag: round(R.flag), box: round(R.box), face: round(R.face), tri: round(R.tri), floor: round(R.floor), push: round(R.push), sign: round(R.sign), had, models, at, places, digits, numbers: window.__EYBIZ.H, streets: window.__EYBIZ.NS, swings: round(window.__EYPK.SW.map((q) => [q.x + E.DX, -(q.z + E.DZ), q.y, q.h, q.b ? 1 : 0])), houses });
})();
