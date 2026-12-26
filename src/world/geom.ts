// Pure geometry helpers shared by the game, the map worker and the tests. Metres, x east, y north, z up.
export type XY = [number, number];

export function signedArea(r: XY[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

export function pointInRing(x: number, y: number, r: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Squared distance from p to segment ab, and the closest point. */
export function closestOnSegment(px: number, py: number, a: XY, b: XY): { d2: number; x: number; y: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
  const x = a[0] + t * dx, y = a[1] + t * dy;
  return { d2: (px - x) ** 2 + (py - y) ** 2, x, y };
}

/** A repeatable random number 0..1 for a place, so a house looks the same on every visit. */
export function hash(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
