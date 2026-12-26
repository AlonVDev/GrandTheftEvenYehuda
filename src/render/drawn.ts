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
