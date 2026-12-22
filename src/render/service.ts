// Ramp vehicles that come and go with the planes, and the boats in the harbour.
import { type BufferGeometry, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

const WHITE: RGB = [0.72, 0.72, 0.7], DARK: RGB = [0.03, 0.035, 0.04], GREY: RGB = [0.2, 0.21, 0.22], YELLOW: RGB = [0.75, 0.48, 0.05];
const wheels = (b: Builder, long: number, wide: number, r = 0.42) => { for (const x of [-long, long]) for (const z of [-wide, wide]) b.wheel(x, z, r, 0.3); };
/** Each faces +x with its middle at the origin. */
const KINDS: Record<string, () => BufferGeometry> = {
  tug: () => { const b = new Builder(); b.box(0, 0.45, 0, 6.4, 0.95, 2.7, WHITE); b.box(1.7, 1.4, 0, 1.7, 0.8, 2.3, DARK); b.box(1.7, 2.2, 0, 1.8, 0.1, 2.4, YELLOW); b.box(4.6, 0.55, 0, 3, 0.18, 0.18, YELLOW); wheels(b, 2, 1.15, 0.6); return b.build(); },
  belt: () => { const b = new Builder(); b.box(0, 0.45, 0, 6, 0.7, 1.9, WHITE); b.box(-1.6, 1.15, -0.5, 1.3, 0.9, 0.8, DARK); const m = new Matrix4().makeRotationZ(0.26).setPosition(0.9, 1.75, 0.35); b.add(new Builder().box(0, 0, 0, 8, 0.25, 0.9, DARK).build(), GREY, m); wheels(b, 2, 0.85); return b.build(); },
  carts: () => { const b = new Builder(); b.box(5.6, 0.4, 0, 2.6, 0.8, 1.5, WHITE); b.box(5.2, 1.2, 0, 0.9, 0.7, 1.3, DARK); b.wheel(6.4, 0.6, 0.35, 0.25); b.wheel(6.4, -0.6, 0.35, 0.25); const bags: RGB[] = [[0.05, 0.06, 0.1], [0.35, 0.05, 0.05], [0.1, 0.11, 0.12], [0.08, 0.16, 0.24]];
    for (let k = 0; k < 3; k++) { const x = 2.4 - k * 3.6; b.box(x, 0.5, 0, 3, 0.15, 1.6, GREY); b.box(x, 2.1, 0, 3, 0.08, 1.7, WHITE); for (const s of [-1.45, 1.45]) b.box(x + s, 0.6, 0, 0.08, 1.5, 1.6, GREY); for (let i = 0; i < 6; i++) b.box(x - 1.1 + (i % 3) * 1.05, 0.65 + (i > 2 ? 0.5 : 0), 0, 0.8, 0.45, 1.3, bags[(i + k) % 4]!); b.wheel(x - 1, 0.7, 0.3, 0.2); b.wheel(x + 1, 0.7, 0.3, 0.2); b.wheel(x - 1, -0.7, 0.3, 0.2); b.wheel(x + 1, -0.7, 0.3, 0.2); }
    return b.build(); },
  fuel: () => { const b = new Builder(); b.box(0, 0.6, 0, 8.6, 0.4, 2.3, GREY); b.box(3.3, 0.9, 0, 1.9, 1.7, 2.3, WHITE); b.box(3.5, 1.75, 0, 1.7, 0.7, 2.35, DARK); b.box(-1, 1, 0, 5.8, 1.5, 2.2, WHITE); b.box(-1, 1.5, 0, 5.85, 0.35, 2.25, [0.04, 0.16, 0.36]); wheels(b, 2.9, 1, 0.5); return b.build(); },
  food: () => { const b = new Builder(); b.box(0, 0.6, 0, 7.6, 0.35, 2.2, GREY); b.box(3, 0.9, 0, 1.6, 1.6, 2.2, WHITE); b.box(3.2, 1.7, 0, 1.4, 0.7, 2.25, DARK); b.box(-1, 2.1, 0, 5.4, 2.3, 2.3, WHITE); for (const x of [-2.6, 0.6]) b.box(x, 0.9, 0, 0.3, 1.3, 1.8, GREY); wheels(b, 2.6, 0.95, 0.48); return b.build(); },
};
/** Place beside a plane: forward of the nose gear, right of it, heading offset; x and z in shares of the plane's size. */
type Spot = (p: Plane) => [number, number, number];
const AT: Record<string, Spot> = {
  belt: (p) => [-p.type.length * 0.6, 6.6, -Math.PI / 2], carts: (p) => [-p.type.length * 0.55, 13, 0.12], fuel: (p) => [-p.type.length * 0.33, p.type.span * 0.33, Math.PI], food: () => [-1, 7.2, -Math.PI / 2],
};

export class Service {
  readonly group = new Group(); private readonly sets = new Map<string, InstancedMesh>(); private readonly here = new Map<string, number>();
  constructor() {
    const m = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), { key: 'plain-colour' });
    for (const [k, make] of Object.entries(KINDS)) { const s = new InstancedMesh(make(), m, 48); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.count = 0; s.instanceMatrix.setUsage(DynamicDrawUsage); this.sets.set(k, s); this.group.add(s); }
  }
  update(world: World, dt: number): void {
    const n = new Map<string, number>(), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
    const put = (kind: string, p: Plane, f: number, r: number, turn: number) => {
      const i = n.get(kind) ?? 0, set = this.sets.get(kind)!; if (i >= 48) return; n.set(kind, i + 1);
      const c = Math.cos(p.h), s = Math.sin(p.h);
      set.setMatrixAt(i, m.compose(new Vector3(p.x + c * f - s * r, 0, p.z + s * f + c * r), q.setFromAxisAngle(up, -(p.h + turn)), one));
    };
    for (const p of world.planes) {
      if (p.phase === 'push') { put('tug', p, 5.6, 0, Math.PI); continue; }
      const soon = p.phase === 'gate' && p.due < 1e8 ? p.due - world.time : 1e9, stands = p.phase === 'gate' && soon > 6 || p.phase === 'parked' && world.time - p.since > 18;
      const k = Math.min(1, Math.max(0, (this.here.get(p.id) ?? (p.born < 5 ? 1 : 0)) + (stands ? dt / 16 : -dt / 9))); this.here.set(p.id, k);
      if (p.phase === 'gate' && soon < 45) put('tug', p, 5.6 + Math.max(0, soon - 15) * 0.5, 0, Math.PI);
      if (!k || p.phase !== 'gate' && p.phase !== 'parked' || !p.type.jetway) continue;
      const out = (1 - k) * (1 - k) * 34;
      for (const [kind, spot] of Object.entries(AT)) { if (kind === 'food' && p.id.charCodeAt(p.id.length - 1) % 2) continue; const [f, r, t] = spot(p); put(kind, p, f, r + out, t); }
    }
    for (const [k, s] of this.sets) { s.count = n.get(k) ?? 0; s.instanceMatrix.needsUpdate = true; }
  }
}

