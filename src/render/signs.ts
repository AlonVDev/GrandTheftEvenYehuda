// Shop signs: raised boards with the shop's real name in our own lettering. Never a logo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Shop } from '../world/schema.gen.ts';

const PX = 88, HEIGHT = 0.82, DEPTH = 0.12, SHEET = 1024;

/** One mesh for all signs of a tile: every board has its own strip of one picture. */
export function signs(shops: Shop[], phone: boolean): THREE.Mesh | null {
  if (!shops.length) return null;
  const px = phone ? PX / 2 : PX, sheet = phone ? SHEET / 2 : SHEET, rows: { shop: Shop; x: number; y: number; w: number; h: number }[] = [];
  let x = 0, y = 0, rowH = 0;
  for (const shop of [...shops].sort((a, b) => (b.h ?? HEIGHT) - (a.h ?? HEIGHT))) {
    const h = Math.ceil((shop.h ?? HEIGHT) * px);
    const w = Math.min(sheet, Math.ceil(shop.w * px));
    if (x + w > sheet) { x = 0; y += rowH; rowH = 0; }
    rows.push({ shop, x, y, w, h }); x += w; rowH = Math.max(rowH, h);
  }
  const canvas = document.createElement('canvas');
  canvas.width = sheet; canvas.height = y + rowH;
  const c = canvas.getContext('2d')!;
  const parts = rows.map((r) => { paint(c, r.shop, r.x, r.y, r.w, r.h); return board(r.shop, r.x / sheet, 1 - (r.y + r.h) / canvas.height, r.w / sheet, r.h / canvas.height); });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = phone ? 2 : 8;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.5 }));
  mesh.castShadow = !phone; mesh.receiveShadow = true;
  return mesh;
}

function paint(c: CanvasRenderingContext2D, s: Shop, x: number, y: number, w: number, h: number) {
  c.fillStyle = s.bg; c.fillRect(x, y, w, h);
  c.fillStyle = s.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const fit = (text: string, size: number, weight: number, cy: number) => {
    c.direction = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr';
    c.font = `${weight} ${size}px "Arial Hebrew", Arial, "Noto Sans Hebrew", sans-serif`;
    c.fillText(text, x + w / 2, cy, w * 0.9);
  };
  fit(s.name, h * (s.sub ? 0.5 : 0.62), 800, y + h * (s.sub ? 0.38 : 0.52));
  if (s.sub) fit(s.sub, h * 0.24, 500, y + h * 0.8);
}

function board(s: Shop, u: number, v: number, du: number, dv: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(s.w, s.h ?? HEIGHT, DEPTH), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // Only the front (face 4 of the box) shows the picture; the edges take the board's colour from its corner.
  for (let i = 0; i < uv.count; i++) { const front = i >= 16 && i < 20; uv.setXY(i, u + (front ? uv.getX(i) : 0.004) * du, v + (front ? uv.getY(i) : 0.03) * dv); }
  g.rotateY(Math.atan2(s.nx, -s.ny));
  g.translate(s.x + s.nx * DEPTH * 0.6, s.z, -(s.y + s.ny * DEPTH * 0.6));
  return g;
}
