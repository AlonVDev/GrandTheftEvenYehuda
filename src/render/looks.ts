// The pictures of floors, cloth, wood and what hangs on walls inside houses, drawn in code: nothing is downloaded for them. One layer each, in the order of LOOKS.
import * as THREE from 'three';
import { LOOKS } from '../world/home/paint.ts';
import { numbers } from './drawn.ts';
import { art, cement, corduroy, mosaic, rugs } from './patterns.ts';

type Draw = (c: CanvasRenderingContext2D, w: number, r: () => number) => void;
const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;
const speck = (c: CanvasRenderingContext2D, w: number, r: () => number, n: number, a: number, size = 1.5) => { for (let i = 0; i < n; i++) { c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(40,30,20,${a * r()})`; c.fillRect(r() * w, r() * w, size * (0.5 + r()), size * (0.5 + r())); } };
const base = (c: CanvasRenderingContext2D, w: number, v: number) => { c.fillStyle = grey(v); c.fillRect(0, 0, w, w); };
const grain = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, n: number) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let i = 0; i < n; i++) { const a = x + r() * w, d = (r() - 0.5) * 8; c.strokeStyle = r() > 0.4 ? `rgba(60,35,15,${0.05 + r() * 0.16})` : `rgba(255,240,215,${0.05 + r() * 0.12})`; c.lineWidth = 0.6 + r() * 1.6; c.beginPath(); c.moveTo(a, y); c.bezierCurveTo(a + d, y + h * 0.33, a - d, y + h * 0.66, a + d * 0.3, y + h); c.stroke(); } c.restore(); };

/** Threads over and under each other, n of them; every thread has its own thickness of colour. */
const weave = (c: CanvasRenderingContext2D, w: number, r: () => number, n: number, a: number) => { const s = w / n, warp = Array.from({ length: n }, () => r()), weft = Array.from({ length: n }, () => r()); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const up = (i + j) % 2 === 0, t = up ? warp[i] : weft[j]; c.fillStyle = `rgba(255,255,255,${a * (0.5 + t) * (up ? 1 : 0.45)})`; if (up) c.fillRect(i * s + s * 0.12, j * s, s * 0.76, s); else c.fillRect(i * s, j * s + s * 0.12, s, s * 0.76); c.fillStyle = `rgba(28,20,14,${a * (0.35 + r() * 0.5)})`; c.fillRect(i * s, j * s, s * 0.16, s); c.fillRect(i * s, j * s, s, s * 0.16); } };

const DRAW: Record<(typeof LOOKS)[number], Draw> = {
  plain: (c, w, r) => { base(c, w, 231); speck(c, w, r, 900, 0.03, 2); },
  plaster: (c, w, r) => { base(c, w, 231); for (let i = 0; i < 9000; i++) { c.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(120,112,100,.03)'; c.beginPath(); c.ellipse(r() * w, r() * w, 1.6 + r() * 2.6, 1.4 + r() * 1.8, r() * 3, 0, 7); c.fill(); } for (let i = 0; i < 40; i++) { const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.2); g.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,.02)' : 'rgba(90,80,70,.012)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(r() * w, r() * w); c.fillStyle = g; c.fillRect(-w, -w, w * 2, w * 2); c.restore(); } },
  tiles: (c, w, r) => { const s = w / 2; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { c.save(); c.beginPath(); c.rect(i * s, j * s, s, s); c.clip(); c.fillStyle = grey(224 + r() * 14); c.fillRect(i * s, j * s, s, s); for (let k = 0; k < 5; k++) { c.strokeStyle = `rgba(120,105,85,${0.03 + r() * 0.06})`; c.lineWidth = 1 + r() * 4; let x = i * s + r() * s, y = j * s; c.beginPath(); c.moveTo(x, y); while (y < (j + 1) * s) { x += (r() - 0.5) * 40; y += 14 + r() * 20; c.lineTo(x, y); } c.stroke(); } c.restore(); } speck(c, w, r, 5000, 0.05); c.strokeStyle = 'rgba(120,110,98,.8)'; c.lineWidth = w / 220; for (const a of [0, s, w]) { c.beginPath(); c.moveTo(a, 0); c.lineTo(a, w); c.moveTo(0, a); c.lineTo(w, a); c.stroke(); } },
  planks: (c, w, r) => { const n = 8, b = w / n; for (let i = 0; i < n; i++) for (const [y, h] of [[0, 0.5 + (i * 0.37) % 0.4], [0.5 + (i * 0.37) % 0.4, 1]]) { c.fillStyle = grey(200 + r() * 48); c.fillRect(i * b, y * w, b, (h - y) * w); grain(c, i * b, y * w, b, (h - y) * w, r, 26); c.strokeStyle = 'rgba(30,18,8,.55)'; c.lineWidth = 1.2; c.strokeRect(i * b, y * w, b, (h - y) * w); } },
  // Long grain with the pointed arches of a sawn trunk, pores, and here and there a knot.
  wood: (c, w, r) => {
    base(c, w, 224); for (let k = 0; k < 3; k++) { const x = w * (0.18 + k * 0.33 + (r() - 0.5) * 0.08), y = r() * w; for (let i = 1; i < 13; i++) for (const o of [-w, 0, w]) { c.strokeStyle = `rgba(58,34,16,${0.03 + r() * 0.08})`; c.lineWidth = 0.8 + r() * 1.8; c.beginPath(); c.ellipse(x, y + o, i * w * 0.0125, i * w * 0.075, 0, 0, 7); c.stroke(); } }
    grain(c, 0, 0, w, w, r, 190); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(45,26,12,${0.05 + r() * 0.11})`; c.fillRect(r() * w, r() * w, 1, 4 + r() * 14); }
  },
  cloth: (c, w, r) => { base(c, w, 206); weave(c, w, r, 64, 0.2); },
  small: (c, w, r) => { const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = grey(226 + r() * 16); c.fillRect(i * s, j * s, s, s); } speck(c, w, r, 1500, 0.04); c.strokeStyle = 'rgba(150,146,138,.85)'; c.lineWidth = w / 130; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, w); c.moveTo(0, i * s); c.lineTo(w, i * s); c.stroke(); } },
  marble: (c, w, r) => { base(c, w, 234); for (let k = 0; k < 26; k++) { c.strokeStyle = `rgba(110,104,98,${0.04 + r() * 0.13})`; c.lineWidth = 0.7 + r() * 3; let x = r() * w, y = r() * w; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 9; i++) { x += (r() - 0.3) * 60; y += (r() - 0.4) * 50; c.lineTo(x, y); } c.stroke(); } speck(c, w, r, 4000, 0.05); },
  // A border of lozenges and a pile that shows in the light.
  rug: (c, w, r) => {
    base(c, w, 208); const s = w / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.save(); c.translate((i + 0.5) * s, (j + 0.5) * s); c.rotate(Math.PI / 4); for (const [k, v] of [[0.64, 'rgba(70,45,38,.38)'], [0.52, 'rgba(255,248,232,.42)'], [0.4, 'rgba(80,52,44,.4)'], [0.2, 'rgba(255,244,222,.5)']] as const) { c.fillStyle = v; c.fillRect((-s * k) / 2, (-s * k) / 2, s * k, s * k); } c.restore(); c.fillStyle = 'rgba(80,52,44,.35)'; for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) c.fillRect(i * s + a - 7, j * s + b - 7, 14, 14); }
    for (let i = 0; i < 26000; i++) { const x = r() * w, y = r() * w; c.fillStyle = r() > 0.5 ? `rgba(255,250,240,${0.1 + r() * 0.2})` : `rgba(30,18,12,${0.1 + r() * 0.22})`; c.fillRect(x, y, 1.6, 3.4); }
  },
  linen: (c, w, r) => { base(c, w, 212); weave(c, w, r, 84, 0.13); for (let i = 0; i < 260; i++) { const a = r() > 0.5, x = r() * w, y = r() * w, l = 20 + r() * 90; c.fillStyle = r() > 0.4 ? `rgba(255,253,246,${0.1 + r() * 0.2})` : `rgba(60,46,32,${0.06 + r() * 0.12})`; c.fillRect(x, y, a ? l : 1.5, a ? 1.5 : l); } },
  // Rows of stitches, each a small V.
  knit: (c, w, r) => { base(c, w, 150); const n = 16, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const k of [-1, 1]) { const v = 205 + r() * 40; c.save(); c.translate((i + 0.5 + k * 0.24) * s, (j + 0.5) * s); c.rotate(k * 0.42); const g = c.createLinearGradient(-s * 0.2, 0, s * 0.2, 0); g.addColorStop(0, grey(v * 0.72)); g.addColorStop(0.5, grey(v)); g.addColorStop(1, grey(v * 0.72)); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, s * 0.2, s * 0.56, 0, 0, 7); c.fill(); c.restore(); } },
  // Leather: small cells between creases.
  leather: (c, w, r) => { base(c, w, 222); for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * w, a = 3 + r() * 5; c.strokeStyle = `rgba(40,24,14,${0.1 + r() * 0.2})`; c.lineWidth = 0.9; c.beginPath(); c.ellipse(x, y, a, a * (0.6 + r() * 0.4), r() * 3, r() * 6, r() * 6 + 2); c.stroke(); } for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(30,18,10,${0.05 + r() * 0.1})`; c.lineWidth = 1 + r() * 2; let x = r() * w, y = r() * w; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 40; c.lineTo(x, y); } c.stroke(); } speck(c, w, r, 4000, 0.06); },
  wicker: (c, w, r) => { base(c, w, 84); const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const over = (i + j) % 2 === 0, v = 196 + r() * 52, g = over ? c.createLinearGradient(0, j * s, 0, (j + 1) * s) : c.createLinearGradient(i * s, 0, (i + 1) * s, 0); g.addColorStop(0.04, grey(v * 0.5)); g.addColorStop(0.5, grey(v)); g.addColorStop(0.96, grey(v * 0.5)); c.fillStyle = g; if (over) c.fillRect(i * s - 3, j * s + s * 0.08, s + 6, s * 0.84); else c.fillRect(i * s + s * 0.08, j * s - 3, s * 0.84, s + 6); } speck(c, w, r, 5000, 0.12); },
  // Steel, brushed along its length.
  metal: (c, w, r) => { base(c, w, 226); for (let i = 0; i < 2600; i++) { c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.04})` : `rgba(40,44,50,${0.01 + r() * 0.03})`; c.fillRect(r() * w, r() * w * 1.4 - w * 0.4, 1, 120 + r() * 400); } },
  // Bed linen: soft folds that run into each other, over a fine weave.
  bedding: (c, w, r) => { base(c, w, 226); c.lineCap = 'round'; for (let i = 0; i < 34; i++) { const x = r() * w, y = r() * w, a = r() * 7, l = w * (0.12 + r() * 0.3), b = (r() - 0.5) * 90, up = r() > 0.45; for (let k = 6; k > 0; k--) for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) { c.strokeStyle = up ? 'rgba(255,255,255,.055)' : 'rgba(84,78,74,.035)'; c.lineWidth = k * 7; c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + oy + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke(); } } speck(c, w, r, 5000, 0.03); },
  // Narrow split stones in rows, each as far out of the wall as it is bright.
  cladding: (c, w, r) => {
    base(c, w, 58); const n = 14, s = w / n;
    for (let j = 0; j < n; j++) { let x = -r() * 60; const first = x; while (x < w + first - 1) { const left = w + first - x, d = 46 + r() * 120, l = left - d < 40 ? left : d, v = 150 + r() * 80; for (const o of [0, w]) { c.fillStyle = `rgb(${v | 0},${(v * 0.985) | 0},${(v * 0.95) | 0})`; c.fillRect(x + o + 1.5, j * s + 1.5, l - 3, s - 3); }
      for (let i = 0; i < l * 1.6; i++) { const a = x + 2 + r() * (l - 8), y = j * s + 2 + r() * (s - 6), k = r() > 0.5; for (const o of [0, w]) { c.fillStyle = k ? `rgba(255,252,244,${0.04 + r() * 0.13})` : `rgba(70,60,48,${0.04 + r() * 0.13})`; c.fillRect(a + o, y, 3 + r() * 5, 1.5 + r() * 2.5); } } x += l; } }
  },
  // Upright battens with a dark gap between them.
  slats: (c, w, r) => { base(c, w, 34); const n = 16, s = w / n; for (let i = 0; i < n; i++) { const v = 205 + r() * 36; c.fillStyle = grey(v); c.fillRect(i * s + s * 0.16, 0, s * 0.68, w); grain(c, i * s + s * 0.16, 0, s * 0.68, w, r, 9); } },
  print: (c, w, r) => {
    const s = w / 4, at = (i: number, f: () => void) => { c.save(); c.translate((i % 4) * s, Math.floor(i / 4) * s); c.beginPath(); c.rect(0, 0, s, s); c.clip(); f(); c.restore(); };
    const sky = [['#e9c9a0', '#c9745a', '#6b4a52'], ['#cfe0e8', '#7fa3b5', '#3f5f6d'], ['#f0e6d2', '#d9b26a', '#7a6a3c'], ['#e4dcd2', '#a9b59a', '#55684f']];
    // Hills in layers, then shapes of colour, as in many living rooms.
    for (let i = 0; i < 4; i++) at(i, () => { c.fillStyle = sky[i][0]; c.fillRect(0, 0, s, s); c.fillStyle = i % 2 ? '#f6efe0' : '#f7e3b8'; c.beginPath(); c.arc(s * (0.3 + 0.12 * i), s * 0.3, s * 0.09, 0, 7); c.fill(); for (let k = 1; k < 3; k++) { c.fillStyle = sky[i][k]; c.beginPath(); c.moveTo(0, s); for (let x = 0; x <= s; x += s / 12) c.lineTo(x, s * (0.38 + k * 0.17) + Math.sin(x * 0.05 + k * 2 + i) * s * 0.07); c.lineTo(s, s); c.fill(); } });
    for (let i = 4; i < 8; i++) at(i, () => { c.fillStyle = '#efe9dd'; c.fillRect(0, 0, s, s); for (let k = 0; k < 4; k++) { c.fillStyle = ['#c66b4a', '#3f5866', '#d7a94f', '#8d9b80', '#2f3335'][Math.floor(r() * 5)]; c.globalAlpha = 0.85; c.beginPath(); if (r() > 0.5) c.arc(r() * s, r() * s, s * (0.1 + r() * 0.2), 0, 7); else c.ellipse(r() * s, r() * s, s * 0.08, s * (0.2 + r() * 0.2), r() * 3, 0, 7); c.fill(); } c.globalAlpha = 1; });
    for (let i = 8; i < 11; i++) at(i, () => { c.fillStyle = '#2a211a'; c.fillRect(0, 0, s, s); for (let x = 2; x < s - 4; ) { const b = 6 + r() * 9, h = s * (0.68 + r() * 0.28); c.fillStyle = ['#8c3f34', '#2f4a5c', '#d8cbb0', '#5d6b4a', '#b98a45', '#3a3a3f', '#a7a39a', '#6d4a63'][Math.floor(r() * 8)]; c.fillRect(x, s - h, b, h); c.fillStyle = 'rgba(255,240,210,.55)'; c.fillRect(x + b * 0.25, s - h * 0.85, b * 0.5, 3); c.fillRect(x + b * 0.25, s - h * 0.3, b * 0.5, 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + b - 1, s - h, 1, h); x += b + 0.6; } });
    at(11, () => { c.fillStyle = '#1e2a38'; c.fillRect(0, 0, s, s); for (let y = 0; y < 14; y++) { c.fillStyle = ['#7fb7d8', '#d8a36b', '#9ac28a', '#8d97a5'][Math.floor(r() * 4)]; c.fillRect(8 + (y % 4) * 6, 10 + y * 8, 20 + r() * 60, 3); } });
  },
  cement, corduroy, rugs, mosaic, art,
};

