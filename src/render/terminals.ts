// Terminals, hangars, the tower and the car parks, from their mapped outlines, and the jet bridges that reach
// out to parked planes.
import { InstancedMesh, BoxGeometry, CylinderGeometry, DynamicDrawUsage, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import data from '../../data/ksan/terminals.json';
import { type P2, lerp, clamp, pointToSegment } from '../sim/geom.ts';
import { STANDS } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { type Block, block } from './rig.ts';
import { patch } from './shared.ts';
import { Builder, type RGB, outset } from './solids.ts';

interface Shape { name: string; kind: string; p: [number, number][]; h?: string | null }
const SHAPES = data as unknown as Shape[];
const WHITE: RGB = [0.66, 0.66, 0.64], STONE: RGB = [0.5, 0.45, 0.37], ROOF: RGB = [0.56, 0.56, 0.54], GREY: RGB = [0.3, 0.31, 0.32];
const heightOf = (s: Shape): number => (s.name === 'Terminal 1' ? 19 : s.name.startsWith('Terminal 2 W') ? 15 : s.name.startsWith('Terminal') ? 13 : Number(s.h) || 13);

const COLOR = /* glsl */ `
  gPane = 0.;
  float kind = floor(vColor.a * 10. + .5); // 1 terminal, 2 hangar, 3 car park, else plain
  if (vSurf.x > -.5 && kind < 3.5 && kind > .5) {
    float u = vSurf.x, v = vSurf.y;
    if (kind < 1.5) {
      float hall = step(4.9, v);
      // the working level: doors, vents and stained panels; above it a wall of glass
      vec2 g = hall > .5 ? vec2(u / 1.6, (v - 4.9) / 2.6) : vec2(u / 5.4, v / 4.9), f = fract(g), w = fwidth(g);
      float fade = 1. - smoothstep(.3, .9, max(w.x, w.y)); float r = hash12(floor(g) + 5.);
      float glass = hall > .5 ? step(.055, f.x) * step(.04, f.y) : step(.62, r) * step(.12, f.x) * step(f.x, .8) * step(f.y, .72);
      glass = mix(hall > .5 ? .93 : .2, glass, fade);
      vec3 low = diffuseColor.rgb * (.66 + .12 * r) * (1. - .2 * smoothstep(1.2, 0., v));
      diffuseColor.rgb = hall > .5 ? vec3(.5) : low;
      diffuseColor.rgb = mix(diffuseColor.rgb, hall > .5 ? vec3(.035, .062, .072) * (.8 + .4 * r) : vec3(.12, .12, .125), glass);
      gPane = glass * hall;
    } else if (kind < 2.5) { float rib = stripe(u, .9, 0., .12); diffuseColor.rgb *= 1. - .22 * rib; if (v < 11. && fract(u / 46.) > .16) { diffuseColor.rgb = vec3(.32, .34, .36) * (1. - .3 * stripe(v, 1.3, 0., .1)); } }
    else { float deck = stripe(v + 3.1, 3.2, 0., 1.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03), deck * (.86 - .8 * stripe(u, 8.4, 0., .7))); }
  } else if (vSurf.x < -.5 && kind < 3.5) {
    vec2 p = vWorld.xz; float n = texture2D(uNoise, p / 33.).b - .5;
    diffuseColor.rgb *= 1. + n * .25 - .13 * max(stripe(p.x + p.y, 12., 0., .12), stripe(p.x - p.y, 12., 0., .12));
    if (kind > 2.5) { float bay = stripe(p.x, 2.7, 0., .12) * step(.35, fract(p.y / 17.)); diffuseColor.rgb = vec3(.23, .225, .21) * (1. + n * .3) + bay * .4; }
  }
`;
function look(): MeshStandardMaterial {
  return patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.9 }), {
    key: 'terminal', pars: 'float gPane = 0.;', color: COLOR,
    surface: 'roughnessFactor = mix(roughnessFactor, .07, gPane); metalnessFactor = gPane * .5;',
    emissive: `float kind = floor(vColor.a * 10. + .5); if (uDark > .01) {
      if (kind < 1.5 && vSurf.x > -.5 && kind > .5) { float r = texture2D(uNoise, vec2(vSurf.x / 130., vSurf.y / 60.)).b * .8 + .2 * hash12(floor(vec2(vSurf.x / 1.6, (vSurf.y - 4.9) / 2.6))); totalEmissiveRadiance += vec3(1., .82, .58) * gPane * uDark * (.06 + .26 * r); if (vSurf.y < 4.9) totalEmissiveRadiance += vec3(1., .8, .5) * .05 * uDark; }
      if (kind > 2.5 && kind < 3.5 && vSurf.x > -.5) totalEmissiveRadiance += vec3(1., .85, .6) * .16 * uDark * stripe(vSurf.y + 3.1, 3.2, 0., 1.7);
      if (kind > 4.5 && kind < 5.5) totalEmissiveRadiance += vec3(.6, .8, .9) * .06 * uDark; }`,
  });
}
const terminals = SHAPES.filter((s) => s.kind === 'terminal');
const inside = (x: number, z: number, p: readonly P2[]): boolean => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on; } return on; };

