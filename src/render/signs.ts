// Shop signs: raised boards with the shop's real name in our own lettering. Never a logo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Plate, Shop, StreetName } from '../world/schema.gen.ts';
import { shopLight } from './surfaces.ts';

const PX = 88, HEIGHT = 0.82, DEPTH = 0.12, SHEET = 1024, APART = 6;

/** How bright boards are beside the rooms of shops: one that is only painted, and one that is a lamp. */
const GLOW = { plain: 0.09, lamp: 0.85 };

/** One mesh for all signs of a tile of one sort, painted or lit: every board has its own strip of one picture. */
export function signs(all: Shop[], phone: boolean, lamp = false): THREE.Mesh | null {
  const shops = all.filter((s) => (s.lit !== undefined) === lamp);
  if (!shops.length) return null;
  const px = phone ? PX / 2 : PX, sheet = phone ? SHEET / 2 : SHEET, rows: { shop: Shop; x: number; y: number; w: number; h: number }[] = [];
  let x = 0, y = 0, rowH = 0;
  for (const shop of [...shops].sort((a, b) => (b.h ?? HEIGHT) - (a.h ?? HEIGHT))) {
    const h = Math.ceil((shop.h ?? HEIGHT) * px);
    const w = Math.min(sheet, Math.ceil(shop.w * px));
    if (x + w > sheet) { x = 0; y += rowH; rowH = 0; }
    // Room between the boards, or the smaller copies of the picture mix one with the next.
    rows.push({ shop, x, y, w, h }); x += w + APART; rowH = Math.max(rowH, h + APART);
  }
  const canvas = document.createElement('canvas');
  canvas.width = sheet; canvas.height = y + rowH;
  const c = canvas.getContext('2d')!;
  const parts = rows.map((r) => { paint(c, r.shop, r.x, r.y, r.w, r.h); return board(r.shop, r.x / sheet, 1 - (r.y + r.h) / canvas.height, r.w / sheet, r.h / canvas.height); });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = phone ? 2 : 8;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: lamp ? GLOW.lamp : GLOW.plain, roughness: 0.5, alphaTest: 0.5 }));
  shopLight(mesh.material as THREE.MeshStandardMaterial); mesh.castShadow = !phone && !lamp; mesh.receiveShadow = true;
  return mesh;
}

function paint(c: CanvasRenderingContext2D, s: Shop, x: number, y: number, w: number, h: number) {
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(x, y, w, h); }
  if (s.category === 'flame') return flame(c, s.fg, x, y, w, h);
  c.fillStyle = s.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const fit = (text: string, size: number, weight: number, cy: number) => {
    c.direction = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr';
    c.font = `${weight} ${size}px "Arial Hebrew", Arial, "Noto Sans Hebrew", sans-serif`;
    // Single lit letters have a dark rim; words of metal letters on a wall have none.
    if (!s.bg && s.name.length < 2) c.strokeText(text, x + w / 2, cy, w * 0.9);
    c.fillText(text, x + w / 2, cy, w * 0.9);
  };
  if (!s.bg) { c.strokeStyle = new THREE.Color(s.fg).multiplyScalar(0.1).getStyle(); c.lineWidth = h * 0.05; c.lineJoin = 'round'; }
  fit(s.name, h * (!s.bg ? 0.76 : s.sub ? 0.5 : 0.62), 800, y + h * (s.sub ? 0.38 : 0.52));
  if (s.sub) fit(s.sub, h * 0.24, 500, y + h * 0.8);
}

/** A fire cut out of metal, with a paler one inside it. */
function flame(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  for (const [k, shade] of [[1, '#1b1210'], [0.92, color], [0.55, '#ffc23a']] as const) {
    const at = (u: number, v: number): [number, number] => [x + w * (0.5 + (u - 0.5) * k), y + h * (1 - v * k)];
    c.fillStyle = shade; c.beginPath(); c.moveTo(...at(0.25, 0));
    for (const [a, b, u, v] of [[-0.05, 0.3, 0.06, 0.66], [0.2, 0.55, 0.26, 0.4], [0.3, 0.8, 0.52, 1], [0.5, 0.75, 0.66, 0.55], [0.8, 0.65, 0.84, 0.82], [1.1, 0.35, 0.75, 0]]) c.quadraticCurveTo(...at(a, b), ...at(u, v));
    c.fill();
  }
}

function board(s: Shop, u: number, v: number, du: number, dv: number): THREE.BufferGeometry {
  // A letter without a board is its own picture cut out, a few times behind each other so that it has a thickness.
  if (!s.bg) {
    const layers = [0, 1, 2, 3].map((k) => new THREE.PlaneGeometry(s.w, s.h ?? HEIGHT).translate(0, 0, -k * 0.035));
    return place(mergeGeometries(layers), s, u, v, du, dv, true);
  }
  return place(new THREE.BoxGeometry(s.w, s.h ?? HEIGHT, DEPTH), s, u, v, du, dv);
}

