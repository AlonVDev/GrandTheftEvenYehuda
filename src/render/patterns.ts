// Pictures with a pattern of their own, for houses whose rooms are known: big cement tiles, corduroy, rugs, mosaic and framed prints. All drawn here, after what a video shows; none is a copy of it.
type C = CanvasRenderingContext2D;
type Rnd = () => number;
const fill = (c: C, color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
const poly = (c: C, color: string, pts: readonly (readonly [number, number])[]) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
/** One of four pictures on a sheet: columns and rows of half its width. */
const part = (c: C, w: number, i: number, draw: (s: number) => void) => { const s = w / 2; c.save(); c.translate((i % 2) * s, Math.floor(i / 2) * s); c.beginPath(); c.rect(0, 0, s, s); c.clip(); draw(s); c.restore(); };
const pile = (c: C, s: number, r: Rnd, n: number, a = 0.2) => { for (let i = 0; i < n; i++) fill(c, r() > 0.5 ? `rgba(255,248,235,${a * r()})` : `rgba(28,18,12,${a * r()})`, r() * s, r() * s, 1.3, 2.6); };

/** Two by two tiles of a metre, clouded like poured cement, with thin joints. */
export function cement(c: C, w: number, r: Rnd) {
  const s = w / 2;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    c.save(); c.beginPath(); c.rect(i * s, j * s, s, s); c.clip(); const v = 212 + r() * 12; fill(c, `rgb(${v},${v},${v})`, i * s, j * s, s, s);
    for (let k = 0; k < 90; k++) { const x = (i + r()) * s, y = (j + r()) * s, q = 14 + r() * 70, g = c.createRadialGradient(x, y, 0, x, y, q), up = r() > 0.5; g.addColorStop(0, up ? `rgba(255,255,255,${0.03 + r() * 0.06})` : `rgba(96,88,78,${0.03 + r() * 0.06})`); g.addColorStop(1, up ? 'rgba(255,255,255,0)' : 'rgba(96,88,78,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
    c.restore();
  }
  for (let i = 0; i < 2600; i++) fill(c, r() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(70,62,54,.06)', r() * w, r() * w, 1.4, 1.4);
  for (const t of [0, s]) { fill(c, 'rgba(120,112,102,.75)', t, 0, 2, w); fill(c, 'rgba(120,112,102,.75)', 0, t, w, 2); }
}
/** Wide cords, each round, with the nap between them in shadow. */
export function corduroy(c: C, w: number, r: Rnd) {
  const n = 16, s = w / n;
  for (let i = 0; i < n; i++) { const g = c.createLinearGradient(i * s, 0, (i + 1) * s, 0); g.addColorStop(0, '#8c8c8c'); g.addColorStop(0.22, '#c6c6c6'); g.addColorStop(0.5, '#e6e6e6'); g.addColorStop(0.78, '#c6c6c6'); g.addColorStop(1, '#8c8c8c'); c.fillStyle = g; c.fillRect(i * s, 0, s + 1, w); }
  for (let i = 0; i < 9000; i++) fill(c, r() > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)', r() * w, r() * w, 1.2, 2 + r() * 7);
}

/** The colours of the Persian rug: madder, dark blue, sand, moss. */
const FLOWERS = ['#6b3b34', '#33323c', '#a08c70', '#5a5640', '#7d5243', '#b5a284', '#5a3430'];
function persian(c: C, s: number, r: Rnd) {
  // A quarter; its corner at the lower right is the middle of the rug.
  fill(c, '#85705a', 0, 0, s, s);
  for (let i = 0; i < 950; i++) { const x = r() * s, y = r() * s, q = 1.2 + r() * 4.2; c.fillStyle = FLOWERS[Math.floor(r() * 7)]; c.globalAlpha = 0.62; c.beginPath(); for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + i; c.ellipse(x + Math.cos(a) * q * 0.7, y + Math.sin(a) * q * 0.7, q * 0.6, q * 0.34, a, 0, 7); } c.fill(); }
  c.globalAlpha = 0.5; c.strokeStyle = '#4b3a30'; c.lineWidth = 1; for (let i = 0; i < 90; i++) { const x = r() * s, y = r() * s; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 14, y - 12, x + 22, y + 14, x + 34 * r(), y + 20 * r()); c.stroke(); } c.globalAlpha = 1;
  const rim = (at: number, wide: number, color: string) => { fill(c, color, at, at, s, wide); fill(c, color, at, at, wide, s); };
  rim(0, 5, '#3b2b2a'); rim(5, 9, '#80594a'); rim(14, 3, '#b8a789'); rim(17, 30, '#553537'); rim(47, 3, '#b8a789'); rim(50, 9, '#35343f'); rim(59, 3, '#a8957a');
  for (let k = 0; k < 9; k++) for (const turn of [false, true]) { const a = 32 + k * 27, [x, y] = turn ? [32, a] : [a, 32]; c.fillStyle = ['#a58d70', '#42465a', '#865f50'][k % 3]; c.beginPath(); for (let j = 0; j < 8; j++) { const g = (j / 8) * 6.283; c.ellipse(x + Math.cos(g) * 6, y + Math.sin(g) * 6, 4.4, 2.6, g, 0, 7); } c.fill(); c.fillStyle = '#c2b294'; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
  for (let k = 0; k < 26; k++) { const a = 9.5 + k * 10; fill(c, '#b9a888', a, 8, 4, 3); fill(c, '#b9a888', 8, a, 3, 4); fill(c, '#957b63', a, 53, 4, 3); fill(c, '#957b63', 53, a, 3, 4); }
  pile(c, s, r, 5200, 0.22);
}
/** A flat weave in greys: stepped lozenges with mustard and brown in them, white teeth round them. */
function kilim(c: C, s: number, r: Rnd) {
  fill(c, '#8b8d8f', 0, 0, s, s); const n = 64, p = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u = i % 32, v = j % 32, d = Math.abs(u - 15.5) + Math.abs(v - 15.5), k = Math.floor((i / 32) + 2 * Math.floor(j / 32)) % 4, ring = Math.floor(d / 2), odd = (i + j) % 4 < 2;
    let color = ring < 2 ? '#765c4c' : ring < 4 ? ['#b3935a', '#cfcbc2', '#b3935a', '#7f6350'][k] : ring < 5 ? '#767c81' : ring === 6 && odd ? '#e6e1d3' : ring === 7 ? '#e6e1d3' : ring < 9 ? '#7b8084' : ring === 10 && odd ? '#e2dccd' : ring < 13 ? '#96989a' : ring < 15 ? (k % 2 ? '#b39a66' : '#a9abab') : '#6f7274';
    if (i < 3 || j < 3) color = (i + j) % 4 < 2 ? '#6c7a84' : '#d9d3c4'; fill(c, color, i * p, j * p, p + 0.5, p + 0.5);
  }
  for (let j = 0; j < n * 2; j++) fill(c, 'rgba(30,26,22,.12)', 0, (j * p) / 2, s, 0.8); pile(c, s, r, 2400, 0.14);
}
/** One repeat of lozenges in two browns, as on old cement tiles. */
function lozenges(c: C, s: number, r: Rnd) {
  fill(c, '#c4bdb2', 0, 0, s, s); const h = s / 2;
  for (const [x, y, t] of [[0, 0, '#93867b'], [s, 0, '#897c71'], [0, s, '#897c71'], [s, s, '#93867b']] as const) poly(c, t, [[x - h, y], [x, y - h], [x + h, y], [x, y + h]]);
  for (let i = 0; i < 500; i++) fill(c, r() > 0.5 ? 'rgba(255,246,228,.14)' : 'rgba(60,42,30,.12)', r() * s, r() * s, 1 + r() * 4, 1 + r() * 2); pile(c, s, r, 1600, 0.12);
}
/** One repeat of six-pointed stars, white on black. */
function stars(c: C, s: number, r: Rnd) {
  fill(c, '#26231f', 0, 0, s, s); const q = s / 2;
  for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s], [q, q]] as const) for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + 0.26, l = q * 0.66, e = 0.5; poly(c, '#e4dccb', [[x, y], [x + Math.cos(a - e) * l * 0.56, y + Math.sin(a - e) * l * 0.56], [x + Math.cos(a) * l, y + Math.sin(a) * l], [x + Math.cos(a + e) * l * 0.56, y + Math.sin(a + e) * l * 0.56]]); c.strokeStyle = '#26231f'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a - e) * l * 0.56, y + Math.sin(a - e) * l * 0.56); c.stroke(); }
  pile(c, s, r, 1800, 0.14);
}
/** Four rugs: a quarter of the Persian one, a quarter of the flat weave, a repeat of lozenges, a repeat of stars. */
export function rugs(c: C, w: number, r: Rnd) { [persian, kilim, lozenges, stars].forEach((draw, i) => part(c, w, i, (s) => draw(c, s, r))); }

