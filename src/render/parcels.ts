// A mesh that covers the whole map, drawn only where the camera looks: its triangles are put in order patch by patch, along a
// line that winds through all of them (Hilbert's), so what is in view comes out as a few runs.
import { BufferAttribute, type Material, type Mesh } from 'three';
import { bounds } from './shed.ts';
import { type Cast, swept } from './scatter.ts';

const SIDE = 16, CELLS = SIDE * SIDE, WORTH = 20000; // patches each way; fewer corners than this are not worth the trouble
interface Patch { from: number; to: number; x: number; y: number; z: number; r: number; tall: number }

/** How far along the winding line a patch lies. */
export function winding(x: number, y: number, side = SIDE): number {
  let d = 0; for (let s = side / 2; s >= 1; s /= 2) { const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = side - 1 - x; y = side - 1 - y; } [x, y] = [y, x]; } }
  return d;
}
/** Joins runs across the smallest gaps until there are no more than `most`. */
export function joined(runs: readonly (readonly [number, number])[], most: number): [number, number][] {
  const out = runs.map(([a, b]) => [a, b] as [number, number]);
  while (out.length > most) { let k = 1; for (let i = 2; i < out.length; i++) if (out[i]![0] - out[i - 1]![1] < out[k]![0] - out[k - 1]![1]) k = i; out[k - 1]![1] = out[k]![1]; out.splice(k, 1); }
  return out;
}

export class Parcel {
  private readonly patches: Patch[] = []; private readonly mesh: Mesh; private readonly most: number; private last = '';
  /** With `most` over 1 the mesh gets a list of materials; one that has its material changed from outside wants 1. */
  private constructor(mesh: Mesh, most: number) {
    this.mesh = mesh; this.most = most; const g = mesh.geometry, at = g.getAttribute('position'), n = g.index?.count ?? at.count, m = mesh.matrixWorld.elements;
    bounds(g); const b = g.boundingBox!, w = (b.max.x - b.min.x) / SIDE || 1, d = (b.max.z - b.min.z) / SIDE || 1, cell = new Uint16Array(n / 3), sums = new Uint32Array(CELLS + 1);
    const own = at instanceof BufferAttribute && !at.normalized, a = own ? at.array : Float32Array.from({ length: at.count * 3 }, (_, i) => at.getComponent(Math.floor(i / 3), i % 3)), wide = own ? at.itemSize : 3, list = g.index?.array, third = 1 / 3;
    const slot = (v: number, low: number, step: number) => Math.min(SIDE - 1, Math.max(0, Math.floor((v - low) / step)));
    for (let t = 0; t < n / 3; t++) { let x = 0, z = 0; for (let k = t * 3; k < t * 3 + 3; k++) { const i = (list ? list[k]! : k) * wide; x += a[i]! * third; z += a[i + 2]! * third; } const c = winding(slot(x, b.min.x, w), slot(z, b.min.z, d)); cell[t] = c; sums[c + 1]!++; }
    for (let c = 0; c < CELLS; c++) sums[c + 1]! += sums[c]!;
    const next = sums.slice(), index = at.count > 65535 ? new Uint32Array(n) : new Uint16Array(n), low = new Float32Array(CELLS * 3).fill(Infinity), high = new Float32Array(CELLS * 3).fill(-Infinity);
    for (let t = 0; t < n / 3; t++) {
      const c = cell[t]!, to = next[c]!++ * 3;
      for (let k = 0; k < 3; k++) { const i = list ? list[t * 3 + k]! : t * 3 + k; index[to + k] = i; for (let q = 0; q < 3; q++) { const v = a[i * wide + q]!, j = c * 3 + q; if (v < low[j]!) low[j] = v; if (v > high[j]!) high[j] = v; } }
    }
    g.setIndex(new BufferAttribute(index, 1));
    for (let c = 0; c < CELLS; c++) {
      if (sums[c] === sums[c + 1]) continue; const [x, y, z] = [0, 1, 2].map((a) => (low[c * 3 + a]! + high[c * 3 + a]!) / 2) as [number, number, number];
      this.patches.push({ from: sums[c]! * 3, to: sums[c + 1]! * 3, x: x + m[12]!, y: y + m[13]!, z: z + m[14]!, r: Math.hypot(high[c * 3]! - x, high[c * 3 + 1]! - y, high[c * 3 + 2]! - z), tall: mesh.castShadow ? high[c * 3 + 1]! - Math.max(0, low[c * 3 + 1]!) : 0 });
    }
    mesh.frustumCulled = false; if (most > 1) mesh.material = [mesh.material as Material];
  }
  /** Null when the mesh is too small, moves about, or already has parts of its own. */
  static of(mesh: Mesh, most = 3): Parcel | null {
    const g = mesh.geometry, e = mesh.matrixWorld.elements; if (!g?.attributes?.position || Array.isArray(mesh.material) || g.groups.length || 'isInstancedMesh' in mesh || mesh.material.transparent || (g.index?.count ?? g.attributes.position.count) < WORTH * 3) return null;
    return e[0] === 1 && e[5] === 1 && e[10] === 1 ? new Parcel(mesh, most) : null;
  }
  update(planes: readonly number[][], cast: Cast): void {
    const runs: [number, number][] = [];
    for (const p of this.patches) { if (!swept(planes, p.x, p.y, p.z, p.r, cast.x * p.tall, cast.z * p.tall)) continue; const l = runs[runs.length - 1]; if (l && l[1] === p.from) l[1] = p.to; else runs.push([p.from, p.to]); }
    const few = joined(runs, this.most), key = few.join(); if (key === this.last) return; this.last = key;
    const g = this.mesh.geometry; this.mesh.visible = few.length > 0;
    if (this.most === 1) { if (few[0]) g.setDrawRange(few[0][0], few[0][1] - few[0][0]); return; }
    g.clearGroups(); for (const [a, b] of few) g.addGroup(a, b - a, 0);
  }
}