/** Outlines and roof heights, for the camera to stay out of. */
export const solids = (): Block[] => SHAPES.filter((s) => s.kind !== 'bridge').map((s) => block(s.p, heightOf(s) + (s.name === 'Terminal 1' ? 7 : 1)));

export function terminalMesh(): { mesh: Mesh; tower: Mesh } {
  const b = new Builder();
  SHAPES.forEach((s, i) => {
    if (s.kind === 'bridge') return;
    const h = heightOf(s), t = s.kind === 'terminal';
    b.tag = t ? 0.1 : 0.2;
    b.prism(s.p, 0, h, t ? (s.name.includes('2') ? STONE : WHITE) : [0.5, 0.49, 0.45], ROOF, i);
    b.tag = 0.6;
    if (!t) return;
    // a roof edge that shades the glass, and the machinery on top
    b.prism(outset(s.p, s.name === 'Terminal 1' ? 2.4 : 1.1), h, h + 1.1, WHITE, ROOF, i);
    const xs = s.p.map((p) => p[0]), zs = s.p.map((p) => p[1]);
    let seed = i + 3; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 260; k++) {
      const x = lerp(Math.min(...xs), Math.max(...xs), next()), z = lerp(Math.min(...zs), Math.max(...zs), next()), w = 3 + next() * 6;
      if (![[-w, -w], [w, -w], [w, w], [-w, w]].every(([a, c]) => inside(x + a!, z + c!, s.p))) continue;
      b.box(x, h + 1.1, z, w, 1.2 + next() * 2, w * 0.6, k % 3 ? [0.42, 0.43, 0.43] : GREY, next() < 0.5 ? 0 : Math.PI / 2);
    }
  });
  // the raised roof along Terminal 1's hall
  b.tag = 0.1; b.prism([[985, 300], [1495, 300], [1495, 352], [985, 352]], 19, 25, WHITE, ROOF, 9); b.tag = 0.6; b.prism(outset([[985, 300], [1495, 300], [1495, 352], [985, 352]], 3), 25, 26, WHITE, ROOF, 9);
  // Terminal 1's car park, the approach road on its legs, and the rental and economy decks
  b.tag = 0.3; b.prism([[880, 508], [1300, 508], [1300, 596], [880, 596]], 0, 14.5, [0.48, 0.46, 0.42], GREY, 3);
  b.tag = 0.6;
  const cars: RGB[] = [[0.6, 0.6, 0.6], [0.03, 0.03, 0.035], [0.25, 0.26, 0.28], [0.35, 0.03, 0.03], [0.05, 0.09, 0.2], [0.7, 0.7, 0.68]];
  for (let i = 0; i < 420; i++) { const a = (i * 0.61803) % 1, c = Math.floor(i % 5); const x = 888 + Math.floor(a * 150) * 2.7, z = 517 + c * 17; if ((i * 7) % 10 < 7) { b.box(x, 14.5, z, 1.8, 0.8, 4.4, cars[i % 6]!); b.box(x, 15.3, z, 1.6, 0.6, 2.2, [0.03, 0.035, 0.04]); } }
  const mesh = new Mesh(b.build(), look()); mesh.castShadow = mesh.receiveShadow = true;

  // the control tower stands apart so that it can step out of its own view
  const c = new Builder(), T: [number, number] = [1497, -358];
  c.tag = 0.6; c.prism([[1462, -392], [1530, -392], [1530, -372], [1462, -372]], 0, 7, STONE, ROOF);
  c.tube(T[0], 0, T[1], 5.4, 33, [0.62, 0.59, 0.53], 4.6, 8); c.tube(T[0], 33, T[1], 4.6, 5, [0.5, 0.48, 0.44], 8, 8); c.tube(T[0], 38, T[1], 8.2, 1.2, WHITE, 8.2, 8);
  c.tag = 0.5; c.tube(T[0], 39.2, T[1], 6.4, 4, [0.03, 0.05, 0.06], 7.6, 8);
  c.tag = 0.6; c.tube(T[0], 43.2, T[1], 8.3, 1, WHITE, 8, 8); c.tube(T[0], 44.2, T[1], 0.15, 9, GREY, 0.08, 5); c.tube(T[0] + 3, 44.2, T[1] + 2, 1.1, 1.4, WHITE, 0.6, 10);
  const tower = new Mesh(c.build(), look()); tower.castShadow = tower.receiveShadow = true;
  return { mesh, tower };
}