export function looks(phone: boolean): THREE.DataArrayTexture {
  const w = phone ? 256 : 512, data = new Uint8Array(w * w * 4 * LOOKS.length), canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const small = document.createElement('canvas'); small.width = small.height = w; const c = canvas.getContext('2d')!, out = small.getContext('2d', { willReadFrequently: true })!;
  LOOKS.forEach((k, i) => { DRAW[k](c, 512, numbers(31 + i * 7)); out.drawImage(canvas, 0, 0, w, w); const p = out.getImageData(0, 0, w, w).data; for (let y = 0; y < w; y++) data.set(p.subarray(y * w * 4, (y + 1) * w * 4), (i * w + w - 1 - y) * w * 4); });
  // How deep a place lies is how dark it is: the fourth number, for the relief in rooms.ts.
  for (let i = 0; i < data.length; i += 4) data[i + 3] = data[i + 1];
  // The dents of a painted wall are too faint in its colour: here they take the whole range.
  const at = LOOKS.indexOf('plaster') * w * w * 4; for (let i = at; i < at + w * w * 4; i += 4) data[i + 3] = Math.min(255, Math.max(0, 128 + (data[i + 1] - 231) * 7));
  // What stands out of a wall is not lighter for it: the depth is kept, the colour evened out.
  for (const [k, low] of [['cladding', 150], ['slats', 90]] as const) { const from = LOOKS.indexOf(k) * w * w * 4; for (let i = from; i < from + w * w * 4; i++) if (i % 4 < 3) data[i] = low + (data[i] * (246 - low)) / 255; }
  const t = new THREE.DataArrayTexture(data, w, w, LOOKS.length);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = phone ? 2 : 8; t.needsUpdate = true;
  return t;
}