function hull(b: Builder, sail: boolean): BufferGeometry {
  b.prism([[5.5, 0], [2.5, 1.7], [-5, 1.6], [-5, -1.6], [2.5, -1.7]], -0.2, 1.1, WHITE, [0.45, 0.36, 0.24]);
  if (sail) { b.box(-0.5, 1.1, 0, 3.6, 0.7, 1.6, WHITE); b.tube(0.6, 1.1, 0, 0.09, 15, [0.6, 0.6, 0.6], 0.06, 5); b.box(-1.9, 2.4, 0, 4.6, 0.35, 0.35, [0.05, 0.12, 0.3]); }
  else { b.box(-0.8, 1.1, 0, 5, 1.3, 2.6, WHITE); b.box(-0.6, 1.6, 0, 5.05, 0.5, 2.65, DARK); b.box(-1.2, 2.4, 0, 3, 0.9, 2.2, WHITE); }
  return b.build();
}
/** Boats moored along the piers of the map, piers under them. */
export function harbour(piers: readonly (readonly number[])[], share: number): (Mesh | InstancedMesh)[] {
  const deck = new Builder(), spots: [number, number, number][] = [], SEA = -4.6;
  for (const p of piers) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!, az = p[i + 1]!, bx = p[i + 2]!, bz = p[i + 3]!, L = Math.hypot(bx - ax, bz - az), h = Math.atan2(bz - az, bx - ax); if (L < 2) continue;
    deck.box((ax + bx) / 2, SEA + 0.6, (az + bz) / 2, L, 0.4, 2.4, [0.42, 0.4, 0.36], h);
    if (Math.abs(ax) < 9000) for (let d = 5; d < L - 3; d += 5.4) for (const s of [-1, 1]) if (((d * 7.3 + ax) % 1 + 1) % 1 < 0.8 * share) spots.push([ax + Math.cos(h) * d - Math.sin(h) * s * 7.6, az + Math.sin(h) * d + Math.cos(h) * s * 7.6, h + s * Math.PI / 2]);
  }
  const m = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), { key: 'plain-colour' }), q = new Quaternion(), M = new Matrix4();
  const boats = [true, false].map((sail, k) => { const mine = spots.filter((_, i) => (i * 7) % 5 < 3 === sail), b = new InstancedMesh(hull(new Builder(), sail), m, mine.length);
    mine.forEach(([x, z, h], i) => { const s = 0.8 + ((i * 0.37 + k) % 1) * 0.6; b.setMatrixAt(i, M.compose(new Vector3(x, SEA, z), q.setFromEuler(new Euler(0, -h, 0)), new Vector3(s, s, s))); }); b.computeBoundingSphere(); return b; });
  return [new Mesh(deck.build(), m), ...boats];
}