interface Bridge { stand: string; root: P2; floor: number; rest: P2; out: number }
/** Metres from the nose gear back to the front door, and the door sill's height, by size. */
const doorOf = (p: Plane): { back: number; side: number; sill: number } => {
  const big = p.type.wake === 'heavy', small = p.type.id === 'e75l' || p.type.id.startsWith('bcs');
  return { back: big ? 3.5 : small ? 0.6 : 0.9, side: big ? 2.9 : small ? 1.5 : 1.95, sill: big ? 4.6 : small ? 2.6 : 3.1 };
};
const FLOOR = 4.6;

export class JetBridges {
  readonly group = new Group();
  private readonly list: Bridge[] = [];
  private readonly parts: Record<'hub' | 'near' | 'far' | 'cab' | 'leg', InstancedMesh>;
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly s = new Vector3(); private readonly a = new Vector3(); private readonly up = new Vector3(0, 1, 0);

  constructor() {
    for (const s of Object.values(STANDS)) {
      if (s.area !== 'T1' && s.area !== 'T2') continue;
      const d: P2 = [Math.cos(s.heading), Math.sin(s.heading)], left: P2 = [d[1], -d[0]];
      const want: P2 = [s.stop[0] + d[0] * 6 + left[0] * 21, s.stop[1] + d[1] * 6 + left[1] * 21];
      let best: P2 | null = null, near = 60;
      for (const t of terminals) for (let i = 0; i < t.p.length; i++) {
        const a = t.p[i]!, b = t.p[(i + 1) % t.p.length]!, far = pointToSegment(want, a, b); if (far >= near) continue;
        const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, k = clamp(((want[0] - a[0]) * (b[0] - a[0]) + (want[1] - a[1]) * (b[1] - a[1])) / (L2 || 1), 0, 1);
        near = far; best = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      }
      if (!best) continue;
      // the hub stands a little off the wall, toward the plane but clear of its wing
      const L = Math.hypot(want[0] - best[0], want[1] - best[1]) || 1, off = Math.min(L * 0.5, 7);
      const root: P2 = [best[0] + ((want[0] - best[0]) / L) * off, best[1] + ((want[1] - best[1]) / L) * off];
      const rest: P2 = [s.stop[0] - d[0] * 1 + left[0] * 12.5, s.stop[1] - d[1] * 1 + left[1] * 12.5];
      this.list.push({ stand: s.id, root, floor: FLOOR, rest, out: 0 });
    }
    const n = this.list.length, b = (long: number, high: number, wide: number) => new BoxGeometry(long, high, wide);
    const tube = patch(new MeshStandardMaterial({ color: 0xc9c9c4, roughness: 0.6 }), { key: 'bridge', color: `if (vWorldN.y < .5) { float w = stripe(vWorld.x + vWorld.z, 1.5, 0., .09); diffuseColor.rgb *= 1. - .25 * w; }`, emissive: 'totalEmissiveRadiance += vec3(1., .85, .6) * .035 * uDark;' });
    const dark = patch(new MeshStandardMaterial({ color: 0x55585a, roughness: 0.7 }), { key: 'plain' });
    const make = (g: BoxGeometry | CylinderGeometry, m: MeshStandardMaterial) => { const i = new InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.instanceMatrix.setUsage(DynamicDrawUsage); this.group.add(i); return i; };
    this.parts = { hub: make(new CylinderGeometry(2.3, 2.3, 3.4, 12), tube), near: make(b(1, 2.9, 3), tube), far: make(b(1, 2.5, 2.6), tube), cab: make(b(3.6, 3.1, 3.6), dark), leg: make(b(1, 1, 3.4), dark) };
    // the way from the wall to each hub, and the hub's column
    const f = new Builder();
    this.list.forEach((k) => f.tube(k.root[0], 0, k.root[1], 0.55, k.floor, [0.4, 0.41, 0.42]));
    const legs = new Mesh(f.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key: 'plain-colour' })); legs.castShadow = true; this.group.add(legs);
  }
  private bar(mesh: InstancedMesh, i: number, a: Vector3, b: Vector3): void {
    const L = a.distanceTo(b), d = this.s.copy(b).sub(a).normalize();
    this.q.setFromUnitVectors(this.a.set(1, 0, 0), d);
    // keep the tunnel upright: turn about the vertical, then tilt
    const yaw = Math.atan2(-d.z, d.x), tilt = Math.asin(d.y);
    this.q.setFromAxisAngle(this.up, yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tilt));
    this.m.compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), this.q, new Vector3(L, 1, 1)); mesh.setMatrixAt(i, this.m);
  }
  update(world: World, dt: number): void {
    const parked = new Map<string, Plane>();
    for (const p of world.planes) if ((p.phase === 'gate' && !(p.due < 1e8 && p.due < world.time + 4)) || (p.phase === 'parked' && world.time - p.since > 12)) parked.set(p.stand, p);
    const root = new Vector3(), tip = new Vector3(), mid = new Vector3();
    this.list.forEach((k, i) => {
      const p = parked.get(k.stand), s = STANDS[k.stand]!, d: P2 = [Math.cos(s.heading), Math.sin(s.heading)];
      k.out = clamp(k.out + (p ? dt / 14 : -dt / 10), 0, 1);
      const t = k.out * k.out * (3 - 2 * k.out), door = p ? doorOf(p) : { back: 0.9, side: 1.95, sill: 3.1 };
      if (p) last.set(k.stand, door); const g = last.get(k.stand) ?? door;
      const dx = s.stop[0] - d[0] * g.back + d[1] * (g.side + 1.7), dz = s.stop[1] - d[1] * g.back - d[0] * (g.side + 1.7);
      root.set(k.root[0], k.floor + 1.5, k.root[1]); tip.set(lerp(k.rest[0], dx, t), lerp(4.6, g.sill + 1.35, t), lerp(k.rest[1], dz, t));
      const L = root.distanceTo(tip); mid.lerpVectors(root, tip, Math.min(0.62, 14 / L + 0.2));
      this.m.compose(new Vector3(k.root[0], k.floor + 1.5, k.root[1]), this.q.identity(), new Vector3(1, 1, 1)); this.parts.hub.setMatrixAt(i, this.m);
      this.bar(this.parts.near, i, root, mid); this.bar(this.parts.far, i, new Vector3().lerpVectors(root, tip, 0.3), tip);
      this.q.setFromAxisAngle(this.up, -s.heading); this.m.compose(tip, this.q, new Vector3(1, 1, 1)); this.parts.cab.setMatrixAt(i, this.m);
      const foot = new Vector3().lerpVectors(root, tip, 0.8), h = foot.y - 1.2; this.q.setFromAxisAngle(this.up, Math.atan2(root.z - tip.z, tip.x - root.x)); this.m.compose(new Vector3(foot.x, h / 2, foot.z), this.q, new Vector3(1, h, 1)); this.parts.leg.setMatrixAt(i, this.m);
    });
    for (const m of Object.values(this.parts)) m.instanceMatrix.needsUpdate = true;
  }
}
const last = new Map<string, { back: number; side: number; sill: number }>();