function place(g: THREE.BufferGeometry, s: Shop, u: number, v: number, du: number, dv: number, flat = false): THREE.BufferGeometry {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // Only the front (face 4 of the box) shows the picture; the edges take the board's colour from its corner.
  for (let i = 0; i < uv.count; i++) { const front = flat || i % 24 >= 16 && i % 24 < 20; uv.setXY(i, u + (front ? uv.getX(i) : 0.004) * du, v + (front ? uv.getY(i) : 0.03) * dv); }
  g.rotateY(Math.atan2(s.nx, -s.ny));
  g.translate(s.x + s.nx * DEPTH * 0.6, s.z, -(s.y + s.ny * DEPTH * 0.6));
  return g;
}

const BOARD = { w: 1.2, h: 0.3, depth: 0.025, up: 2.45, off: 0.06, px: 128, blue: '#1f4f96' };

/** Street-name boards of a tile, readable from both sides, in one mesh and one picture. */
export function streetNames(list: StreetName[], phone: boolean): THREE.Mesh | null {
  if (!list.length) return null;
  const names = [...new Set(list.map((n) => n.name))], px = phone ? BOARD.px / 2 : BOARD.px, w = Math.round(BOARD.w * px), h = Math.round(BOARD.h * px), columns = Math.min(4, names.length), rows = Math.ceil(names.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * w; canvas.height = rows * h;
  const c = canvas.getContext('2d')!;
  names.forEach((name, i) => {
    const x = (i % columns) * w, y = Math.floor(i / columns) * h;
    c.fillStyle = BOARD.blue; c.fillRect(x, y, w, h);
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, h * 0.05); c.strokeRect(x + h * 0.08, y + h * 0.08, w - h * 0.16, h * 0.84);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
    c.font = `700 ${h * 0.56}px "Arial Hebrew", Arial, "Noto Sans Hebrew", sans-serif`;
    c.fillText(name, x + w / 2, y + h * 0.54, w * 0.88);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = phone ? 2 : 8;
  const parts = list.map((n) => {
    const i = names.indexOf(n.name), g = new THREE.BoxGeometry(BOARD.w, BOARD.h, BOARD.depth), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    // Faces 4 and 5 of the box are the two sides; the edges take the blue from the board's corner.
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % columns) + (k >= 16 ? uv.getX(k) : 0.01)) / columns, 1 - (Math.floor(i / columns) + 1 - (k >= 16 ? uv.getY(k) : 0.03)) / rows);
    g.translate(0, 0, BOARD.off); g.rotateY(Math.atan2(n.dy, n.dx)); g.translate(n.x, n.z + BOARD.up, -n.y);
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, roughness: 0.45 }));
  mesh.name = 'names';
  return mesh;
}

const PLATE = { w: 0.46, h: 0.4, depth: 0.04, px: 220, columns: 8, blue: '#173a8a', frame: '#e9ecef' };

/** House numbers beside the front doors: the number large, the street below it. One mesh and one picture per tile. */
export function plates(list: Plate[], phone: boolean): THREE.Mesh | null {
  if (!list.length) return null;
  const px = phone ? PLATE.px / 2 : PLATE.px, w = Math.round(PLATE.w * px), h = Math.round(PLATE.h * px), columns = Math.min(PLATE.columns, list.length), rows = Math.ceil(list.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * w; canvas.height = rows * h;
  const c = canvas.getContext('2d')!;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
  const parts = list.map((p, i) => {
    const col = i % columns, row = Math.floor(i / columns), x = col * w, y = row * h, line = h * 0.045;
    c.fillStyle = PLATE.frame; c.fillRect(x, y, w, h);
    c.fillStyle = PLATE.blue; c.fillRect(x + line, y + line, w - 2 * line, h - 2 * line);
    c.fillStyle = '#fff';
    c.font = `700 ${h * 0.56}px Arial, sans-serif`; c.fillText(p.number, x + w / 2, y + h * 0.38, w * 0.84);
    c.font = `700 ${h * 0.21}px "Arial Hebrew", Arial, "Noto Sans Hebrew", sans-serif`; c.fillText(p.street, x + w / 2, y + h * 0.79, w * 0.84);
    const g = new THREE.BoxGeometry(PLATE.w, PLATE.h, PLATE.depth), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) { const front = k >= 16 && k < 20; uv.setXY(k, (col + (front ? uv.getX(k) : 0.01)) / columns, 1 - (row + 1 - (front ? uv.getY(k) : 0.01)) / rows); }
    g.translate(0, 0, PLATE.depth / 2); g.rotateY(Math.atan2(p.nx, -p.ny)); g.translate(p.x, p.z, -p.y);
    return g;
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = phone ? 2 : 8;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, roughness: 0.4 }));
  mesh.name = 'plates';
  return mesh;
}
