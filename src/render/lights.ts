// Every lamp on the airfield and on the planes, as points that stay visible when far smaller than a pixel;
// and the pools of light under the apron masts.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, LinearFilter, Mesh, MeshStandardMaterial, Points, RGBAFormat, type Scene, ShaderMaterial, UnsignedByteType, Vector3, Vector4 } from 'three';
import { paved } from './clear.ts';
import { CONNECTORS, EDGES, LINES, type Line, RUNWAY, STANDS, offLine, onLine, outward } from '../sim/network.ts';
import { SOUTH } from './stored.ts';
import { ATL, RINGS, SFO, SURVEYED, TERMINALS } from './site.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import type { Craft, V3 } from './fleet.ts';
import { along } from './facade.ts';
import { LANDSIDE_LAMPS } from './landside.ts';
import { LAMP_HEIGHT, type StreetLamp } from './streets.ts';
import { patch, shared } from './shared.ts';
import { Builder } from './solids.ts';

type RGB = [number, number, number];
/** flash: 0 steady, 1 beacon, 2 double strobe, 3 slow wig-wag, 4 glide path (white above, red below). */

const VERTEX = /* glsl */ `
attribute vec3 colour; attribute vec4 look; attribute vec3 aim;
uniform float uTime, uPixels, uDark, uRatio, uGap; uniform vec2 uFog; uniform float uHaze;
varying vec3 vColour; varying float vBig;
void main() {
  vec3 toEye = cameraPosition - position; float away = length(toEye); toEye /= away;
  // a little toward the eye, so that a lamp's own housing does not cover its glow
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + toEye * min(.9, away * .1) * step(.75, look.x), 1.);
  float on = 1., t = uTime + look.z * 7.;
  vec3 c = colour;
  if (look.y > 3.5) { float angle = degrees(atan(toEye.y, length(toEye.xz))); c = mix(vec3(6., .3, .15), vec3(5.), smoothstep(look.z - .06, look.z + .06, angle)); }
  else if (look.y > 2.5) on = smoothstep(-.2, .2, sin(t * 3.2));
  else if (look.y > 1.5) { float f = fract(t / 1.15); on = step(f, .05) + step(abs(f - .14), .025); }
  else if (look.y > .5) on = step(fract(t / 1.05), .11);
  if (look.x > 1.4 && dot(aim, aim) < .5) on *= smoothstep(uGap - 14., uGap, distance(position.xz, cameraPosition.xz) + .01); // a mast's lamps go with the mast
  float facing = dot(aim, aim) > .5 ? mix(look.y > .5 || length(colour) > 9. ? 0. : .3, 1., smoothstep(.42, .97, dot(toEye, aim))) : 1.;
  float glare = dot(aim, aim) > .5 ? smoothstep(.9, .995, dot(toEye, aim)) : 0.;
  float light = mix(look.w, 1., uDark) * facing;
  float depth = uFog.x * away * (abs(cameraPosition.y - position.y) > .5 ? uFog.y * abs(exp(-max(cameraPosition.y, 0.) / uFog.y) - exp(-max(position.y, 0.) / uFog.y)) / abs(cameraPosition.y - position.y) : 1.);
  float px = look.x * uPixels / max(1., away);
  float size = clamp(px * (2.2 + 2.6 * glare), mix(1.7, 3.3, uDark) + 4. * glare, 46.);
  vBig = smoothstep(7., 20., size); // near enough to show a glow rather than a point
  // through fog a lamp loses its edge and grows a glow
  float murk = 1. - exp(-depth); size *= 1. + 1.6 * murk;
  gl_PointSize = on * light > .004 ? size * uRatio : 0.;
  vColour = c * on * light * mix(mix(.3, .62, uDark), 1., clamp(px, 0., 1.)) * exp(-depth * .62) * exp(-away * uHaze * .5) * (1. + 1.4 * glare);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vColour; varying float vBig;
void main() {
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
  float edge = 1. - r, point = (1. - smoothstep(.16, .55, r)) + edge * edge * .2, glow = exp(-r * r * 60.) * 1.1 + exp(-r * r * 9.) * .1 * edge;
  gl_FragColor = vec4(vColour * mix(point, glow, vBig), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Masts nearer to the eye than this dissolve, so none stands across a plane being followed. */
export const MAST_GAP = { value: 0 };
const uniforms = { uGap: MAST_GAP, uTime: shared.uTime, uDark: shared.uDark, uFog: shared.uFog, uHaze: shared.uHaze, uPixels: { value: 1000 }, uRatio: { value: 1 } };

class Lamps {
  readonly points: Points; private readonly a: BufferAttribute[]; private n = 0; private readonly most: number;
  constructor(most: number) {
    this.most = most;
    const g = new BufferGeometry(); this.a = [3, 3, 4, 3].map((k) => new BufferAttribute(new Float32Array(most * k), k).setUsage(DynamicDrawUsage));
    ['position', 'colour', 'look', 'aim'].forEach((name, i) => g.setAttribute(name, this.a[i]!));
    this.points = new Points(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    this.points.frustumCulled = false; this.points.renderOrder = 20;
  }
  begin(): void { this.n = 0; }
  put(at: Vector3 | V3, colour: RGB, size: number, flash = 0, phase = 0, aim?: Vector3 | V3, day = 0.12): void {
    if (this.n >= this.most) return; const i = this.n++, v = (p: Vector3 | V3): V3 => (Array.isArray(p) ? p : [p.x, p.y, p.z]), [p, c, l, d] = this.a as [BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute];
    p.setXYZ(i, ...v(at)); c.setXYZ(i, ...colour); l.setXYZW(i, size, flash, phase, day); d.setXYZ(i, ...(aim ? v(aim) : [0, 0, 0] as V3));
  }
  end(): void { (this.points.geometry as BufferGeometry).setDrawRange(0, this.n); for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}

const WHITE: RGB = [3.4, 3.2, 2.8], AMBER: RGB = [4.4, 2.4, 0.4], GREEN: RGB = [0.3, 4.2, 1.2], RED: RGB = [4.8, 0.25, 0.12], BLUE: RGB = [0.03, 0.2, 3.4], LEAD: RGB = [0.02, 2.1, 0.42];
/** Metres between the green lamps along a taxiway. */
const TAXI_GAP = 18;
/** Mast places: x, z, height. */
export const MASTS: readonly V3[] = SURVEYED ? (await (ATL ? import('../../data/katl/masts.json', { with: { type: 'json' } }) : import('../../data/ksfo/masts.json', { with: { type: 'json' } }))).default as unknown as readonly V3[] : [
  ...[895, 1010, 1130, 1250, 1370, 1490, 1600].map((x): V3 => [x, 24, 268]), ...[1368, 1450, 1540].map((x): V3 => [x, 24, 376]),
  [71, 26, 250], [149, 26, 264], [341, 26, 247], [430, 26, 285], [498, 26, 296], [45, 26, 383], [6, 26, 514], [160, 26, 430], [625, 26, 250], [600, 26, 410],
  [1641, 22, -556], [1781, 22, -392], [1180, 22, -190], [1552, 22, -231], [1673, 22, -231], [2430, 20, -262], [2290, 20, -255],
];

/** Where blue lamps belong: beside taxiways, not runways, and not along the ramps. */
/** Atlanta's other three runways, which the game leaves to the tower's south side, are lit like its own. */
const far = (low: string, high: string, x0: number, x1: number, z: number): Line => ({ id: `${low}/${high}`, low, high, origin: [x0, z], u: [1, 0], length: x1 - x0, width: 46, thresholds: { [low]: 0, [high]: x1 - x0 }, glide: {} });
const LIT: readonly Line[] = ATL ? [...LINES, far('09L', '27R', -830, 2944, 1645), far('09R', '27L', -829, 1910, 1964.5), far('10', '28', -816, 1918, 3244)] : LINES;
const taxiEdge = (x: number, z: number): boolean => (SURVEYED ? LIT.every((l) => { const [s, t] = onLine(l, x, z); return Math.abs(t) > 36 || s < -62 || s > l.length + 62; }) && (ATL ? !(z > 545 && x < 1540) && !(z > 520 && x > 1660) && !(z < -190 && x > 700 && x < 2000) && z > -230 && (z < 1500 || !(z > 2060 && z < 3130) && z < 3420) : !(z > 395 && x < 1712) && !(z < -205 && x < 1690)) : Math.abs(z) > 36 && z > -215 && z < 200);
/** Rows of approach lights: runway end, how many bars 30 m apart, and how far out the flashers begin. */
const APPROACH: Readonly<Record<string, number>> = { '28R': 24, '28L': 24, '19L': 14, '08L': 24, '26R': 24, '26L': 24, '09R': 24, '27L': 24, '10': 24, '28': 24 };
/** How far past the runway's end the water begins, and with it the walkway; and the end with red rows beside the last 300 metres, for landing in thick fog. */
const SHORE: Readonly<Record<string, number>> = { '28R': 110, '28L': 110, '19L': 150 }, ROWS = ATL ? '08L' : '28R';
/** Edge, centre, threshold and slope lamps of any runway, and the approach lights of those that have them. */
function runwayLamps(s: Lamps, l: Line): void {
  const L = l.length, way = (k: number): V3 => [l.u[0] * k, 0.05, l.u[1] * k], put = (a: number, t: number, y: number): V3 => { const [x, z] = offLine(l, a, t); return [x, y, z]; };
  const crossed = (a: number, t: number) => LIT.some((m) => m !== l && Math.abs(onLine(m, ...offLine(l, a, t))[1]) < 31);
  for (let a = 0; a <= L; a += 60) for (const t of [-32, 32]) if (!crossed(a, t)) { s.put(put(a, t, 0.5), a < 610 ? AMBER : WHITE, 0.5, 0, 0, way(1), 0.1); s.put(put(a, t, 0.5), a > L - 610 ? AMBER : WHITE, 0.5, 0, 0, way(-1), 0.1); }
  for (let a = 60; a < L - 40; a += 30.48) s.put(put(a, 0.4, 0.1), WHITE, 0.28, 0, 0, undefined, 0.03);
  for (const [end, out] of [[l.high, 1], [l.low, -1]] as const) {
    const t0 = l.thresholds[end]!, bars = APPROACH[end] ?? 0;
    for (let t = -30; t <= 30; t += 3.2) { s.put(put(t0 + out, t, 0.3), GREEN, 0.42, 0, 0, way(out), 0.12); s.put(put(out > 0 ? L + 1 : -1, t, 0.3), RED, 0.42, 0, 0, way(-out), 0.12); }
    for (let i = 0; i < 4; i++) s.put(put(t0 - out * 330, out * (46 + i * 9), 1), WHITE, 1, 4, [2.7, 2.95, 3.25, 3.55][i]!, way(out), 0.7);
    for (let k = 1; k <= bars; k++) { const a = t0 + out * k * 30.5, y = pierTop(l, a); for (let t = -2; t <= 2; t += 1) s.put(put(a, t * 1.1, y), WHITE, 0.55, 0, 0, way(out), 0.15); if (k === 10) for (const t of [-14, -11, -8, 8, 11, 14]) s.put(put(a, t, y), WHITE, 0.55, 0, 0, way(out), 0.15); if (end === ROWS && k < 10) for (const t of [-14, -12.5, -11, 11, 12.5, 14]) s.put(put(a, t, y), RED, 0.5, 0, 0, way(out), 0.13); if (k > 10) s.put(put(a, 0, y + 0.4), [10, 10, 11], 1.1, 2, -k * 0.012, way(out), 0.3); }
  }
}
/** Green along the middle of the lettered taxiways, there to be followed in fog; none between the piers. */
function taxiLamps(s: Lamps): void {
  const onRunway = (x: number, z: number) => LIT.some((l) => { const [a, t] = onLine(l, x, z); return Math.abs(t) < 31 && a > -5 && a < l.length + 5; });
  for (const e of EDGES) {
    if (!/^[A-NV]\d{0,2}$/.test(e.via)) continue; let left = TAXI_GAP / 2;
    for (let i = 1; i < e.points.length; i++) { const [ax, az] = e.points[i - 1]!, [bx, bz] = e.points[i]!, far = Math.hypot(bx - ax, bz - az); let at = left;
      for (; at < far; at += TAXI_GAP) { const x = ax + ((bx - ax) * at) / far, z = az + ((bz - az) * at) / far; if (!onRunway(x, z)) s.put([x, 0.08, z], LEAD, 0.26, 0, 0, undefined, 0); }
      left = at - far; }
  }
  const put = new Set<string>(); // the southern planes' ways run over one another
  for (const way of SOUTH?.ways ?? []) for (let i = 2, left = TAXI_GAP / 2; i + 1 < way.length; i += 2) {
    const [ax, az, bx, bz] = way.slice(i - 2, i + 2) as [number, number, number, number], far = Math.hypot(bx - ax, bz - az); let at = left;
    for (; at < far; at += TAXI_GAP) { const x = ax + ((bx - ax) * at) / far, z = az + ((bz - az) * at) / far, u = Math.round(x / TAXI_GAP), v = Math.round(z / TAXI_GAP); if (z < 1420 || onRunway(x, z) || [-1, 0, 1].some((k) => [-1, 0, 1].some((m) => put.has(`${u + k} ${v + m}`)))) continue; put.add(`${u} ${v}`); s.put([x, 0.08, z], LEAD, 0.26, 0, 0, undefined, 0); }
    left = at - far;
  }
}
const pierTop = (l: Line, a: number): number => (!ATL && a > l.length + (SHORE[l.high] ?? 20) ? 2 : 0.5);
/** The walkways that carry the approach lights out over the bay. */
function trestles(): Mesh {
  const b = new Builder(), wood: RGB = [0.33, 0.3, 0.26], steel: RGB = [0.5, 0.51, 0.51];
  for (const l of LINES) { const bars = APPROACH[l.high]; if (!bars) continue; const h = Math.atan2(l.u[1], l.u[0]), from = l.length + SHORE[l.high]!, rows = l.high === ROWS, to = l.thresholds[l.high]! + bars * 30.5 + 6, mid = offLine(l, (from + to) / 2, 3);
    b.box(mid[0], 0.7, mid[1], to - from, 0.3, 2.4, wood, h); for (const t of [1.9, 4.1]) { const q = offLine(l, (from + to) / 2, t); b.box(q[0], 1.9, q[1], to - from, 0.07, 0.07, steel, h); }
    for (let a = from; a < to; a += 15.25) for (const t of [2, 4]) { const q = offLine(l, a, t); b.tube(q[0], -12, q[1], 0.25, 13, wood, 0.22, 6); b.box(q[0], 1, q[1], 0.08, 0.95, 0.08, steel, h); }
    for (let k = 1; k <= bars; k++) { const a = l.thresholds[l.high]! + k * 30.5; if (a < from) continue; const q = offLine(l, a, 0); b.box(q[0], 1.7, q[1], 0.2, 0.2, k === 10 || (rows && k < 10) ? 30 : 7, steel, h); for (const t of k === 10 || (rows && k < 10) ? [-13, -5, 5, 13] : [-2, 2]) { const w = offLine(l, a, t); b.tube(w[0], -12, w[1], 0.2, 13.7, wood, 0.2, 6); } } }
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key: 'frames' })); m.castShadow = true; return m;
}

/** Atlanta's approach lights stand on short frames; the ground falls away east of the field, and there on taller ones. */
function stakes(): Mesh {
  const b = new Builder(), steel: RGB = [0.62, 0.3, 0.09];
  for (const l of LIT) for (const [end, out] of [[l.high, 1], [l.low, -1]] as const) for (let k = 1; k <= (APPROACH[end] ?? 0); k++) {
    const [x, z] = offLine(l, l.thresholds[end]! + out * k * 30.5, 0), wide = k === 10 || (end === ROWS && k < 10) ? 29 : 5; b.box(x, 0.32, z, 0.14, 0.12, wide, steel); for (const t of wide > 9 ? [-13, -5, 5, 13] : [-2, 2]) b.tube(x, -22, z + t, 0.09, 22.3, steel, 0.09, 5);
  }
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key: 'frames' })); m.castShadow = true; return m;
}

export class AirfieldLights {
  private readonly still = new Lamps(SURVEYED ? 9600 : 4200); private readonly moving = new Lamps(1400);
  constructor(scene: Scene, streets: readonly StreetLamp[], decks: readonly V3[], masts: readonly { x: number; y: number; z: number }[]) {
    const s = this.still; s.begin();
    if (SURVEYED) { for (const l of LIT) runwayLamps(s, l); taxiLamps(s); } else this.oneRunway(s);
    // blue along every edge of the taxiways, not on the ramps, not where two mapped pieces of pavement meet
    const blue: [number, number][] = [], cells = new Map<string, [number, number][]>(), cell = (x: number, z: number) => `${Math.floor(x / 10)} ${Math.floor(z / 10)}`;
    const crowded = (x: number, z: number) => [-10, 0, 10].some((u) => [-10, 0, 10].some((v) => cells.get(cell(x + u, z + v))?.some((q) => Math.hypot(q[0] - x, q[1] - z) < 10)));
    for (const poly of RINGS) { let run = 0; for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!, len = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (len < 0.01) continue; const nx = (-(b[1]! - a[1]!) / len) * 3, nz = ((b[0]! - a[0]!) / len) * 3;
      for (let d = 26 - run; d < len; d += 26) { const x = a[0]! + ((b[0]! - a[0]!) * d) / len, z = a[1]! + ((b[1]! - a[1]!) * d) / len; if (taxiEdge(x, z) && ![1, 0.12].some((k) => paved(x + nx * k, z + nz * k) && paved(x - nx * k, z - nz * k)) && !crowded(x, z)) { blue.push([x, z]); cells.set(cell(x, z), [...(cells.get(cell(x, z)) ?? []), [x, z]]); s.put([x, 0.4, z], BLUE, 0.4, 0, 0, undefined, 0.1); } }
      run = (run + len) % 26;
    } }
    for (const c of Object.values(CONNECTORS)) for (const side of [-1, 1]) for (const k of [0, 0.5]) { const n = outward(c); s.put([c.hold[0] - n[1] * side * (15 + k), 0.7, c.hold[1] + n[0] * side * (15 + k)], AMBER, 0.6, 3, k ? 0.14 : 0, undefined, 0.5); }
    for (const m of MASTS) for (const d of [-1.2, 0, 1.2]) s.put([m[0] + d, m[1], m[2]], [7, 6, 4.3], 1.5, 0, 0, undefined, 0);
    for (const [x, z, nx, nz] of FLOODS) s.put([x + nx * 0.9, 12.6, z + nz * 0.9], [5.5, 5, 4], 0.7, 0, 0, [nx, -0.35, nz], 0);
    if (!SURVEYED) for (const [x, z] of LANDSIDE_LAMPS) for (const d of [-1.1, 1.1]) s.put([x, 9.35, z + d], [6, 4.7, 2.9], 0.9, 0, 0, undefined, 0);
    if (!SURVEYED) for (let x = 960; x < 1190; x += 11.5) s.put([x, 10.2, 409], [4, 3.3, 2.3], 0.5, 0, 0, undefined, 0);
    for (const m of masts) s.put([m.x, m.y, m.z], RED, 1.4, 1, (m.x * 0.013) % 1, undefined, 0.25);
    s.end();
    const far = new Lamps(streets.length); far.begin();
    streets.forEach((l, i) => far.put([l.x + l.ax * 2.3, l.y + LAMP_HEIGHT - 0.25, l.z + l.az * 2.3], i % 7 === 0 ? [3.4, 3.2, 2.8] : l.fast ? [4.6, 2.9, 1.2] : [4.2, 3, 1.6], 0.8, 0, 0, undefined, 0)); far.end();
    scene.add(far.points, s.points, this.moving.points);
    pools(decks);
  }
  private oneRunway(s: Lamps): void {
    const L = RUNWAY.length, t27 = RUNWAY.thresholds['27']!, t09 = RUNWAY.thresholds['09']!;
    for (let x = 0; x <= L; x += 60) for (const z of [-32, 32]) {
      // white, amber toward the far end of each landing direction
      s.put([x, 0.5, z], x < 610 ? AMBER : WHITE, 0.5, 0, 0, [1, 0.03, 0], 0.1); s.put([x, 0.5, z], x > L - 610 ? AMBER : WHITE, 0.5, 0, 0, [-1, 0.03, 0], 0.1);
    }
    for (let x = 60; x < L - 40; x += 15.24) s.put([x, 0.1, 0.4], WHITE, 0.26, 0, 0, undefined, 0.03);
    for (let z = -30; z <= 30; z += 3.2) { s.put([t27 + 1, 0.3, z], GREEN, 0.42, 0, 0, [1, 0.05, 0], 0.12); s.put([t09 - 1, 0.3, z], GREEN, 0.42, 0, 0, [-1, 0.05, 0], 0.12); s.put([-1, 0.3, z], RED, 0.42, 0, 0, [1, 0.05, 0], 0.12); s.put([L + 1, 0.3, z], RED, 0.42, 0, 0, [-1, 0.05, 0], 0.12); }
    for (let i = 0; i < 4; i++) { const step = [3.1, 3.35, 3.65, 3.95][i]!; s.put([t27 - 330, 1, 46 + i * 9], WHITE, 1.0, 4, step, [1, 0.08, 0], 0.7); s.put([t09 + 330, 1, -46 - i * 9], WHITE, 1.0, 4, step - 0.35, [-1, 0.08, 0], 0.7); }
    for (const z of [-40, 40]) s.put([t27 + 8, 1, z], [12, 12, 13], 1.3, 2, 0, [1, 0.1, 0], 0.5);
    for (let k = 1; k <= 11; k++) { const x = t09 - k * 61; for (let z = -6; z <= 6; z += 3) s.put([x, x < -90 ? 3 : 0.6, z], WHITE, 0.55, 0, 0, [-1, 0.06, 0], 0.15); if (k > 7) s.put([x, 3.4, 0], [10, 10, 11], 1.1, 2, -k * 0.018, [-1, 0.06, 0], 0.3); if (k === 5) for (const z of [-26, -23, -20, -17, 17, 20, 23, 26]) s.put([x, 0.6, z], WHITE, 0.55, 0, 0, [-1, 0.06, 0], 0.15); }
  }
  update(world: World, crafts: ReadonlyMap<string, Craft>, pixels: number, ratio: number): void {
    uniforms.uPixels.value = pixels; uniforms.uRatio.value = ratio;
    const m = this.moving, v = new Vector3(), ahead = new Vector3();
    m.begin();
    const all = SOUTH ? [...world.planes, ...SOUTH.planes] : world.planes;
    for (const p of all) {
      const c = crafts.get(p.id), l = c?.places; if (!c || !l) continue;
      c.mesh.updateWorldMatrix(true, false); const at = (q: V3) => v.set(...q).applyMatrix4(c.mesh.matrixWorld);
      const seed = (p.born * 0.37) % 1, air = p.alt > 1, runway = air || ['rollout', 'entering', 'lined', 'roll', 'crossing'].includes(p.phase), cold = p.phase === 'parked' || p.phase === 'gate';
      if (!cold || p.due < world.time + 60) { m.put(at(l.navL), RED, 0.4, 0, 0, undefined, 0.3); m.put(at(l.navR), GREEN, 0.4, 0, 0, undefined, 0.3); m.put(at(l.tail), WHITE, 0.35, 0, 0, undefined, 0.3); }
      if (!cold) l.beacon.forEach((q, i) => m.put(at(q), [9, 0.4, 0.15], 0.7, 1, seed + i * 0.07, undefined, 0.5));
      if (runway) for (const q of [l.navL, l.navR, l.tail]) m.put(at(q), [14, 14, 15], 0.8, 2, seed, undefined, 0.6);
      ahead.set(0, 0.02, -1).transformDirection(c.mesh.matrixWorld);
      if (runway && !(p.phase === 'climb' && p.alt > 1500)) l.landing.forEach((q) => m.put(at(q), [13, 12, 10], 1, 0, 0, ahead, 0.55));
      else if (['taxiIn', 'taxiOut'].includes(p.phase)) l.taxi.forEach((q) => m.put(at(q), [6, 5.4, 4.2], 0.6, 0, 0, ahead, 0.4));
    }
    m.end();
    beams(all);
  }
}

/** Tells the ground which planes shine on it: those on the runway first, then those taxiing. */
function beams(planes: readonly Plane[]): void {
  const slots = shared.uBeams.value, at = shared.uBeamAt.value; let n = 0;
  const shine = (p: Plane, reach: number, power: number) => { if (n >= slots.length) return; const c = Math.cos(p.h), s = Math.sin(p.h), l = p.type.nose; slots[n]!.set(p.x + c * l, p.z + s * l, reach, power); at[n++]!.set(c, s, 0, 0); };
  for (const p of planes) if (p.alt < 60 && ['final', 'flare', 'rollout', 'entering', 'lined', 'roll', 'crossing'].includes(p.phase)) shine(p, 80, 3.8 * (1 - p.alt / 60));
  for (const p of planes) if (p.v > 0.3 && (p.phase === 'taxiIn' || p.phase === 'taxiOut')) shine(p, 30, 1.9);
  for (; n < slots.length; n++) slots[n]!.w = 0;
}
/** Light on the ground: one small picture of the airfield that every material reads at night. */
function pools(decks: readonly V3[]): void {
  const [x0, z0, w, h] = ATL ? [-580, -640, 2600, 2300] : SFO ? [360, -900, 1450, 2700] : [-300, -640, 3360, 1400], m = 6, nx = Math.ceil(w / m), nz = Math.ceil(h / m), f = new Float32Array(nx * nz * 3);
  const pool = (x: number, z: number, r: number, power: number, tint: RGB) => {
    for (let j = Math.max(0, Math.floor((z - z0 - r * 2.4) / m)); j < Math.min(nz, (z - z0 + r * 2.4) / m); j++) for (let i = Math.max(0, Math.floor((x - x0 - r * 2.4) / m)); i < Math.min(nx, (x - x0 + r * 2.4) / m); i++) {
      const d = Math.hypot(x0 + (i + 0.5) * m - x, z0 + (j + 0.5) * m - z) / r, k = power / (1 + d * d * 1.5) ** 2 * Math.max(0, 1 - d / 2.4), at = (j * nx + i) * 3;
      f[at]! += k * tint[0]; f[at + 1]! += k * tint[1]; f[at + 2]! += k * tint[2];
    }
  };
  for (const p of MASTS) pool(p[0], p[2], 62, 0.85, [1, 0.8, 0.52]);
  for (const [x, z, nx, nz] of FLOODS) pool(x + nx * 20, z + nz * 20, 36, 0.42, [1, 0.9, 0.72]);
  for (const [x, , z] of decks) pool(x, z, 17, 1.6, [1, 0.86, 0.64]);
  if (!SURVEYED) for (const [x, z] of LANDSIDE_LAMPS) pool(x, z, 26, 1.7, [1, 0.74, 0.44]);
  if (!SURVEYED) for (let x = 960; x < 1190; x += 20) pool(x, 406, 13, 0.55, [1, 0.84, 0.6]);
  if (!SURVEYED) for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) pool(-80 + i * 27, 676 + j * 24 - i * 3, 15, 0.35, [0.95, 0.9, 0.78]);
  for (const s of Object.values(STANDS)) pool(s.stop[0] - Math.cos(s.heading) * 8, s.stop[1] - Math.sin(s.heading) * 8, 30, 0.4, [1, 0.88, 0.68]);
  const data = new Uint8Array(nx * nz * 4);
  for (let i = 0; i < nx * nz; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.min(255, Math.sqrt(f[i * 3 + k]!) * 200); data[i * 4 + 3] = 255; }
  const t = new DataTexture(data, nx, nz, RGBAFormat, UnsignedByteType); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true;
  shared.uLamps.value = t; shared.uLampRect.value = new Vector4(x0, z0, nx * m, nz * m);
}
/** Floodlights along the roof edge wherever a terminal faces the ramp: x, z, and the way they point. */
export const FLOODS: readonly (readonly [number, number, number, number])[] = TERMINALS.flatMap((t) => { const out: [number, number, number, number][] = []; along(t.p, 24, (x, z, _h, nx, nz) => { if (paved(x + nx * 22, z + nz * 22)) out.push([x, z, nx, nz]); }); return out; });
/** The approach lights west of the runway stand on light frames; over the bay, on piles. */
export function approachFrames(): Mesh {
  if (ATL) return stakes(); if (SFO) return trestles();
  const b = new Builder();
  const orange: RGB = [0.62, 0.3, 0.09], steel: RGB = [0.5, 0.51, 0.51], pile: RGB = [0.36, 0.33, 0.29], end = RUNWAY.thresholds['09'];
  for (let k = 5; k <= 11; k++) {
    const x = end - k * 61, top = x < -90 ? 2.9 : 0.5;
    b.box(x, top - 0.18, 0, 0.18, 0.18, 13, orange);
    if (top < 1) continue;
    b.box(x, top - 1.3, 0, 0.12, 0.12, 13, orange);
    for (let z = -6; z <= 6; z += 3) b.box(x, top - 1.3, z, 0.12, 1.2, 0.12, orange);
    for (const z of [-4.5, 4.5]) b.tube(x, -14, z, 0.22, 14 + top - 1.2, pile, 0.22, 6);
    b.box(x, top - 1.62, 0, 1.6, 0.14, 13, steel);
  }
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { key: 'frames' })); m.castShadow = true; return m;
}
export function mastMesh(): Mesh {
  const b = new Builder();
  for (const [x, y, z] of MASTS) { b.tube(x, 0, z, 0.32, y, [0.4, 0.41, 0.42], 0.16, 6); b.box(x, y - 0.4, z, 3.6, 0.7, 0.8, [0.3, 0.31, 0.32]); }
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { key: 'masts', uniforms: { uGap: MAST_GAP }, pars: 'uniform float uGap;', color: 'if (hash12(floor(gl_FragCoord.xy)) > smoothstep(uGap - 14., uGap, distance(vWorld.xz, cameraPosition.xz)) + step(uGap, .5)) discard;' })); m.castShadow = true; return m;
}
