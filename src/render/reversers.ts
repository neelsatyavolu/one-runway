// Thrust reversers: after touchdown the rear half of each engine cowl slides back and bares a dark ring of vanes.
import { type BufferGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Plane } from '../sim/plane.ts';
import type { V3 } from './fleet.ts';
import { patch } from './shared.ts';

/** Along the engine from its lip: where the vanes begin, how long they are, and the cowl's radius at both ends and at the sleeve's tail. */
interface Cowl { from: number; long: number; r0: number; r1: number; r2: number }
const known = new WeakMap<BufferGeometry, Cowl | null>();
export const vanes = patch(new MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, side: 2 }), { key: 'vanes', color: 'float ring = stripe(vSurf.x, 1. / 44., 0., 1. / 130.), bar = stripe(vSurf.y, .2, 0., .05); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .205, .21), max(ring, bar) * .8);' });
export const metal = new MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.42, metalness: 0.35, side: 2 });

/** The cowl's radius at a distance behind the lip, from the triangles that cross it below the engine's middle. */
function radius(g: BufferGeometry, [ex, ey, ez]: V3, back: number, most: number): number {
  const p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, z = ez + back; let r = 0;
  for (let i = 0; i < n; i += 3) for (let e = 0; e < 3; e++) {
    const a = ix ? ix.getX(i + e) : i + e, b = ix ? ix.getX(i + ((e + 1) % 3)) : i + ((e + 1) % 3), za = p.getZ(a), zb = p.getZ(b); if ((za < z) === (zb < z)) continue;
    const k = (z - za) / (zb - za), x = p.getX(a) + (p.getX(b) - p.getX(a)) * k - ex, y = p.getY(a) + (p.getY(b) - p.getY(a)) * k - ey, d = Math.hypot(x, y);
    if (y < 0.1 && d < most && d > r) r = d;
  }
  return r;
}
function measure(g: BufferGeometry, at: V3, span: number): Cowl | null {
  const old = known.get(g); if (old !== undefined) return old;
  const most = span * 0.045 + 0.7; let widest = 0, end = 0;
  for (let s = 0.4; s < 9; s += 0.35) { const r = radius(g, at, s, most); if (s > 2 && r > widest * 1.2) break; /* the wing or a fairing hangs in the way */ widest = Math.max(widest, r); if (r > widest * 0.62) end = s; else if (s > 2) break; }
  const from = end * 0.5, long = Math.min(0.95, end * 0.17), c = widest > 0.5 && end > 1.8 ? { from, long, r0: radius(g, at, from, most), r1: radius(g, at, from + long, most), r2: radius(g, at, from + long * 2.2, most) } : null;
  const sound = c && c.r1 > widest * 0.55 && c.r2 > widest * 0.4 ? c : null; known.set(g, sound); return sound;
}
export class Reversers {
  readonly group = new Group(); private out = 0; private readonly parts: { vane: Mesh; sleeve: Mesh; z: number; long: number }[] = [];
  /** `g` is the plane's low model; the group belongs inside the plane's own mesh. */
  constructor(g: BufferGeometry, engines: readonly V3[], span: number) {
    this.group.visible = false; const c = span > 22 && engines[0] ? measure(g, engines[0], span) : null; if (!c) return;
    for (const [x, y, z] of engines) {
      const ring = (ra: number, rb: number, long: number, m: MeshStandardMaterial) => { const k = new CylinderGeometry(rb, ra, long, 40, 1, true); k.rotateX(Math.PI / 2); const mesh = new Mesh(k, m); mesh.position.set(x, y, z + c.from); mesh.castShadow = true; this.group.add(mesh); return mesh; };
      this.parts.push({ vane: ring(c.r0 * 1.012, c.r1 * 1.012, c.long, vanes), sleeve: ring(c.r1 * 1.05, c.r2 * 1.05, c.long * 1.2, metal), z: z + c.from, long: c.long });
    }
  }
  update(p: Plane, dt: number, near: boolean): void {
    const want = p.phase === 'rollout' && p.v > 32 && p.alt < 0.5 ? 1 : 0; this.out += Math.max(-dt * 0.7, Math.min(dt * 0.9, want - this.out));
    this.group.visible = near && this.out > 0.02 && this.parts.length > 0; if (!this.group.visible) return;
    for (const q of this.parts) { q.vane.scale.z = this.out; q.vane.position.z = q.z + (q.long * this.out) / 2; q.sleeve.position.z = q.z + q.long * this.out + q.long * 0.6; }
  }
  dispose(): void { for (const q of this.parts) { q.vane.geometry.dispose(); q.sleeve.geometry.dispose(); } }
}