/** Broken chips of glass and glaze, blue, green, sand and gold, in grey grout. */
export function mosaic(c: C, w: number, r: Rnd) {
  fill(c, '#7d858c', 0, 0, w, w); const tone = ['#3f5f86', '#6f9bb0', '#4f7d84', '#c9b27a', '#dfe5e4', '#37506e', '#8fb3a6', '#a8b9c4', '#d9a94e', '#5b7697'], n = 26, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + 0.5) * s, y = (j + 0.5) * s, k = 3 + Math.floor(r() * 3), from = r() * 6; poly(c, tone[Math.floor(r() * 10)], Array.from({ length: k }, (_, q): [number, number] => { const a = from + (q / k) * 6.283, l = s * (0.42 + r() * 0.2); return [x + Math.cos(a) * l, y + Math.sin(a) * l]; })); }
}

/** Four prints in frames: stripes of a zebra, wading birds under trees, waves in pink, a meadow. */
export function art(c: C, w: number, r: Rnd) {
  part(c, w, 0, (s) => { fill(c, '#ece7dc', 0, 0, s, s); c.strokeStyle = '#1f1d1b'; c.lineCap = 'round'; for (const m of [-1, 1]) for (let i = -3; i < 17; i++) { const y = i * 19, x = s / 2; for (let k = 0; k < 14; k++) { const t = k / 13, o = t * s * 0.52, q = (1 - Math.abs(t - 0.45) * 1.25) * 9.5 + 1; c.lineWidth = Math.max(1, q + Math.sin(i * 2.1 + k) * 1.1); c.beginPath(); c.moveTo(x + m * o, y + t * 58 + Math.sin(t * 7 + i) * 4); c.lineTo(x + m * (o + s * 0.045), y + (t + 0.08) * 58 + Math.sin(t * 7 + 0.5 + i) * 4); c.stroke(); } } });
  part(c, w, 1, (s) => {
    fill(c, '#e9e4d8', 0, 0, s, s);
    for (let i = 0; i < 2; i++) { const y = i * s * 0.5; c.fillStyle = '#8f8d86'; c.beginPath(); c.moveTo(0, y + 84); c.bezierCurveTo(s * 0.3, y + 42, s * 0.55, y + 118, s, y + 66); c.lineTo(s, y + 104); c.bezierCurveTo(s * 0.6, y + 134, s * 0.3, y + 82, 0, y + 116); c.fill();
      for (let k = 0; k < 3; k++) { const x = 34 + k * 92 + i * 30, h = y + 74; c.strokeStyle = '#45433f'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + 5, h - 26, x - 2, h - 48); c.stroke(); for (let a = 0; a < 9; a++) { const g = (a / 9) * 6.283; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 2, h - 48); c.quadraticCurveTo(x + Math.cos(g) * 12, h - 56 + Math.sin(g) * 8, x + Math.cos(g) * 20, h - 46 + Math.sin(g) * 13); c.stroke(); } }
      for (let k = 0; k < 2; k++) { const x = 84 + k * 104 - i * 36, h = y + 96; c.fillStyle = '#35332f'; c.beginPath(); c.ellipse(x, h, 17, 7, -0.25, 0, 7); c.fill(); c.strokeStyle = '#35332f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 14, h - 4); c.quadraticCurveTo(x + 30, h - 13, x + 24, h - 27); c.lineTo(x + 34, h - 25); c.moveTo(x - 2, h + 6); c.lineTo(x - 4, h + 24); c.moveTo(x + 4, h + 6); c.lineTo(x + 6, h + 24); c.stroke(); } }
    for (let i = 0; i < 260; i++) { c.strokeStyle = 'rgba(60,58,54,.45)'; c.lineWidth = 0.9; const x = r() * s, y = r() * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7 * (r() - 0.5), y - 7); c.stroke(); }
  });
  part(c, w, 2, (s) => { const g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#dba28d'); g.addColorStop(1, '#c98873'); c.fillStyle = g; c.fillRect(0, 0, s, s); for (let i = 0; i < 15; i++) { c.strokeStyle = `rgba(246,214,198,${0.18 + 0.3 * r()})`; c.lineWidth = 2 + r() * 7; const y = i * 19 + r() * 8; c.beginPath(); c.moveTo(-5, y); c.bezierCurveTo(s * 0.3, y - 24 * r(), s * 0.6, y + 26 * r(), s + 5, y - 10 * r()); c.stroke(); } });
  part(c, w, 3, (s) => { fill(c, '#e5e3dc', 0, 0, s, s); for (let i = 0; i < 46; i++) { const x = r() * s, h = s * (0.18 + r() * 0.62), v = 20 + r() * 110; c.strokeStyle = c.fillStyle = `rgb(${v},${v},${v})`; c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(x, s); c.quadraticCurveTo(x + 10 * (r() - 0.5), s - h / 2, x + 18 * (r() - 0.5), s - h); c.stroke(); c.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283, q = 4 + r() * 5; c.ellipse(x + Math.cos(a) * q, s - h + Math.sin(a) * q, q * 0.6, q * 0.34, a, 0, 7); } c.fill(); } });
}
