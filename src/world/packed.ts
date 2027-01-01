// Model files half as big, with nothing lost: numbers that lie beside each other in a model differ little, so their differences are written, the first
// bytes of all of them together, then the second ones, and that packs well. The build writes `x.glb.z` beside every `x.glb` (vite.config.ts); browsers unpack it by themselves.
const SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
interface Doc { accessors?: { bufferView?: number; componentType: number; type: string }[]; bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[]; images?: { bufferView?: number }[] }

/** The runs of equal rows in a model file: where each begins, how many rows, bytes in a row, bytes in a number. */
function runs(b: Uint8Array): [at: number, n: number, row: number, unit: number][] {
  const v = new DataView(b.buffer, b.byteOffset), json = v.getUint32(12, true), d = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + json))) as Doc, from = 20 + json + 8, out: [number, number, number, number][] = [], seen = new Set<number>(d.images?.map((i) => i.bufferView ?? -1));
  for (const a of d.accessors ?? []) {
    if (a.bufferView === undefined || seen.has(a.bufferView)) continue; seen.add(a.bufferView);
    const w = d.bufferViews![a.bufferView], unit = SIZE[a.componentType], row = w.byteStride ?? unit * PARTS[a.type]; out.push([from + (w.byteOffset ?? 0), Math.floor(w.byteLength / row), row, unit === 2 && row % 2 === 0 ? 2 : 1]);
  }
  return out;
}

/** Makes a copy that packs well. */
export function sorted(b: Uint8Array): Uint8Array {
  const out = b.slice();
  for (const [at, n, row, unit] of runs(b)) for (let k = 0; k < row; k += unit) {
    let was = 0;
    for (let i = 0, p = at + k, q = at + k * n; i < n; i++, p += row, q++) {
      if (unit === 1) { out[q] = b[p] - was; was = b[p]; continue; }
      const now = b[p] | (b[p + 1] << 8), d = ((now - was) << 16) >> 16, z = ((d << 1) ^ (d >> 15)) & 0xffff; out[q] = z; out[q + n] = z >> 8; was = now;
    }
  }
  return out;
}

/** The way back. */
export function unsorted(b: Uint8Array): Uint8Array {
  const out = b.slice();
  for (const [at, n, row, unit] of runs(b)) for (let k = 0; k < row; k += unit) {
    let was = 0;
    for (let i = 0, p = at + k, q = at + k * n; i < n; i++, p += row, q++) {
      if (unit === 1) { out[p] = was = (was + b[q]) & 255; continue; }
      const z = b[q] | (b[q + n] << 8); was = (was + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[p] = was; out[p + 1] = was >> 8;
    }
  }
  return out;
}

const CAN = typeof DecompressionStream !== 'undefined';
/** Loads a file in its packed form where there is one. */
export async function fetchPacked(url: string, built: boolean): Promise<ArrayBuffer> {
  const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
  if (!built || !CAN) return (await get(url)).arrayBuffer();
  const raw = new Uint8Array(await new Response((await get(`${url}.z`)).body!.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return (url.endsWith('.glb') ? unsorted(raw) : raw).buffer as ArrayBuffer;
}
