// San Francisco's buildings: the ring of terminals and its piers, the great hall under its winged roof, the garage
// in the middle, the people mover's beams and the flared tower. Raised from mapped outlines, like San Diego's.
import { Mesh, Vector3 } from 'three';
import { type P2, lerp } from '../sim/geom.ts';
import { type Step, bars, facade, lid, skin, sweep } from './facade.ts';
import { type Block, block } from './rig.ts';
import { SHAPES, type Shape, TOWER } from './site.ts';
import { Builder, type RGB, outset } from './solids.ts';
import { eaves, inside, machinery } from './terminals.ts';

const WHITE: RGB = [0.7, 0.7, 0.68], CONCRETE: RGB = [0.47, 0.455, 0.42], STONE: RGB = [0.5, 0.44, 0.36], PALE: RGB = [0.62, 0.61, 0.58], GREY: RGB = [0.3, 0.31, 0.32], METAL: RGB = [0.52, 0.54, 0.55], DARK: RGB = [0.03, 0.035, 0.04], SHELL: RGB = [0.5, 0.55, 0.61];
const HALL = 'International Terminal Main Hall', DIAGONAL = Math.PI / 4;
/** The hall's roof: its middle, half its length and half its depth, lying at 45° to the runways. */
const ROOF = { x: 990, z: 1124, long: 116, deep: 64, eaves: 24 };
const GARAGE_TOP = 13.5, BEAM = 16.4;

const topOf = (s: Shape): number => (s.name === HALL ? 19 : s.name.startsWith('International') ? 16.4 : s.name === 'Executive Terminal' ? 9 : s.kind === 'hangar' ? 22 : s.name.includes('Terminal 1') ? 15.6 : s.name === 'Terminal 2' ? 14.8 : s.name === 'Terminal 3' ? 14 : 11);
const solid = SHAPES.filter((s) => s.kind === 'terminal' || s.kind === 'hangar' || s.kind === 'garage');
const at = (s: number, t: number): P2 => { const c = Math.cos(DIAGONAL), n = Math.sin(DIAGONAL); return [ROOF.x + s * c + t * n, ROOF.z + s * n - t * c]; };
const roofBox = (more = 0): P2[] => [at(-ROOF.long - more, -ROOF.deep - more), at(ROOF.long + more, -ROOF.deep - more), at(ROOF.long + more, ROOF.deep + more), at(-ROOF.long - more, ROOF.deep + more)];
export const sfoSolids = (): Block[] => [...solid.map((s) => block(s.p, (s.kind === 'garage' ? GARAGE_TOP : topOf(s)) + 1.5)), block(roofBox(-6), ROOF.eaves + 14)];

function concourse(b: Builder, s: Shape, i: number): void {
  const top = topOf(s), old = s.name === 'Terminal 3', new1 = s.name.includes('Terminal 1'), intl = s.name.startsWith('International'), wall = old ? STONE : new1 || intl ? WHITE : PALE, floor = 4.9, glass = intl ? 13.4 : new1 ? 12.6 : old ? 9.6 : 11.4;
  const steps: Step[] = [{ out: 0, y: 4.4, skin: 'base', colour: CONCRETE }, { out: 0.4, y: 4.4, skin: 'plain', colour: wall }, { out: 0.4, y: floor, skin: 'plain', colour: wall }, { out: 0, y: floor, skin: 'plain', colour: wall }];
  if (old) steps.push({ out: 0, y: 5.9, skin: 'panel', colour: wall });
  steps.push({ out: 0, y: glass, skin: 'hall', colour: wall }, { out: 0, y: top, skin: 'panel', colour: wall }); sweep(b, s.p, [0, 0], steps, floor);
  if (new1) bars(b, s.p, 4.56, 0.35, floor, glass, 0.14, 0.7, [0.66, 0.67, 0.67]); else if (intl) bars(b, s.p, 9.12, 0.45, 0, top, 0.5, 0.9, PALE); else if (old) bars(b, s.p, 7.6, 0.3, 4.9, top, 0.7, 0.7, STONE);
  eaves(b, s.p, top, new1 ? 2.2 : intl ? 1.8 : 0.8, WHITE, WHITE, floor);
  machinery(b, s.p, top + 0.5, i * 17 + 41, s.p.length > 100 ? 700 : 80);
}

