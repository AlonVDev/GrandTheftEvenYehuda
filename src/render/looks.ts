// The pictures of floors, cloth, wood and what hangs on walls inside houses, drawn in code: nothing is downloaded for them. One layer each, in the order of LOOKS.
import * as THREE from 'three';
import { LOOKS } from '../world/home/paint.ts';
import { numbers } from './drawn.ts';

type Draw = (c: CanvasRenderingContext2D, w: number, r: () => number) => void;
const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;
const speck = (c: CanvasRenderingContext2D, w: number, r: () => number, n: number, a: number, size = 1.5) => { for (let i = 0; i < n; i++) { c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(40,30,20,${a * r()})`; c.fillRect(r() * w, r() * w, size * (0.5 + r()), size * (0.5 + r())); } };
const base = (c: CanvasRenderingContext2D, w: number, v: number) => { c.fillStyle = grey(v); c.fillRect(0, 0, w, w); };
const grain = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, n: number) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let i = 0; i < n; i++) { const a = x + r() * w, d = (r() - 0.5) * 8; c.strokeStyle = r() > 0.4 ? `rgba(60,35,15,${0.05 + r() * 0.16})` : `rgba(255,240,215,${0.05 + r() * 0.12})`; c.lineWidth = 0.6 + r() * 1.6; c.beginPath(); c.moveTo(a, y); c.bezierCurveTo(a + d, y + h * 0.33, a - d, y + h * 0.66, a + d * 0.3, y + h); c.stroke(); } c.restore(); };

const DRAW: Record<(typeof LOOKS)[number], Draw> = {
  plain: (c, w, r) => { base(c, w, 231); speck(c, w, r, 900, 0.03, 2); },
  plaster: (c, w, r) => { base(c, w, 231); speck(c, w, r, 9000, 0.035); for (let i = 0; i < 40; i++) { const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.2); g.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,.02)' : 'rgba(90,80,70,.012)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(r() * w, r() * w); c.fillStyle = g; c.fillRect(-w, -w, w * 2, w * 2); c.restore(); } },
  tiles: (c, w, r) => { const s = w / 2; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { c.save(); c.beginPath(); c.rect(i * s, j * s, s, s); c.clip(); c.fillStyle = grey(224 + r() * 14); c.fillRect(i * s, j * s, s, s); for (let k = 0; k < 5; k++) { c.strokeStyle = `rgba(120,105,85,${0.03 + r() * 0.06})`; c.lineWidth = 1 + r() * 4; let x = i * s + r() * s, y = j * s; c.beginPath(); c.moveTo(x, y); while (y < (j + 1) * s) { x += (r() - 0.5) * 40; y += 14 + r() * 20; c.lineTo(x, y); } c.stroke(); } c.restore(); } speck(c, w, r, 5000, 0.05); c.strokeStyle = 'rgba(120,110,98,.8)'; c.lineWidth = w / 220; for (const a of [0, s, w]) { c.beginPath(); c.moveTo(a, 0); c.lineTo(a, w); c.moveTo(0, a); c.lineTo(w, a); c.stroke(); } },
  planks: (c, w, r) => { const n = 8, b = w / n; for (let i = 0; i < n; i++) for (const [y, h] of [[0, 0.5 + (i * 0.37) % 0.4], [0.5 + (i * 0.37) % 0.4, 1]]) { c.fillStyle = grey(200 + r() * 48); c.fillRect(i * b, y * w, b, (h - y) * w); grain(c, i * b, y * w, b, (h - y) * w, r, 26); c.strokeStyle = 'rgba(30,18,8,.55)'; c.lineWidth = 1.2; c.strokeRect(i * b, y * w, b, (h - y) * w); } },
  wood: (c, w, r) => { base(c, w, 226); grain(c, 0, 0, w, w, r, 260); },
  cloth: (c, w, r) => { base(c, w, 218); const n = 32, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = (i + j) % 2; c.fillStyle = v ? `rgba(255,255,255,${0.12 + r() * 0.16})` : `rgba(20,16,12,${0.08 + r() * 0.13})`; c.fillRect(i * s + (v ? 0 : s * 0.15), j * s + (v ? s * 0.15 : 0), s * 0.85, s * 0.85); } },
  small: (c, w, r) => { const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = grey(226 + r() * 16); c.fillRect(i * s, j * s, s, s); } speck(c, w, r, 1500, 0.04); c.strokeStyle = 'rgba(150,146,138,.85)'; c.lineWidth = w / 130; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, w); c.moveTo(0, i * s); c.lineTo(w, i * s); c.stroke(); } },
  marble: (c, w, r) => { base(c, w, 234); for (let k = 0; k < 26; k++) { c.strokeStyle = `rgba(110,104,98,${0.04 + r() * 0.13})`; c.lineWidth = 0.7 + r() * 3; let x = r() * w, y = r() * w; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 9; i++) { x += (r() - 0.3) * 60; y += (r() - 0.4) * 50; c.lineTo(x, y); } c.stroke(); } speck(c, w, r, 4000, 0.05); },
  rug: (c, w, r) => { base(c, w, 214); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = w / 4; c.save(); c.translate((i + 0.5) * s, (j + 0.5) * s); c.rotate(Math.PI / 4); for (const [k, v] of [[0.62, 'rgba(70,50,40,.35)'], [0.46, 'rgba(255,250,240,.5)'], [0.24, 'rgba(90,60,45,.4)']] as const) { c.fillStyle = v; c.fillRect((-s * k) / 2, (-s * k) / 2, s * k, s * k); } c.restore(); } speck(c, w, r, 16000, 0.2, 2); },
  print: (c, w, r) => {
    const s = w / 4, at = (i: number, f: () => void) => { c.save(); c.translate((i % 4) * s, Math.floor(i / 4) * s); c.beginPath(); c.rect(0, 0, s, s); c.clip(); f(); c.restore(); };
    const sky = [['#e9c9a0', '#c9745a', '#6b4a52'], ['#cfe0e8', '#7fa3b5', '#3f5f6d'], ['#f0e6d2', '#d9b26a', '#7a6a3c'], ['#e4dcd2', '#a9b59a', '#55684f']];
    // Hills in layers, then shapes of colour, as in many living rooms.
    for (let i = 0; i < 4; i++) at(i, () => { c.fillStyle = sky[i][0]; c.fillRect(0, 0, s, s); c.fillStyle = i % 2 ? '#f6efe0' : '#f7e3b8'; c.beginPath(); c.arc(s * (0.3 + 0.12 * i), s * 0.3, s * 0.09, 0, 7); c.fill(); for (let k = 1; k < 3; k++) { c.fillStyle = sky[i][k]; c.beginPath(); c.moveTo(0, s); for (let x = 0; x <= s; x += s / 12) c.lineTo(x, s * (0.38 + k * 0.17) + Math.sin(x * 0.05 + k * 2 + i) * s * 0.07); c.lineTo(s, s); c.fill(); } });
    for (let i = 4; i < 8; i++) at(i, () => { c.fillStyle = '#efe9dd'; c.fillRect(0, 0, s, s); for (let k = 0; k < 4; k++) { c.fillStyle = ['#c66b4a', '#3f5866', '#d7a94f', '#8d9b80', '#2f3335'][Math.floor(r() * 5)]; c.globalAlpha = 0.85; c.beginPath(); if (r() > 0.5) c.arc(r() * s, r() * s, s * (0.1 + r() * 0.2), 0, 7); else c.ellipse(r() * s, r() * s, s * 0.08, s * (0.2 + r() * 0.2), r() * 3, 0, 7); c.fill(); } c.globalAlpha = 1; });
    for (let i = 8; i < 11; i++) at(i, () => { c.fillStyle = '#2a211a'; c.fillRect(0, 0, s, s); for (let x = 2; x < s - 4; ) { const b = 6 + r() * 9, h = s * (0.68 + r() * 0.28); c.fillStyle = ['#8c3f34', '#2f4a5c', '#d8cbb0', '#5d6b4a', '#b98a45', '#3a3a3f', '#a7a39a', '#6d4a63'][Math.floor(r() * 8)]; c.fillRect(x, s - h, b, h); c.fillStyle = 'rgba(255,240,210,.55)'; c.fillRect(x + b * 0.25, s - h * 0.85, b * 0.5, 3); c.fillRect(x + b * 0.25, s - h * 0.3, b * 0.5, 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + b - 1, s - h, 1, h); x += b + 0.6; } });
    at(11, () => { c.fillStyle = '#1e2a38'; c.fillRect(0, 0, s, s); for (let y = 0; y < 14; y++) { c.fillStyle = ['#7fb7d8', '#d8a36b', '#9ac28a', '#8d97a5'][Math.floor(r() * 4)]; c.fillRect(8 + (y % 4) * 6, 10 + y * 8, 20 + r() * 60, 3); } });
  },
};

export function looks(phone: boolean): THREE.DataArrayTexture {
  const w = phone ? 256 : 512, data = new Uint8Array(w * w * 4 * LOOKS.length), canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const small = document.createElement('canvas'); small.width = small.height = w; const c = canvas.getContext('2d')!, out = small.getContext('2d', { willReadFrequently: true })!;
  LOOKS.forEach((k, i) => { DRAW[k](c, 512, numbers(31 + i * 7)); out.drawImage(canvas, 0, 0, w, w); const p = out.getImageData(0, 0, w, w).data; for (let y = 0; y < w; y++) data.set(p.subarray(y * w * 4, (y + 1) * w * 4), (i * w + w - 1 - y) * w * 4); });
  const t = new THREE.DataArrayTexture(data, w, w, LOOKS.length);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = phone ? 2 : 8; t.needsUpdate = true;
  return t;
}
