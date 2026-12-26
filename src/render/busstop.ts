// What hangs in a bus shelter: two posters, the arrivals screen, the route map, the light strip and the stop's sign.
// Everything is drawn here, in one picture. The shelter itself is the model `bus_stop`; places are metres in its frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { picture } from './drawn.ts';

const SHEET = 1024, FONT = '"Arial Hebrew", Arial, "Noto Sans Hebrew", sans-serif';
const LINES: [string, string, string][] = [['29', '#1f8a4a', 'מרכז קרסו · הדסים'], ['47', '#d43c2b', 'נתניה · מסוף'], ['12', '#e2a312', 'תל מונד · כפר יונה'], ['603', '#1f5aa0', 'תל אביב · ארלוזורוב']];
/** Where each picture lies on the sheet: x, y, width, height. */
const CELL = { posterA: [0, 0, 256, 384], posterB: [256, 0, 256, 384], map: [512, 0, 384, 384], screen: [0, 384, 512, 128], sign: [512, 384, 192, 384], light: [720, 400, 64, 32] } as const;
type Name = keyof typeof CELL;

export function stopPictures(phone: boolean): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const half = Math.PI / 2, add = (name: Name, w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0) => {
    const [cx, cy, cw, ch] = CELL[name], g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) uv.setXY(i, (cx + 2 + uv.getX(i) * (cw - 4)) / SHEET, 1 - (cy + 2 + (1 - uv.getY(i)) * (ch - 4)) / SHEET);
    return g.rotateX(rx).rotateY(ry).translate(x, y, z);
  };
  const geometry = mergeGeometries([
    add('posterA', 1.26, 1.82, 2.455, 1.23, -0.05, half), add('posterB', 1.26, 1.82, 2.245, 1.23, -0.05, -half),
    add('screen', 0.92, 0.24, -0.9, 2.2, 0.85, 0), add('screen', 0.92, 0.24, -0.9, 2.2, 0.75, Math.PI),
    add('map', 0.76, 0.96, -1.433, 1.45, -0.645, 0), add('light', 4.2, 0.06, 0, 2.6, 0.13, 0, half),
    add('sign', 0.52, 1.1, -2.88, 2.55, 1.15, half), add('sign', 0.52, 1.1, -2.92, 2.55, 1.15, -half),
  ]);
  geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(geometry.getAttribute('position').count * 3).fill(255), 3, true));
  const map = picture(phone ? SHEET / 2 : SHEET, phone ? SHEET / 2 : SHEET, (c) => { if (phone) c.scale(0.5, 0.5); draw(c); });
  map.anisotropy = 8;
  return { geometry, material: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.3 }) };
}

function draw(c: CanvasRenderingContext2D) {
  const text = (t: string, x: number, y: number, size: number, color: string, wide: number, weight = 700) => {
    c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.font = `${weight} ${size}px ${FONT}`; c.fillText(t, x, y, wide);
  };
  const cell = (name: Name, color: string) => { const [x, y, w, h] = CELL[name]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = color; c.fillRect(x, y, w, h); c.translate(x, y); return [w, h]; };
  const poster = (name: Name, from: string, to: string, title: string, sub: string, art: () => void) => {
    const [w, h] = cell(name, from), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, from); g.addColorStop(1, to);
    c.fillStyle = g; c.fillRect(0, 0, w, h); art(); text(title, w / 2, h * 0.72, 38, '#fff', w * 0.88, 800); text(sub, w / 2, h * 0.84, 19, '#fff', w * 0.88, 500); c.restore();
  };
  poster('posterA', '#2f9a5c', '#14532f', 'שומרים על הירוק', 'אבן יהודה · פארקים ושבילים', () => {
    c.fillStyle = 'rgba(255,255,255,.22)';
    for (const [x, y, r] of [[128, 118, 62], [78, 158, 38], [182, 156, 42], [128, 40, 18]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    c.fillRect(121, 160, 14, 70);
  });
  poster('posterB', '#f0a63a', '#c2452d', 'קיץ במושבה', 'מופעים בפארק · הכניסה חופשית', () => {
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(128, 130, 54, 0, 7); c.fill(); c.strokeStyle = '#ffe9a8'; c.lineWidth = 8;
    for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; c.beginPath(); c.moveTo(128 + Math.cos(a) * 68, 130 + Math.sin(a) * 68); c.lineTo(128 + Math.cos(a) * 92, 130 + Math.sin(a) * 92); c.stroke(); }
  });
  const [w] = cell('map', '#fbfbf8');
  c.fillStyle = '#1f5aa0'; c.fillRect(0, 0, w, 52); text('קווים בתחנה', w / 2, 28, 28, '#fff', w * 0.9);
  LINES.forEach(([n, color, to], i) => {
    const y = 72 + i * 76; c.fillStyle = color; c.fillRect(w - 88, y, 74, 42); text(n, w - 51, y + 23, 28, '#fff', 66); text(to, w - 214, y + 22, 23, '#222', 230, 500);
    c.fillRect(20, y + 56, w - 40, 4); for (let s = 0; s < 6; s++) { c.beginPath(); c.arc(28 + s * 64, y + 58, 6, 0, 7); c.fillStyle = color; c.fill(); c.beginPath(); c.arc(28 + s * 64, y + 58, 3, 0, 7); c.fillStyle = '#fff'; c.fill(); }
  });
  c.restore();
  const [sw, sh] = cell('screen', '#07080a');
  text('29   מרכז קרסו   2 דק׳', sw / 2, 36, 40, '#ffb52e', sw * 0.94); text('47   נתניה   9 דק׳', sw / 2, 92, 40, '#ffb52e', sw * 0.94);
  c.fillStyle = 'rgba(7,8,10,.45)'; for (let y = 0; y < sh; y += 4) c.fillRect(0, y, sw, 1.5);
  c.restore();
  const [iw, ih] = cell('sign', '#f7f7f4');
  c.fillStyle = '#1f5aa0'; c.fillRect(0, 0, iw, 170); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(38, 34, 116, 78, 12); c.fill(); c.fillStyle = '#1f5aa0'; c.fillRect(50, 46, 92, 30); c.fillRect(48, 88, 20, 11); c.fillRect(124, 88, 20, 11);
  c.fillStyle = '#fff'; for (const x of [62, 130]) { c.beginPath(); c.arc(x, 116, 10, 0, 7); c.fill(); }
  text('תחנה', iw / 2, 148, 26, '#fff', iw * 0.9);
  LINES.slice(0, 3).forEach(([n, color], i) => { c.fillStyle = color; c.fillRect(iw / 2 - 48, 190 + i * 60, 96, 46); text(n, iw / 2, 214 + i * 60, 32, '#fff', 88); });
  c.strokeStyle = '#9aa0a3'; c.lineWidth = 4; c.strokeRect(2, 2, iw - 4, ih - 4); c.restore();
  cell('light', '#fff8ea'); c.restore();
}