/** Three lens-shaped trusses side by side, each bowed above and below, the middle one the widest: the roof seen from the road. */
function hall(b: Builder, s: Shape): void {
  sweep(b, s.p, [0, 0], [{ out: 0, y: 5.6, skin: 'base', colour: CONCRETE }, { out: 0.8, y: 5.6, skin: 'plain', colour: WHITE }, { out: 0.8, y: 6.4, skin: 'plain', colour: WHITE }, { out: 0, y: 6.4, skin: 'plain', colour: WHITE }, { out: 0, y: 17, skin: 'lobby', colour: WHITE }, { out: 0, y: topOf(s), skin: 'panel', colour: WHITE }], 5.6);
  eaves(b, s.p, topOf(s), 1.2, WHITE, WHITE, 6); machinery(b, s.p, topOf(s) + 0.5, 77, 60, [roofBox(2)]);
  const { long, deep } = ROOF, box = roofBox(-9); sweep(b, box, [0, topOf(s)], [{ out: 0, y: ROOF.eaves + 6.5, skin: 'lobby', colour: WHITE }], topOf(s)); bars(b, box, 4.8, 0.3, topOf(s), ROOF.eaves + 6, 0.2, 0.7, METAL);
  const PARTS: readonly (readonly [number, number, number])[] = [[-long, -long * 0.43, 0], [-long * 0.43, long * 0.43, 1], [long * 0.43, long, 0]], n = 16; b.tag = skin('plain');
  for (const [s0, s1, mid] of PARTS) {
    const rise = mid ? 9.5 : 5.5, dip = mid ? 2.2 : 1.4, up = (k: number) => ROOF.eaves + 7 + rise * Math.sin(Math.PI * k), low = (k: number) => ROOF.eaves + 7 - dip * Math.sin(Math.PI * k) - 0.5;
    for (let i = 0; i < n; i++) {
      const k0 = i / n, k1 = (i + 1) / n, a = lerp(s0, s1, k0), c = lerp(s0, s1, k1), put = (q: number, t: number, y: number) => { const [x, z] = at(q, t); return new Vector3(x, y, z); };
      for (const [f, under] of [[up, false], [low, true]] as const) {
        const p0 = put(a, -deep, f(k0)), p1 = put(c, -deep, f(k1)), p2 = put(c, deep, f(k1)), p3 = put(a, deep, f(k0)), slope = Math.atan2(f(k1) - f(k0), c - a), [ux, uz] = [Math.cos(DIAGONAL), Math.sin(DIAGONAL)], sign = under ? -1 : 1;
        const m = new Vector3(-Math.sin(slope) * ux * sign, Math.cos(slope) * sign, -Math.sin(slope) * uz * sign); if (under) b.quad(p3, p2, p1, p0, m, [0.55, 0.55, 0.53], [0, 0, 0, 0, 0, 0, 0, 0]); else b.quad(p0, p1, p2, p3, m, [0.6, 0.61, 0.6], [0, 0, 0, 0, 0, 0, 0, 0]);
      }
      for (const t of [-deep, deep]) { // the lens end-on: glass between its two chords
        const w = Math.sign(t), m = new Vector3(Math.sin(DIAGONAL) * w, 0, -Math.cos(DIAGONAL) * w), q = [put(a, t, low(k0)), put(a, t, up(k0)), put(c, t, up(k1)), put(c, t, low(k1))] as const;
        if (w < 0) b.quad(q[3], q[2], q[1], q[0], m, [0.16, 0.19, 0.2], [0, 0, 0, 0, 0, 0, 0, 0]); else b.quad(q[0], q[1], q[2], q[3], m, [0.16, 0.19, 0.2], [0, 0, 0, 0, 0, 0, 0, 0]);
      }
      for (const t of [-deep - 0.3, deep + 0.3]) { const [x, z] = at(a, t); b.box(x, low(k0), z, 0.35, Math.max(0.4, up(k0) - low(k0)), 0.35, WHITE, DIAGONAL); }
    }
    for (const t of [-deep - 6, deep + 6]) for (const q of [s0 + 2, s1 - 2]) { const [x, z] = at(q * 0.98, t * 0.95); b.tube(x, topOf(s) - 4, z, 0.6, ROOF.eaves + 7 - topOf(s) + 4, WHITE, 0.45, 10); }
  }
}

