// The town as a drawn map: loads the file and turns its steps back into points. Drawing frame: x east, y south, metres.
import type { PlanArea, PlanMark, PlanRoad, TownPlan } from './schema.gen.ts';

export interface Plan {
  border: Float32Array;
  areas: { kind: PlanArea['kind']; rings: Float32Array[] }[];
  roads: { kind: PlanRoad['kind']; w: number; name: string | null; line: Float32Array }[];
  houses: Float32Array[];
  marks: PlanMark[];
}

/** x, y pairs in metres from whole steps, y turned south. */
export function points(steps: number[], unit: number): Float32Array {
  const out = new Float32Array(steps.length);
  for (let i = 0, x = 0, y = 0; i < steps.length; i += 2) { x += steps[i]!; y += steps[i + 1]!; out[i] = x * unit; out[i + 1] = -y * unit; }
  return out;
}

export function readPlan(p: TownPlan): Plan {
  const at = (s: number[]) => points(s, p.unit);
  return {
    border: at(p.border), houses: p.houses.map(at), marks: p.marks.map((m) => ({ ...m, y: -m.y })),
    areas: p.areas.flatMap((a) => a.shapes.map((s) => ({ kind: a.kind, rings: s.map(at) }))),
    roads: p.roads.map((r) => ({ kind: r.kind, w: r.w, name: r.name ?? null, line: at(r.line) })),
  };
}

export async function loadPlan(base: string): Promise<Plan> {
  const r = await fetch(`${base}world/plan.json`);
  if (!r.ok) throw new Error(`plan.json: ${r.status}`);
  return readPlan((await r.json()) as TownPlan);
}
