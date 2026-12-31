// Light inside a house, worked out once per corner of every surface: what the windows let in from the sky, and what the lamps give.
import { type Face, HOME, type Plan } from './plan.ts';

interface Source { u: number; v: number; z: number; nu: number; nv: number; nz: number; area: number }
interface Zone { windows: Source[]; lamps: Source[]; /** Evenly spread light that has bounced around: by day, and from lamps. */ day: number; lamp: number }

/** Shares of the light of an open sky, and of a lamp's. */
const LIGHT = { window: 1.15, bounce: 2.6, least: 0.2, /** A room with little window has its lamp on by day. */ dark: 0.34, lamp: 1.5, lampBounce: 7, corner: 0.35 };

export class RoomLight {
  private readonly zones = new Map<number, Zone>();

  private readonly p: Plan;
  constructor(p: Plan, lamps: { room: number; u: number; v: number; z: number }[]) { this.p = p;
    const area = new Map<number, number>();
    p.rooms.forEach((r, i) => { this.zone(i); area.set(r.zone, (area.get(r.zone) ?? 0) + r.area); });
    const glass = (f: Face, q: Face['holes'][number]) => q.kind === 'window' ? q.w * (q.z1 - q.z0) * (1 - q.shut * 0.9) : q.kind === 'front' ? 0.35 : 0;
    for (const f of p.faces) if (f.outer) for (const q of f.holes) { const size = glass(f, q); if (size > 0.02) this.zone(f.room).windows.push({ u: f.u + f.du * q.t, v: f.v + f.dv * q.t, z: f.k * p.storey + (q.z0 + q.z1 - q.shut * (q.z1 - q.z0)) / 2, nu: f.nu, nv: f.nv, nz: 0, area: size }); }
    for (const l of lamps) this.zone(l.room).lamps.push({ u: l.u, v: l.v, z: l.z, nu: 0, nv: 0, nz: -1, area: 1 });
    for (const [k, z] of this.zones) {
      const floor = Math.max(4, area.get(k) ?? 4), sky = z.windows.reduce((s, w) => s + w.area, 0);
      z.day = Math.max(LIGHT.dark, Math.min(0.62, LIGHT.least + (sky / floor) * LIGHT.bounce)); z.lamp = Math.min(0.5, (z.lamps.length * LIGHT.lampBounce) / (floor * 2 + 14));
    }
  }

  private zone(room: number): Zone { const k = this.p.rooms[room]?.zone ?? -1; let z = this.zones.get(k); if (!z) this.zones.set(k, (z = { windows: [], lamps: [], day: 0, lamp: 0 })); return z; }

  /** Daylight and lamplight on a point with a direction, 0 to about 1.5. */
  at(room: number, u: number, v: number, z: number, nu: number, nv: number, nz: number, out: [number, number]) {
    const s = this.zone(room), k = Math.floor((z + 0.01) / this.p.storey), up = z - k * this.p.storey, top = this.p.storey - HOME.slab;
    // Corners between floor, wall and ceiling get less of the bounced light.
    const edge = nz > 0.5 || nz < -0.5 ? 1 : 1 - LIGHT.corner * (Math.exp(-up * 5) + Math.exp(-Math.max(0, top - up) * 5)), tilt = 0.88 + 0.12 * nz;
    let day = s.day * edge * tilt, lamp = s.lamp * edge * (nz < -0.5 ? 1.1 : 1);
    for (const w of s.windows) {
      const du = w.u - u, dv = w.v - v, dz = w.z - z; if (Math.abs(dz) > 3) continue;
      const d2 = du * du + dv * dv + dz * dz + 0.02, d = Math.sqrt(d2), a = (du * nu + dv * nv + dz * nz) / d, b = -(du * w.nu + dv * w.nv) / d;
      if (b > 0) day += (LIGHT.window * w.area * b * Math.max(0, a * 0.85 + 0.15)) / (Math.PI * (d2 + w.area));
    }
    for (const w of s.lamps) {
      const du = w.u - u, dv = w.v - v, dz = w.z - z; if (dz < -0.6 || dz > top + 0.2) continue;
      const d2 = du * du + dv * dv + dz * dz + 0.15, a = (du * nu + dv * nv + dz * nz) / Math.sqrt(d2); lamp += (LIGHT.lamp * Math.max(0, a * 0.9 + 0.1)) / (d2 + 1);
    }
    out[0] = day; out[1] = lamp;
  }
}
