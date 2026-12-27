// Small pictures drawn in code instead of loaded: palm fronds and slatted wood ceilings.
import * as THREE from 'three';

export function numbers(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** One feather frond, stem at the bottom. */
export function frondPicture(phone: boolean): THREE.CanvasTexture {
  const h = phone ? 256 : 512, w = h / 2, k = h / 512, next = numbers(9), greens = ['#4c6440', '#5b744a', '#3f5636', '#6f8455', '#657a4c'];
  return picture(w, h, (c) => {
    c.scale(k, k);
    for (let y = 504; y > 8; y -= 6) {
      const t = 1 - y / 512, reach = 120 * Math.sin(Math.min(1, (t + 0.1) * 1.7) * Math.PI * 0.5) * (1 - t * t * 0.7);
      for (const side of [-1, 1]) {
        const e = reach * (0.86 + next() * 0.16), up = 30 + next() * 12;
        c.fillStyle = greens[Math.floor(next() * 5)];
        c.beginPath(); c.moveTo(128, y + 4); c.quadraticCurveTo(128 + side * e * 0.5, y - up * 0.25, 128 + side * e, y - up); c.quadraticCurveTo(128 + side * e * 0.45, y - up * 0.55, 128, y - 3); c.fill();
      }
    }
    c.strokeStyle = '#8b8a5c'; c.lineWidth = 7; c.beginPath(); c.moveTo(128, 512); c.lineTo(128, 14); c.stroke();
  });
}

/** Wooden slats with dark gaps, as under the slabs of the Karaso centre. Laid out in metres on the surface. */
export function slats(): THREE.MeshStandardMaterial {
  const map = picture(256, 256, (c) => {
    const next = numbers(5);
    c.fillStyle = '#2a1a11'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) {
      const l = 0.86 + next() * 0.28;
      c.fillStyle = `rgb(${134 * l},${88 * l},${56 * l})`; c.fillRect(i * 16, 0, 11, 256);
      for (let j = 0; j < 14; j++) { c.fillStyle = `rgba(60,32,14,${0.08 + next() * 0.14})`; c.fillRect(i * 16 + next() * 10, next() * 256, 1.4, 30 + next() * 120); }
    }
  });
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffd9b0, emissiveMap: map, emissiveIntensity: 0.1 });
}

/** Closed roller shutter: ribs of about ten centimetres. One picture covers 80 cm. */
export const shutterRibs = () => picture(64, 256, (c) => {
  for (let k = 0; k < 8; k++) {
    const g = c.createLinearGradient(0, k * 32, 0, k * 32 + 32);
    g.addColorStop(0, '#c9ccce'); g.addColorStop(0.5, '#a6aaad'); g.addColorStop(0.9, '#7b7f82'); g.addColorStop(1, '#4e5255');
    c.fillStyle = g; c.fillRect(0, k * 32, 64, 32);
  }
});

/** One upright railing bar at each side edge, clear between them: phones draw railings as strips with this picture. */
export const bars = () => picture(64, 8, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 5, 8); c.fillRect(59, 0, 5, 8); });

/** Two boards of wood cladding with the dark gap between them. */
export const boards = () => picture(32, 64, (c) => {
  for (const y of [0, 32]) { c.fillStyle = y ? '#e2d4c8' : '#fff'; c.fillRect(0, y, 32, 32); c.fillStyle = '#6b5648'; c.fillRect(0, y + 28, 32, 4); }
});

/** A lit shop seen through its window: shelves with goods, a counter with lamps, a rail of clothes. One picture is 4 m wide and as high as the room. */
export function shopRoom(phone: boolean): THREE.CanvasTexture {
  const W = 512, k = phone ? 0.5 : 1, goods = ['#c04a3c', '#3f7a50', '#cf9d3a', '#3d5f92', '#ece9e2', '#7d4a82', '#cf6c30', '#55989a'], r = numbers(5);
  const t = picture(W * k, W * k, (c) => {
    c.scale(k, k);
    const box = (color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); }, pick = () => goods[Math.floor(r() * goods.length)];
    const wall = c.createLinearGradient(0, 0, 0, W);
    for (const [at, color] of [[0, '#fff3d6'], [0.1, '#d9c7a4'], [0.35, '#9c8a6e'], [1, '#5a4b3c']] as const) wall.addColorStop(at, color);
    c.fillStyle = wall; c.fillRect(0, 0, W, W);
    for (let x = 14; x < W; x += 64) box('#fffaf0', x, 10, 40, 7);
    [0, 1, 0, 2].forEach((kind, i) => {
      const x0 = i * 128 + 14 + r() * 12, w = 96 + r() * 10;
      if (kind === 0) {
        box('#3d3128', x0, 150, w, 330);
        for (let s = 0; s < 5; s++) {
          const y = 214 + s * 60;
          box('#d8cfbd', x0 + 4, y, w - 8, 5);
          for (let x = x0 + 7; x < x0 + w - 18;) { const gw = 7 + r() * 11, h = 12 + r() * 20, color = pick(); box(color, x, y - h, gw, h); box('rgba(255,255,255,.55)', x + 2, y - h * 0.62, gw - 4, h * 0.25); x += gw + 2 + r() * 5; }
        }
      } else if (kind === 1) {
        box('#2e241d', x0, 360, w, 150); box('#c9b48e', x0 - 4, 350, w + 8, 12);
        c.fillStyle = 'rgba(255,226,170,.95)';
        for (let p = 0; p < 4; p++) { c.beginPath(); c.arc(x0 + 12 + (p * w) / 4, 90, 8, 0, 7); c.fill(); }
      } else {
        box('#2a2522', x0, 250, w, 4); box('#d9cfbd', x0 + 6, 430, w - 12, 50);
        for (let p = 0; p < 12; p++) box(pick(), x0 + 4 + (p * (w - 8)) / 12, 256, (w - 8) / 12 - 2, 90 + r() * 50);
      }
    });
    for (const x of [0, W / 2]) box('#141618', x, 0, 7, W);
    box('#141618', 0, 96, W, 6); box('#141618', 0, W - 10, W, 10);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
