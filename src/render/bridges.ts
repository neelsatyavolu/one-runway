// The jet bridges: a fixed walkway off the wall, a round hub, two tunnels that slide inside each other,
// and a cab on a wheeled lift that meets the plane's front door.
import { isHeavy } from '../sim/aircraft.ts';
import { type BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { type P2, clamp, lerp, pointToSegment } from '../sim/geom.ts';
import { CLOSED, STANDS, type Stand, airline } from '../sim/network.ts';
import { STORED } from './stored.ts';
import { CELL, PLAIN_BELOW, coarse } from './coarse.ts';
import type { Sight } from './scatter.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { patch } from './shared.ts';
import { ATL, SURVEYED } from './site.ts';
import { Builder, type RGB } from './solids.ts';
import { TERMINALS } from './terminals.ts';

/** Every gate with a plane at it now and then: the game's own, and those where one of the scenery's stands. */
type Gate = Pick<Stand, 'id' | 'stop' | 'heading'>;
const AT: Readonly<Record<string, Gate>> = { ...Object.fromEntries(CLOSED.filter((s) => STORED.some((p) => p.stand === s.id)).map((s) => [s.id, s])), ...STANDS };
interface Door { back: number; side: number; sill: number }
/** `spare` ones belong to no gate of ours, and stay where they were surveyed. */
interface Bridge { stand: string; aft: boolean; wall: P2; root: P2; rest: P2; floor: number; out: number; door: Door; spare?: { sill: number; face: number }; teal?: boolean }
/** The hubs, from the survey: tools/flightline/structures.py. */
interface Surveyed { gate: string; hub: [number, number, number]; cab: [number, number, number]; face: number; teal?: 1 }
const REAL: readonly Surveyed[] = SURVEYED ? (await (ATL ? import('../../data/katl/bridges.json', { with: { type: 'json' } }) : import('../../data/ksfo/bridges.json', { with: { type: 'json' } }))).default as unknown as Surveyed[] : [];
const FLOOR = 4.6, SHELL: RGB = [0.62, 0.62, 0.6], DARK: RGB = [0.05, 0.053, 0.058], STEEL: RGB = [0.3, 0.31, 0.32], YELLOW: RGB = [0.75, 0.48, 0.05], TEAL: RGB = [0.16, 0.26, 0.31];
const PALE = new Color(1, 1, 1), BLUISH = new Color(0, 1, 1); // which coat a bridge's walls have: not a colour to multiply by
/** Metres from the nose gear back to the front door, and the door sill's height, by size. */
const doorOf = (p: Plane, aft: boolean): Door => {
  if (aft && p.type.wake !== 'super') return { back: 14.5, side: 2.95, sill: 4.6 };
  if (p.type.wake === 'super') return aft ? { back: 15, side: 3.6, sill: 4.7 } : { back: 4.6, side: 3.3, sill: 4.7 };
  const big = isHeavy(p.type.wake), small = p.type.id === 'e75l' || p.type.id.startsWith('bcs');
  return { back: big ? 3.5 : small ? 0.6 : 0.9, side: big ? 2.9 : small ? 1.5 : 1.95, sill: big ? 4.6 : small ? 2.6 : 3.1 };
};

const START: Door = { back: 0.9, side: 1.95, sill: 3.1 };
const nearestWall = (want: P2, within: number): P2 | null => {
  let wall: P2 | null = null, near = within;
  for (const t of TERMINALS) for (let i = 0; i < t.p.length; i++) {
    const a = t.p[i]!, b = t.p[(i + 1) % t.p.length]!, far = pointToSegment(want, a, b); if (far >= near) continue;
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, k = clamp(((want[0] - a[0]) * (b[0] - a[0]) + (want[1] - a[1]) * (b[1] - a[1])) / (L2 || 1), 0, 1);
    near = far; wall = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  }
  return wall;
};
/** Where the front door comes to rest at a stand, or the second one of a big jet. */
const doorAt = (s: Gate, aft: boolean): P2 => { const c = Math.cos(s.heading), n = Math.sin(s.heading), back = aft ? 14.5 : 1.5, side = 5; return [s.stop[0] - c * back + n * side, s.stop[1] - n * back - c * side]; };
/** The surveyed hubs: up to two serve each gate of ours, the one further forward the front door. */
function surveyed(): Bridge[] {
  const out: Bridge[] = [], used = new Map<string, Surveyed[]>(), far = (r: Surveyed, s: Gate) => Math.hypot(r.hub[0] - s.stop[0], r.hub[2] - s.stop[1]);
  for (const r of REAL) { const s = AT[r.gate]; if (s && far(r, s) < 48) used.set(r.gate, [...(used.get(r.gate) ?? []), r]); }
  for (const r of REAL) {
    const root: P2 = [r.hub[0], r.hub[2]], floor = clamp(r.hub[1], 3.2, 6.5), wall = nearestWall(root, 40) ?? root, s = AT[r.gate], ahead = (q: Surveyed) => q.cab[0] * Math.cos(s!.heading) + q.cab[2] * Math.sin(s!.heading);
    const place = s ? [...(used.get(r.gate) ?? [])].sort((a, b) => ahead(b) - ahead(a)).indexOf(r) : -1;
    if (!s || place < 0 || place > 1) { out.push({ stand: '', aft: false, wall, root, rest: [r.cab[0], r.cab[2]], floor, out: 0, door: START, teal: !!r.teal, spare: { sill: clamp(r.cab[1], 2.4, 5), face: r.face } }); continue; }
    // drawn in, a tunnel is still some ten metres long
    const to = doorAt(s, place === 1), L = Math.hypot(to[0] - root[0], to[1] - root[1]) || 1, k = clamp(L - 9, 9, 16) / L;
    out.push({ stand: s.id, aft: place === 1, wall, root, rest: [lerp(root[0], to[0], k), lerp(root[1], to[1], k)], floor, out: STORED.some((p) => p.stand === s.id && (place === 0 || isHeavy(p.type.wake))) ? 1 : 0, door: START, teal: !!r.teal });
  }
  return out;
}
/** Finds the nearest wall to each stand and sets its hub a little off it, clear of the wing. */
function plan(): Bridge[] {
  const out = surveyed(), have = new Set(out.map((k) => k.stand));
  for (const s of Object.values(STANDS)) for (const aft of s.span > 70 ? [false, true] : [false]) { // an A380 is met at two doors
    if (!airline(s) || have.has(s.id)) continue;
    const d: P2 = [Math.cos(s.heading), Math.sin(s.heading)], left: P2 = [d[1], -d[0]], side = aft ? 31 : 21, want: P2 = [s.stop[0] + d[0] * 6 + left[0] * side, s.stop[1] + d[1] * 6 + left[1] * side], rest = aft ? [-7, 24] as const : [-1, 12.5] as const;
    const wall = nearestWall(want, 60); if (!wall) continue;
    const L = Math.hypot(want[0] - wall[0], want[1] - wall[1]) || 1, off = Math.min(L * 0.5, 7);
    out.push({ stand: s.id, aft, wall, root: [wall[0] + ((want[0] - wall[0]) / L) * off, wall[1] + ((want[1] - wall[1]) / L) * off], rest: [s.stop[0] + d[0] * rest[0] + left[0] * rest[1], s.stop[1] + d[1] * rest[0] + left[1] * rest[1]], floor: FLOOR, out: 0, door: START });
  }
  return out;
}

const COAT = /* glsl */ `
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = instanceColor.r < .5 && color.r > .6 && color.g > .612 && color.g < .7 ? vec3(${TEAL.join(', ')}) : color.rgb;
#endif
`;
const TINT = /* glsl */ `
  // ribbed sheet walls with a window band, streaked under the roof edge
  if (abs(vWorldN.y) < .5 && (vColor.r > .5 || vColor.b > vColor.r * 1.5 && vColor.b > .2)) { vec2 t = normalize(vec2(vWorldN.z, -vWorldN.x) + 1e-4); float u = dot(vWorld.xz, t);
    diffuseColor.rgb *= 1. - .2 * stripe(u, .42, 0., .1); diffuseColor.rgb *= .84 + .2 * texture2D(uNoise, vec2(u / 5., vWorld.y / 30.)).b; }
  else if (vWorldN.y > .5) diffuseColor.rgb *= .8 + .25 * texture2D(uNoise, vWorld.xz / 9.).b;
`;
/** A tunnel one metre long, its middle at the origin: shell, roof rails, floor beams, a strip of windows. */
function tunnel(high: number, wide: number, glass: boolean): BufferGeometry {
  const b = new Builder(), y = -high / 2; b.box(0, y, 0, 1, high, wide, SHELL);
  for (const s of [-1, 1]) { b.box(0, y - 0.22, s * (wide / 2 - 0.12), 1, 0.3, 0.24, STEEL); b.box(0, high / 2, s * (wide / 2 - 0.1), 1, 0.12, 0.2, STEEL); if (glass) b.box(0, y + high * 0.45, s * (wide / 2 + 0.005), 1, 0.7, 0.03, DARK); }
  b.box(0, y - 0.03, 0, 1, 0.06, wide - 0.1, [0.13, 0.135, 0.14]); // the underside, in its own shade
  for (const e of [-0.485, 0.485]) { b.box(e, y - 0.12, 0, 0.022, high + 0.3, wide + 0.26, STEEL); b.box(e * 0.95, y - 0.06, 0, 0.012, high + 0.18, wide + 0.14, DARK); } // the collars where one section slides in the next
  if (glass && high > 2.8) { b.box(0, y - 0.2, wide / 2 + 0.16, 0.96, 0.08, 0.1, STEEL); const n = 56, sag = (i: number) => y - 0.2 - 0.6 * Math.abs(Math.sin((i / n) * Math.PI * 7)); for (let i = 0; i < n; i++) { const a = sag(i), c = sag(i + 1); b.box((i + 0.5) / n * 0.94 - 0.47, Math.min(a, c), wide / 2 + 0.16, 0.95 / n, Math.abs(a - c) + 0.05, 0.05, [0.03, 0.03, 0.035]); } } // cable hanging in loops from its rail
  return b.build();
}
/** Faces the plane's nose along +x; the plane is on the +z side. */
function cab(): BufferGeometry {
  const b = new Builder(), y = -1.6;
  b.tube(0, y, 0, 2.05, 3.1, SHELL, 2.05, 14); b.tube(0, y + 1.25, 0, 2.08, 0.95, DARK, 2.08, 14); b.tube(0, y + 3.1, 0, 2.2, 0.16, STEEL, 2.1, 14); b.tube(0, y - 0.25, 0, 2.15, 0.25, STEEL, 2.15, 14);
  for (let i = 0; i < 4; i++) b.box(0, y - 0.05 - i * 0.03, 1.45 + i * 0.26, 2.9 + i * 0.1, 3.05 + i * 0.06, 0.2, i % 2 ? DARK : [0.09, 0.095, 0.1]);
  b.box(0, y - 0.2, 1.95, 2.8, 0.14, 0.9, YELLOW); b.box(1.5, y + 3.25, 0, 0.3, 0.3, 0.3, [0.9, 0.4, 0.02]);
  return b.build();
}
/** Wheels under the lift, at ground level. */
function bogie(): BufferGeometry {
  const b = new Builder(); b.box(0, 0.45, 0, 1.1, 0.5, 3.6, STEEL); b.box(0, 0.95, 0, 0.6, 0.35, 4.2, YELLOW);
  for (const z of [-1.5, -1.05, 1.05, 1.5]) b.wheel(0, z, 0.5, 0.32);
  return b.build();
}
/** Two posts and their inner rams, one metre tall. */
function posts(): BufferGeometry { const b = new Builder(); for (const s of [-1, 1]) { b.box(0, 0, s * 1.95, 0.5, 1, 0.42, STEEL); b.box(0.02, 0, s * 1.95, 0.32, 1.15, 0.28, [0.6, 0.61, 0.62]); } return b.build(); }
/** The crew's stair, one metre tall, falling away along -x. */
function stair(): BufferGeometry {
  const b = new Builder(), n = 12;
  for (let i = 0; i < n; i++) b.box(-0.4 - i * 0.34, 1 - (i + 1) / (n + 1), 0, 0.34, 0.02, 0.95, STEEL);
  for (const s of [-0.5, 0.5]) for (let i = 0; i < n; i++) { b.box(-0.4 - i * 0.34, 1 - (i + 1.4) / (n + 1), s, 0.36, 0.07, 0.05, STEEL); if (i % 2 === 0) b.box(-0.4 - i * 0.34, 1 - (i + 1) / (n + 1), s, 0.05, 0.3, 0.05, YELLOW); b.box(-0.4 - i * 0.34, 1.28 - (i + 1) / (n + 1), s, 0.36, 0.05, 0.05, YELLOW); }
  b.box(0.1, 0.97, 0, 0.9, 0.03, 1, STEEL);
  return b.build();
}
/** Every gate's number on one picture, and a plate for each showing its own. */
function signs(list: readonly Bridge[]): Mesh {
  const n = list.length > 100 ? 12 : list.length > 64 ? 10 : 8, size = 128, canvas = document.createElement('canvas'); canvas.width = canvas.height = n * size;
  const c = canvas.getContext('2d')!; c.fillStyle = '#10201f'; c.fillRect(0, 0, n * size, n * size); c.fillStyle = '#ffd24a'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const b = new Builder();
  list.forEach((k, i) => {
    if (k.spare || k.aft) return;
    const id = /^[A-Z]\d/.test(k.stand) ? k.stand : k.stand.replace(/\D/g, '') || k.stand, u = i % n, v = Math.floor(i / n); c.font = `600 ${id.length > 2 ? 60 : 78}px Barlow, Arial, sans-serif`; c.fillText(id, (u + 0.5) * size, (v + 0.54) * size);
    const s = AT[k.stand]!, h = s.heading, along = new Vector3(-Math.sin(h), 0, Math.cos(h)), n2 = new Vector3(-Math.cos(h), 0, -Math.sin(h));
    const mid = new Vector3(k.root[0], k.floor + 5.3, k.root[1]).addScaledVector(n2, 0.4), up = new Vector3(0, 1, 0), at = (a: number, y: number) => mid.clone().addScaledVector(along, a).addScaledVector(up, y);
    const g = [u / n, 1 - (v + 1) / n, u / n, 1 - v / n, (u + 1) / n, 1 - v / n, (u + 1) / n, 1 - (v + 1) / n];
    b.quad(at(-1.1, -1.1), at(-1.1, 1.1), at(1.1, 1.1), at(1.1, -1.1), n2, [1, 1, 1], g);
  });
  const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return new Mesh(b.build(), patch(new MeshStandardMaterial({ map: t, side: 2, roughness: 0.5 }), { key: 'gate-signs', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uDark * 1.1;' }));
}

/** Metres from its root to the far end, stretched out. */
const REACH = 38; // what `Sight` calls tall: its ball is 0.6 of that, plus 2 m. The swing to the side of the stop, and the cab
type Part = 'hub' | 'near' | 'far' | 'cab' | 'posts' | 'bogie' | 'stair';
function paintAs(of: Record<Part, InstancedMesh>, i: number, coat: Color): void {
  if (of.hub.instanceColor!.getX(i) === coat.r) return;
  for (const m of Object.values(of)) { m.setColorAt(i, coat); m.instanceColor!.needsUpdate = true; }
}
export class JetBridges {
  readonly group = new Group();
  private readonly list = plan(); private readonly parts: Record<Part, InstancedMesh>; private readonly sets: { below: number; of: Record<Part, InstancedMesh>; n: number }[];
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly tilt = new Quaternion(); private readonly one = new Vector3(1, 1, 1); private readonly up = new Vector3(0, 1, 0); private readonly ahead = new Vector3(0, 0, 1);

  constructor() {
    const m = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { key: 'bridge', vertex: COAT, color: TINT, emissive: 'totalEmissiveRadiance += vec3(1., .85, .6) * uDark * (vColor.r < .06 && vWorld.y > 3. && vColor.b > .055 ? .4 : .02);' });
    const make = (g: BufferGeometry) => { const i = new InstancedMesh(g, m, this.list.length); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.instanceMatrix.setUsage(DynamicDrawUsage); for (let n = 0; n < this.list.length; n++) i.setColorAt(n, PALE); this.group.add(i); return i; };
    const hub = new Builder(); hub.tube(0, -1.6, 0, 2.3, 3.3, SHELL, 2.3, 18); hub.tube(0, 1.7, 0, 2.5, 0.2, STEEL, 2.4, 18); hub.tube(0, -1.95, 0, 2.4, 0.35, STEEL, 2.4, 18);
    this.parts = { hub: make(hub.build()), near: make(tunnel(2.95, 3.05, true)), far: make(tunnel(2.55, 2.6, true)), cab: make(cab()), posts: make(posts()), bogie: make(bogie()), stair: make(stair()) };
    // from far off, the same with every corner under a pixel gone; drawn long and tall first, as they will stand
    const LONG: Partial<Record<Part, [number, number]>> = { near: [14, 1], far: [14, 1], posts: [1, 3], stair: [1, 4] };
    const plainer = (cell: number) => Object.fromEntries((Object.keys(this.parts) as Part[]).map((k) => { const [x, y] = LONG[k] ?? [1, 1]; return [k, make(coarse(this.parts[k].geometry.clone().scale(x, y, 1), cell).scale(1 / x, 1 / y, 1))]; })) as unknown as Record<Part, InstancedMesh>;
    this.sets = [{ below: (PLAIN_BELOW * CELL) / 1.8, of: plainer(1.8), n: 0 }, { below: (PLAIN_BELOW * CELL) / 0.9, of: plainer(0.9), n: 0 }, { below: PLAIN_BELOW, of: plainer(CELL), n: 0 }, { below: Infinity, of: this.parts, n: 0 }];
    const f = new Builder();
    for (const k of this.list) {
      const FLOOR = k.floor, facing = k.spare ? k.spare.face : AT[k.stand]!.heading;
      const dx = k.root[0] - k.wall[0], dz = k.root[1] - k.wall[1], L = Math.hypot(dx, dz), h = Math.atan2(dz, dx), x = k.wall[0] + dx / 2, z = k.wall[1] + dz / 2;
      f.box(x, FLOOR - 0.05, z, L + 0.6, 3, 3, k.teal ? TEAL : SHELL, h); f.box(x, FLOOR + 1.2, z, L, 0.75, 3.06, DARK, h); f.box(x, FLOOR - 0.35, z, L + 0.6, 0.3, 3.1, STEEL, h); f.box(x, FLOOR + 2.95, z, L + 0.6, 0.14, 3.2, STEEL, h);
      f.tube(k.root[0], 0, k.root[1], 0.6, FLOOR - 0.35, STEEL, 0.6, 12); f.tube(k.root[0], 0, k.root[1], 1.1, 0.5, [0.5, 0.49, 0.46], 1, 12);
      f.box(k.root[0], FLOOR + 3.4, k.root[1], 0.2, 0.9, 0.2, STEEL); f.box(k.root[0], FLOOR + 4.1, k.root[1], 0.2, 2.4, 2.4, DARK, facing);
      for (const s of [-1, 1]) { const px = k.root[0] - Math.sin(h) * s * 3.2, pz = k.root[1] + Math.cos(h) * s * 3.2; f.tube(px, 0, pz, 0.16, 1.1, YELLOW, 0.16, 8); }
    }
    const fixed = new Mesh(f.build(), m); fixed.castShadow = fixed.receiveShadow = true; this.group.add(fixed, signs(this.list));
  }
  private bar(mesh: InstancedMesh, i: number, a: Vector3, b: Vector3): void {
    const L = a.distanceTo(b), d = b.clone().sub(a).normalize(); // turn about the vertical, then tilt, so it stays upright
    this.q.setFromAxisAngle(this.up, Math.atan2(-d.z, d.x)).multiply(this.tilt.setFromAxisAngle(this.ahead, Math.asin(d.y)));
    mesh.setMatrixAt(i, this.m.compose(a.clone().add(b).multiplyScalar(0.5), this.q, new Vector3(L, 1, 1)));
  }
  update(world: World, dt: number, sees: Sight, light = false): void {
    const parked = new Map<string, Plane>();
    for (const p of [...world.planes, ...STORED]) if (p.stand && ((p.phase === 'gate' && !(p.due < 1e8 && p.due < world.time + 4)) || (p.phase === 'parked' && world.time - p.since > 12))) parked.set(p.stand, p);
    for (const s of this.sets) s.n = 0;
    for (const k of this.list) { const size = sees.pixels(k.root[0], k.root[1]), s = this.sets.find((l) => size < l.below * (light ? 2.4 : 1))!; if (this.pose(k, s.of, s.n, parked.get(k.stand), dt, sees)) paintAs(s.of, s.n++, k.teal ? BLUISH : PALE); }
    for (const { of, n } of this.sets) for (const m of Object.values(of)) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = n > 0; }
  }
  /** Moves it on, and draws it as number `i` when it is in view. */
  private pose(k: Bridge, P: Record<Part, InstancedMesh>, i: number, p: Plane | undefined, dt: number, sees: Sight): boolean {
    const stop = k.spare ? k.rest : AT[k.stand]!.stop, heading = k.spare ? k.spare.face : AT[k.stand]!.heading, d: P2 = [Math.cos(heading), Math.sin(heading)], at = (x: number, y: number, z: number) => new Vector3(x, y, z);
    const meets = p && (!k.aft || isHeavy(p.type.wake));
    k.out = clamp(k.out + (meets ? dt / 14 : -dt / 10), 0, 1); if (meets) k.door = doorOf(p, k.aft);
    if (!sees((k.root[0] + stop[0]) / 2, (k.root[1] + stop[1]) / 2, REACH + Math.hypot(k.root[0] - stop[0], k.root[1] - stop[1]))) return false;
    const t = k.out * k.out * (3 - 2 * k.out), g = k.door, reach = g.side + 2.35;
    const root = at(k.root[0], k.floor + 1.5, k.root[1]), tip = at(lerp(k.rest[0], stop[0] - d[0] * g.back + d[1] * reach, t), lerp(k.spare ? k.spare.sill + 1.6 : 4.6, g.sill + 1.6, t), lerp(k.rest[1], stop[1] - d[1] * g.back - d[0] * reach, t));
    const L = root.distanceTo(tip), yaw = Math.atan2(root.z - tip.z, tip.x - root.x);
    P.hub.setMatrixAt(i, this.m.compose(root, this.q.identity(), this.one));
    this.bar(P.near, i, root, root.clone().lerp(tip, Math.min(0.62, 14 / L + 0.2))); this.bar(P.far, i, root.clone().lerp(tip, 0.3), tip);
    P.cab.setMatrixAt(i, this.m.compose(tip, this.q.setFromAxisAngle(this.up, -heading), this.one));
    const foot = root.clone().lerp(tip, 0.76), under = foot.y - 1.5; this.q.setFromAxisAngle(this.up, yaw);
    P.posts.setMatrixAt(i, this.m.compose(at(foot.x, 0.9, foot.z), this.q, at(1, under - 0.9 + 1.4, 1))); P.bogie.setMatrixAt(i, this.m.compose(at(foot.x, 0, foot.z), this.q, this.one));
    // the stair hangs on the tunnel's side away from the plane's wing
    const e = root.clone().lerp(tip, 0.93), out = at(Math.sin(yaw), 0, Math.cos(yaw)), far = d[0] * out.x + d[1] * out.z > 0 ? 1 : -1;
    P.stair.setMatrixAt(i, this.m.compose(at(e.x + out.x * far * 1.9, 0, e.z + out.z * far * 1.9), this.q, at(1, tip.y - 1.6, 1))); return true;
  }
}