/** Lamp posts on the garage roof. */
export const garageLamps = (): P2[] => { const g = SHAPES.find((s) => s.kind === 'garage'); if (!g) return []; const o = outset(g.p, -8), xs = g.p.map((p) => p[0]), zs = g.p.map((p) => p[1]), out: P2[] = []; for (let z = Math.min(...zs) + 24; z < Math.max(...zs) - 10; z += 34) for (let x = Math.min(...xs) + 20; x < Math.max(...xs) - 10; x += 36) if (inside(x, z, o)) out.push([x, z]); return out; };
export const GARAGE_LAMP = GARAGE_TOP + 7;
function garage(b: Builder, s: Shape): void {
  sweep(b, s.p, [0, 0], [{ out: 0, y: GARAGE_TOP + 1.1, skin: 'deck', colour: [0.5, 0.48, 0.44] }, { out: -0.3, y: GARAGE_TOP + 1.1, skin: 'plain', colour: CONCRETE }, { out: -0.3, y: GARAGE_TOP, skin: 'plain', colour: CONCRETE }], 0);
  lid(b, outset(s.p, -0.3), GARAGE_TOP, [0.27, 0.265, 0.25], 'park');
  b.tag = skin('plain'); for (const [x, z] of garageLamps()) { b.tube(x, GARAGE_TOP, z, 0.3, 0.7, CONCRETE, 0.3, 8); b.tube(x, GARAGE_TOP + 0.7, z, 0.1, 6.4, GREY, 0.07, 6); b.box(x, GARAGE_TOP + 7.1, z, 2.4, 0.12, 0.4, GREY); }
}
/** Rows of bays on the garage roof: x, z and how far each row runs. */
export function roofRows(): { x: number; z: number; y: number; bays: number; rows: number; pitch: number; row: number; full: number }[] {
  const g = SHAPES.find((s) => s.kind === 'garage'); if (!g) return []; const o = outset(g.p, -4), xs = o.map((p) => p[0]), zs = o.map((p) => p[1]), out = [];
  for (let z = Math.min(...zs) + 7; z < Math.max(...zs) - 5; z += 17) { let from = NaN; for (let x = Math.min(...xs); x <= Math.max(...xs) + 3; x += 2.7) { const on = [-5, 5].every((d) => inside(x, z + d, o)); if (on && Number.isNaN(from)) from = x; if (!on && !Number.isNaN(from)) { if (x - from > 14) out.push({ x: from, z, y: GARAGE_TOP, bays: Math.floor((x - from) / 2.7), rows: 1, pitch: 2.7, row: 17, full: 0.7 }); from = NaN; } } }
  return out;
}

/** The people mover: a concrete beam on single columns, high enough to pass over the garage. */
function beams(b: Builder): void {
  b.tag = skin('plain'); const solidAt = (x: number, z: number) => solid.some((s) => inside(x, z, s.p));
  for (const s of SHAPES) if (s.kind === 'beam' && s.p.length > 6 && s.p.some(([x]) => x > -300)) {
    let left = 12;
    for (let i = 1; i < s.p.length; i++) {
      const a = s.p[i - 1]!, c = s.p[i]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.1) continue; const h = Math.atan2(c[1] - a[1], c[0] - a[0]), x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2; if (x < -300) continue;
      b.box(x, BEAM - 1.5, z, L + 0.3, 1.3, 1.1, PALE, h); b.box(x, BEAM - 0.2, z, L + 0.4, 0.3, 3.4, CONCRETE, h); for (const t of [-1.6, 1.6]) b.box(x - Math.sin(h) * t, BEAM + 0.1, z + Math.cos(h) * t, L + 0.4, 0.5, 0.12, PALE, h);
      for (; left < L; left += 30) { const px = a[0] + ((c[0] - a[0]) * left) / L, pz = a[1] + ((c[1] - a[1]) * left) / L; if (!solidAt(px, pz)) b.tube(px, 0, pz, 0.85, BEAM - 1.5, CONCRETE, 0.75, 10); }
      left -= L;
    }
  }
}

