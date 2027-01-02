// The signs of the mall, drawn in code into one picture. No real logo is copied: names are set in our own letters, the film is invented.
import type * as THREE from 'three';
import { SIGNS, type Sign } from '../world/mall/signs.ts';
import { picture } from './drawn.ts';
import { FONT } from '../ui/names.ts';

type G = CanvasRenderingContext2D;
/** Pixels to a metre for small signs; large pictures have fewer. */
const scale = (s: Sign) => (s.w > 3 ? 110 : s.h > 1.5 ? 130 : s.w < 0.5 ? 420 : 210);

/** One line as large as it fits. */
function write(g: G, text: string, x: number, y: number, w: number, h: number, color: string, weight = 700, font = FONT) { let size = h; g.font = `${weight} ${size}px ${font}`; const m = g.measureText(text).width; if (m > w) { size *= w / m; g.font = `${weight} ${size}px ${font}`; } g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); }
const lines = (g: G, x0: number, y0: number, w: number, n: number, gap: number, h: number, color: string) => { g.fillStyle = color; for (let i = 0; i < n; i++) { const e = w * (0.6 + 0.4 * Math.abs(Math.sin(i * 2.7))); g.fillRect(x0 + (w - e) / 2, y0 + i * gap, e, h); } };

/** Four block letters of our own: bars cut at a slant. */
function lift(g: G, w: number, h: number) {
  g.fillStyle = '#121315'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f1ec'; const H = h * 0.5, y = h * 0.27, s = H * 0.24, L = H * 0.78; let x = (w - (L * 3.5 + s * 3)) / 2; const bar = (a: number, b: number, c: number, d: number) => g.fillRect(x + a, y + b, c, d);
  bar(0, 0, s, H); bar(0, H - s, L * 0.9, s); x += L + s * 0.5; g.beginPath(); g.moveTo(x, y + H * 0.22); g.lineTo(x + s, y - H * 0.06); g.lineTo(x + s, y + H); g.lineTo(x, y + H); g.fill(); x += s * 1.9; bar(0, 0, s, H); bar(0, 0, L * 0.9, s); bar(0, H * 0.42, L * 0.7, s * 0.9); x += L + s * 0.5; bar(0, 0, L, s); bar((L - s) / 2, 0, s, H);
}
/** Two dancers from far away, no faces, over the keys of a piano. */
function film(g: G, w: number, h: number) {
  const sky = g.createLinearGradient(0, 0, w, 0); sky.addColorStop(0, '#3c4048'); sky.addColorStop(0.5, '#14161a'); sky.addColorStop(1, '#4a4e56'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#dfe2e8'; for (let i = 0; i < 26; i++) g.fillRect((i * w) / 26 + 1, h * (0.66 + 0.05 * Math.sin(i * 1.3)), w / 26 - 2, h); g.fillStyle = '#1b1d22'; for (let i = 0; i < 26; i++) if (i % 7 !== 2 && i % 7 !== 6) g.fillRect((i * w) / 26 + w / 40, h * 0.64, w / 48, h * 0.22);
  const glow = g.createRadialGradient(w * 0.5, h * 0.45, 4, w * 0.5, h * 0.45, h * 0.62); glow.addColorStop(0, 'rgba(235,238,246,.9)'); glow.addColorStop(1, 'rgba(235,238,246,0)'); g.fillStyle = glow; g.fillRect(0, 0, w, h);
  const body = (x: number, k: number, c: string, dress: boolean) => { g.fillStyle = c; g.beginPath(); g.arc(x, h * 0.25, h * 0.065, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - h * 0.03, h * 0.31); g.quadraticCurveTo(x - h * 0.12, h * 0.36, x - h * 0.09, h * 0.6); g.lineTo(x - h * (dress ? 0.26 : 0.1), h * 0.97); g.lineTo(x + h * (dress ? 0.3 : 0.1), h * 0.97); g.lineTo(x + h * 0.08, h * 0.6); g.quadraticCurveTo(x + h * 0.12, h * 0.36, x + h * 0.03, h * 0.31); g.fill(); g.lineWidth = h * 0.05; g.lineCap = 'round'; g.strokeStyle = c; g.beginPath(); g.moveTo(x + k * h * 0.07, h * 0.38); g.lineTo(x + k * h * 0.27, h * 0.27); g.lineTo(x + k * h * 0.36, h * 0.1); g.stroke(); };
  body(w * 0.47, -1, '#0d0e11', false); body(w * 0.54, 1, '#f1f2f6', true);
}
function wash(g: G, w: number, h: number) { const c = w / 2; g.fillStyle = '#d97b93'; g.beginPath(); g.arc(c, c, c * 0.98, 0, 7); g.fill(); g.fillStyle = '#9fcb93'; g.beginPath(); g.arc(c, c, c * 0.88, 0, 7); g.fill(); g.fillStyle = '#e58aa4'; for (let i = -2; i <= 2; i++) { g.save(); g.translate(c, h * 0.74); g.rotate(i * 0.42); g.beginPath(); g.ellipse(0, -c * 0.2, c * 0.12, c * 0.32, 0, 0, 7); g.fill(); g.restore(); } g.strokeStyle = '#f6f3ea'; g.lineWidth = w * 0.03; g.fillStyle = '#f6f3ea'; g.beginPath(); g.moveTo(w * 0.34, h * 0.28); g.lineTo(w * 0.45, h * 0.22); g.quadraticCurveTo(c, h * 0.28, w * 0.55, h * 0.22); g.lineTo(w * 0.66, h * 0.28); g.lineTo(w * 0.72, h * 0.37); g.lineTo(w * 0.63, h * 0.41); g.lineTo(w * 0.63, h * 0.56); g.lineTo(w * 0.37, h * 0.56); g.lineTo(w * 0.37, h * 0.41); g.lineTo(w * 0.28, h * 0.37); g.fill(); }

function draw(g: G, s: Sign, w: number, h: number) {
  const t = s.text ?? '', fill = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
  switch (s.art) {
    case 'lift': lift(g, w, h); break;
    case 'plain': write(g, t, w / 2, h * (s.small ? 0.36 : 0.52), w * 0.94, h * (s.small ? 0.58 : 0.72), '#2c3236'); if (s.small) write(g, s.small, w / 2, h * 0.82, w * 0.7, h * 0.27, '#6b7074', 400); break;
    case 'blue': fill('#24448f'); write(g, t, w / 2, h * 0.3, w * 0.88, h * 0.34, '#f4f5f8'); lines(g, w * 0.14, h * 0.58, w * 0.72, 3, h * 0.12, h * 0.05, 'rgba(244,245,248,.75)'); break;
    case 'pill': g.fillStyle = '#2f9a5f'; g.fillRect(w * 0.87, h * 0.12, h * 0.26, h * 0.76); g.fillRect(w * 0.87 - h * 0.25, h * 0.37, h * 0.76, h * 0.26); write(g, t, w * 0.42, h * 0.52, w * 0.74, h * 0.78, '#2f7f52'); break;
    case 'pole': fill('#16181a'); write(g, t, w * 0.5, h * 0.53, w * 0.72, h * 0.56, '#f0ead9', 600); for (const x of [w * 0.04, w * 0.92]) { g.save(); g.beginPath(); g.rect(x, h * 0.12, w * 0.04, h * 0.76); g.clip(); fill('#f3f1ea'); for (let i = -3; i < 9; i++) { g.fillStyle = i % 2 ? '#c03a34' : '#2e4f94'; g.beginPath(); g.moveTo(x, i * h * 0.18); g.lineTo(x + w * 0.04, i * h * 0.18 - h * 0.12); g.lineTo(x + w * 0.04, i * h * 0.18 - h * 0.04); g.lineTo(x, i * h * 0.18 + h * 0.08); g.fill(); } g.restore(); } break;
    case 'books': write(g, t, w * 0.46, h * 0.5, w * 0.72, h * 0.66, '#2f6a4c'); g.strokeStyle = '#7aa83e'; g.lineWidth = h * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.86, h * 0.72); g.quadraticCurveTo(w * 0.89, h * 0.2, w * 0.92, h * 0.6); g.quadraticCurveTo(w * 0.94, h * 0.9, w * 0.97, h * 0.34); g.stroke(); break;
    case 'photo': fill('#17181b'); write(g, t, w * 0.56, h * 0.52, w * 0.66, h * 0.62, '#f2f2f0'); g.strokeStyle = '#e2b23c'; g.lineWidth = h * 0.08; g.beginPath(); g.arc(w * 0.12, h * 0.5, h * 0.28, 0, 7); g.stroke(); break;
    case 'rules': fill(s.small ?? '#e39a4c'); g.strokeStyle = '#a84e2c'; g.lineWidth = 3; g.strokeRect(w * 0.06, h * 0.04, w * 0.88, h * 0.92); write(g, t, w / 2, h * 0.13, w * 0.6, h * 0.1, '#8a3a22'); lines(g, w * 0.16, h * 0.23, w * 0.68, 8, h * 0.058, h * 0.022, '#a8583a'); for (let i = 0; i < 3; i++) { const x = w * (0.26 + i * 0.24); g.lineWidth = w * 0.02; g.strokeStyle = '#b3402c'; g.beginPath(); g.arc(x, h * 0.83, w * 0.09, 0, 7); g.moveTo(x - w * 0.06, h * 0.83 - w * 0.06); g.lineTo(x + w * 0.06, h * 0.83 + w * 0.06); g.stroke(); } break;
    case 'dark': fill('#23283a'); write(g, t, w / 2, h * 0.16, w * 0.7, h * 0.14, '#f0eee6'); lines(g, w * 0.16, h * 0.32, w * 0.68, 9, h * 0.065, h * 0.02, '#aab2c8'); break;
    case 'film': film(g, w, h); break;
    case 'banner': { const a = t.startsWith('ה'); fill(a ? '#efe7e0' : '#2a2624'); write(g, t, w / 2, h * 0.16, w * 0.8, h * 0.08, a ? '#3a322e' : '#e8b85a'); const sun = a ? '#c8553a' : '#e8b85a'; g.fillStyle = sun; g.beginPath(); g.arc(w / 2, h * 0.55, w * 0.3, 0, 7); g.fill(); g.fillStyle = a ? '#3a322e' : '#0f0e0e'; g.beginPath(); g.moveTo(0, h * 0.72); for (let i = 0; i <= 8; i++) g.lineTo((i * w) / 8, h * (0.7 - 0.07 * Math.abs(Math.sin(i * 1.9)))); g.lineTo(w, h); g.lineTo(0, h); g.fill(); break; }
    case 'round': g.fillStyle = '#e9ded0'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); write(g, t, w / 2, h * 0.5, w * 0.72, h * 0.22, '#5a4a40', 500); break;
    case 'kiosk': write(g, t, w / 2, h * 0.52, w * 0.9, h * 0.84, '#f8f5ee'); break;
    case 'roll': { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#f3f0f8'); k.addColorStop(1, '#8f7ab8'); g.fillStyle = k; g.fillRect(0, 0, w, h); write(g, t, w / 2, h * 0.14, w * 0.84, h * 0.07, '#4a3a70'); lines(g, w * 0.2, h * 0.24, w * 0.6, 6, h * 0.05, h * 0.014, '#6a5a90'); g.fillStyle = '#e8c048'; g.fillRect(w * 0.22, h * 0.66, w * 0.56, h * 0.06); break; }
    case 'note': fill('#dfe8c2'); write(g, t, w / 2, h * 0.52, w * 0.86, h * 0.5, '#262a22'); break;
    case 'wash': wash(g, w, h); break;
    case 'number': write(g, t, w / 2, h / 2, w, h * 0.95, '#222426', 500); break;
    case 'faint': write(g, t, w / 2, h / 2, w * 0.96, h * 0.8, 'rgba(120,112,98,.55)', 400, 'Georgia, serif'); break;
    case 'cinema': write(g, t, w / 2, h * 0.54, w * 0.9, h * 0.85, '#8a2f28'); break;
  }
}

/** All signs in rows in one picture; for each its corner below left and above right. */
export function atlas(phone: boolean): { map: THREE.CanvasTexture; at: [number, number, number, number][] } {
  const W = 2048, k = phone ? 0.5 : 1, order = SIGNS.map((s, i) => ({ i, w: Math.round(s.w * scale(s)), h: Math.round(s.h * scale(s)) })).sort((a, b) => b.h - a.h), spots: [number, number, number, number][] = []; let x = 0, y = 0, row = 0;
  for (const o of order) { if (x + o.w + 4 > W) { x = 0; y += row + 4; row = 0; } spots[o.i] = [x, y, o.w, o.h]; x += o.w + 4; row = Math.max(row, o.h); }
  const H = 2 ** Math.ceil(Math.log2(y + row)), map = picture(W * k, H * k, (g) => { g.scale(k, k); SIGNS.forEach((s, i) => { const [a, b, w, h] = spots[i]; g.save(); g.translate(a, b); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.direction = /[א-ת]/.test(s.text ?? '') ? 'rtl' : 'ltr'; draw(g, s, w, h); g.restore(); }); });
  return { map, at: spots.map(([a, b, w, h]) => [(a + 0.5) / W, 1 - (b + h - 0.5) / H, (a + w - 0.5) / W, 1 - (b + 0.5) / H]) };
}