const PROFILE: readonly (readonly [number, number])[] = [[0, 6.2], [15, 5.6], [24, 5.35], [30, 5.25], [36, 5.7], [42, 6.7], [48, 8.3], [54, 10.2], [58, 11.5], [60.6, 12]];
/** A torch: slim at the waist, flaring to the rim, with the glass cab standing in it. */
function tower(look: Mesh['material']): Mesh {
  const c = new Builder(), ring = (r: number, x: number = TOWER.x - 0.4, z: number = TOWER.z, n = 28): P2[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI), z + r * Math.sin((i / n) * 2 * Math.PI)]);
  sweep(c, ring(1), [PROFILE[0]![1] - 1, 0], PROFILE.slice(1).map(([y, r]): Step => ({ out: r - 1, y, skin: 'panel', colour: SHELL })), 0);
  sweep(c, ring(1), [11, 60.6], [{ out: 10.4, y: 60.6, skin: 'plain', colour: WHITE }, { out: 9.6, y: 59, skin: 'plain', colour: GREY }], 0); lid(c, ring(10.8), 59.2, [0.36, 0.36, 0.35]);
  c.tag = skin('plain'); // the lit slot up the side that faces the roads, and small slits on the other
  for (let i = 0; i < 9; i++) for (const [a, w] of [[2.5, 1.3], [-0.6, 0.5]] as const) { const y = 26 + i * 3.4, r = PROFILE.reduce((o, [h, q], k) => { const [g, p] = PROFILE[Math.max(0, k - 1)]!; return y > g && y <= h ? lerp(p, q, (y - g) / (h - g)) : o; }, 6); c.box(TOWER.x - 0.4 + r * 0.985 * Math.cos(a), y, TOWER.z + r * 0.985 * Math.sin(a), 0.5, 2.5, w, DARK, a); }
  sweep(c, ring(1), [3.6, 59.2], [{ out: 3.6, y: 61.9, skin: 'panel', colour: WHITE }, { out: 5.1, y: 61.9, skin: 'plain', colour: WHITE }, { out: 5.1, y: 62.7, skin: 'plain', colour: WHITE }, { out: 6, y: 66.6, skin: 'cab', colour: WHITE }], 61.9);
  bars(c, ring(6.6), 2.8, 0.05, 62.7, 66.5, 0.12, 0.2, WHITE); eaves(c, ring(6.9), 66.5, 0.9, WHITE, WHITE, 0);
  c.tag = skin('plain'); c.tube(TOWER.x, 67.2, TOWER.z, 1.1, 1.3, WHITE, 0.6, 12);
  for (const [a, d, top] of [[0.3, 3.5, 4.4], [1.7, 4.5, 3.2], [2.9, 3, 4], [4.4, 5, 2.4], [5.6, 2, 3.6]] as const) c.tube(TOWER.x + d * Math.cos(a), 67, TOWER.z + d * Math.sin(a), 0.08, top, GREY, 0.05, 5);
  return new Mesh(c.build(), look);
}

export function sfoTerminals(): { mesh: Mesh; tower: Mesh } {
  const b = new Builder(), look = facade();
  SHAPES.forEach((s, i) => {
    if (s.name === HALL) hall(b, s); else if (s.kind === 'terminal') concourse(b, s, i); else if (s.kind === 'garage') garage(b, s);
    else if (s.kind === 'hangar') { sweep(b, s.p, [0, 0], [{ out: 0, y: topOf(s), skin: 'hangar', colour: PALE }], 0); eaves(b, s.p, topOf(s), 0.5, WHITE, WHITE, 0); }
  });
  beams(b);
  const mesh = new Mesh(b.build(), look), t = tower(look); for (const m of [mesh, t]) m.castShadow = m.receiveShadow = true;
  return { mesh, tower: t };
}
