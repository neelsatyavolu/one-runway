// Roads laid since the picture was taken, and every bridge: smooth ribbons with lane lines, and where the
// road is raised a slab with barriers on columns.
import { SHOULDER, clearance, halfOf } from './merge.ts';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { patch } from './shared.ts';
import { ATL } from './site.ts';
import { Builder, type RGB } from './solids.ts';

/** `p` is x, z, height above ground, over and over; `n` lanes each way, or in all when one-way. `s`: runs of corners, first and last, whose deck comes with the buildings. */
export interface Road { p: number[]; n: number; one: boolean; v: number; s?: number[] }
export type P3 = readonly [number, number, number];
const CONCRETE: RGB = [0.46, 0.45, 0.42];

/** The road's middle line, curved through its mapped corners, a point about every `gap` metres. */
export function midline(r: Road, gap = 6): P3[] {
  const n = r.p.length / 3, at = (i: number): P3 => { const k = Math.min(n - 1, Math.max(0, i)) * 3; return [r.p[k]!, r.p[k + 1]!, r.p[k + 2]!]; }, out: P3[] = [];
  for (let i = 0; i + 1 < n; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], L = Math.hypot(c[0] - b[0], c[1] - b[1]), steps = Math.max(1, Math.round(L / gap));
    // tangents no longer than the piece itself, so uneven corners cannot make it loop
    const tan = (p: P3, q: P3): [number, number] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [((q[0] - p[0]) / l) * L, ((q[1] - p[1]) / l) * L]; }, t0 = tan(a, c), t1 = tan(b, d);
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2, up = b[2] + (c[2] - b[2]) * (t2 * (3 - 2 * t));
      out.push([h0 * b[0] + h1 * t0[0] + h2 * c[0] + h3 * t1[0], h0 * b[1] + h1 * t0[1] + h2 * c[1] + h3 * t1[1], up]);
    }
  }
  if (n) out.push(at(n - 1));
  // iron out the map's corners, keeping both ends where they join other roads
  const m = out.length, line = [0, 1, 2].map((k) => { const v = new Float64Array(m); for (let i = 0; i < m; i++) v[i] = out[i]![k]!; return v; });
  for (const v of line) for (let pass = 0; pass < 10; pass++) { let before = v[0]!; for (let i = 1; i + 1 < m; i++) { const here = v[i]!; v[i] = (before + 2 * here + v[i + 1]!) / 4; before = here; } }
  return out.map((_, i) => [line[0]![i]!, line[1]![i]!, line[2]![i]!] as const);
}
/** Leaves out the points of a line that lie as good as straight between their neighbours; `level` tells the heights that count at each. */
export function thinned(line: readonly P3[], level: (p: P3, i: number) => readonly number[], longest = 36): P3[] {
  if (line.length < 3) return [...line]; const at = line.map((p, i) => [p[0], p[1], ...level(p, i)]), out = [line[0]!]; let from = 0;
  const straight = (to: number): boolean => {
    const a = at[from]!, b = at[to]!, dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, L = Math.hypot(dx, dz); if (L > longest || L < 0.01) return false;
    for (let i = from + 1; i < to; i++) { const p = at[i]!, x = p[0]! - a[0]!, z = p[1]! - a[1]!, t = (x * dx + z * dz) / (L * L); if (Math.abs(x * dz - z * dx) / L > 0.06) return false; for (let k = 2; k < a.length; k++) if (Math.abs(a[k]! + (b[k]! - a[k]!) * t - p[k]!) > 0.035) return false; }
    return true;
  };
  for (let i = 2; i < line.length; i++) if (!straight(i)) { from = i - 1; out.push(line[from]!); }
  return [...out, line[line.length - 1]!];
}
/** What is left of a road to draw where its surveyed decks are left out. */
export function undecked(r: Road): Road[] {
  if (!r.s) return [r]; const out: Road[] = [], last = r.p.length / 3 - 1; let from = 0;
  for (let i = 0; i <= r.s.length; i += 2) { const to = r.s[i] ?? last; if (to > from) out.push({ p: r.p.slice(from * 3, to * 3 + 3), n: r.n, one: r.one, v: r.v }); from = r.s[i + 1] ?? last; }
  return out;
}
/** True where no road runs within `gap` metres. */
export function offRoads(roads: readonly Road[], inside: (x: number, z: number) => boolean, gap: number): (x: number, z: number) => boolean {
  const pts = roads.flatMap((r) => midline(r, 3).filter(([x, z]) => inside(x, z)).map(([x, z]) => [x, z, (r.one ? r.n * 1.75 : r.n * 3.5) + gap] as const));
  const size = Math.max(8, ...pts.map((p) => p[2])), cells = new Map<string, (typeof pts)[number][]>(); // no road reaches past the next cell
  for (const p of pts) { const k = `${Math.floor(p[0] / size)},${Math.floor(p[1] / size)}`, c = cells.get(k); if (c) c.push(p); else cells.set(k, [p]); }
  return (x, z) => { const i = Math.floor(x / size), j = Math.floor(z / size); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [u, v, d] of cells.get(`${i + a},${j + b}`) ?? []) if ((u - x) ** 2 + (v - z) ** 2 <= d * d) return false; return true; };
}
export function newRoads(roads: readonly Road[], inside: (x: number, z: number) => boolean, height: (x: number, z: number) => number): Group {
  const p: number[] = [], uv: number[] = [], size: number[] = [], up: number[] = [], nor: number[] = [], out: number[] = [], ix: number[] = [], b = new Builder(); b.tag = 0.6;
  const drawn = roads.flatMap(undecked), middles = drawn.map((r) => midline(r)), low = (x: number, z: number) => Math.max(height(x, z), -3.4), outside = clearance(middles, drawn.map(halfOf), low);
  for (const [road, r] of drawn.entries()) {
    const half = halfOf(r), all = middles[road]!, beyond = (q: P3, n: readonly [number, number], side: number) => outside(road, q[0] + n[0] * (half - SHOULDER) * side, q[1] + n[1] * (half - SHOULDER) * side, low(q[0], q[1]) + q[2]), far = all.length - 1, line = thinned(all, (p, i) => { const a = all[Math.max(0, i - 1)]!, c = all[Math.min(far, i + 1)]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, x = (-(c[1] - a[1]) / L) * half, z = ((c[0] - a[0]) / L) * half; return [p[2], height(p[0], p[1]), height(p[0] + x, p[1] + z), height(p[0] - x, p[1] - z), ...[1, -1].map((side) => beyond(p, [x / half, z / half], side) * 0.1)]; }); let s = 0, sincePost = 9;
    const across = line.map((_, i) => { const a = line[Math.max(0, i - 1)]!, c = line[Math.min(line.length - 1, i + 1)]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / L, (c[0] - a[0]) / L] as const; });
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]!, c = line[i + 1]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]), raised = a[2] > 0.15 || c[2] > 0.15, near = Math.hypot(a[0] - 1000, a[1] - 300) < 6600; s += L;
      if (L < 0.05 || !(raised ? near : inside((a[0] + c[0]) / 2, (a[1] + c[1]) / 2))) continue;
      const ground = (q: P3) => Math.max(height(q[0], q[1]), -3.4), ya = ground(a) + a[2] + 0.04, yc = ground(c) + c[2] + 0.04, lie = (q: P3, n: readonly [number, number], y: number, side: number) => (q[2] > 0.15 ? y : Math.max(y, ground([q[0] + n[0] * half * side, q[1] + n[1] * half * side, 0]) + 0.06)), at = p.length / 3, na = across[i]!, nc = across[i + 1]!, oa = [beyond(a, na, -1), beyond(a, na, 1)] as const, oc = [beyond(c, nc, -1), beyond(c, nc, 1)] as const;
      for (const [q, n, y, u, o] of [[a, na, ya, s - L, oa], [c, nc, yc, s, oc]] as const) for (const side of [-1, 1]) { p.push(q[0] + n[0] * half * side, lie(q, n, y, side), q[1] + n[1] * half * side); uv.push(u, side * half); size.push(half); up.push(q[2]); nor.push(0, 1, 0); out.push(...o); }
      ix.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      if (Math.min(a[2], c[2]) < 0.7) continue;
      for (const side of [-1, 1]) {
        const k = side < 0 ? 0 : 1, da = oa[k], dc = oc[k]; if (da < 0 && dc < 0) continue; // no wall across another road
        const cut = da / (da - dc || 1), along = (t: number) => ({ q: [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t] as P3, n: [na[0] + (nc[0] - na[0]) * t, na[1] + (nc[1] - na[1]) * t] as const, y: ya + (yc - ya) * t });
        const { q: A, n: nA, y: yA } = along(da < 0 ? cut : 0), { q: C, n: nC, y: yC } = along(dc < 0 ? cut : 1);
        const e = (q: P3, n: readonly [number, number], y: number, out: number) => new Vector3(q[0] + n[0] * (half + out) * side, y, q[1] + n[1] * (half + out) * side), away = new Vector3(na[0] * side, 0, na[1] * side), quad = (v: [Vector3, Vector3, Vector3, Vector3], n: Vector3) => (side > 0 ? b.quad(v[0], v[1], v[2], v[3], n, CONCRETE, [0, 0, 0, 1, 1, 1, 1, 0]) : b.quad(v[3], v[2], v[1], v[0], n, CONCRETE, [0, 0, 0, 1, 1, 1, 1, 0]));
        const low = (y: number, g: number) => Math.max(g - 0.2, y - 1.3), la = low(yA, ground(A)), lc = low(yC, ground(C));
        quad([e(C, nC, lc, 0.35), e(C, nC, yC + 0.95, 0.25), e(A, nA, yA + 0.95, 0.25), e(A, nA, la, 0.35)], away);
        quad([e(A, nA, yA, 0), e(A, nA, yA + 0.95, 0.05), e(C, nC, yC + 0.95, 0.05), e(C, nC, yC, 0)], away.clone().negate());
        quad([e(C, nC, yC + 0.95, 0.25), e(C, nC, yC + 0.95, 0.05), e(A, nA, yA + 0.95, 0.05), e(A, nA, yA + 0.95, 0.25)], new Vector3(0, 1, 0));
      }
      const e = (q: P3, n: readonly [number, number], side: number, y: number) => new Vector3(q[0] + n[0] * (half + 0.35) * side, y - 1.3, q[1] + n[1] * (half + 0.35) * side);
      if (Math.min(a[2], c[2]) > 1.6) b.quad(e(a, na, -1, ya), e(a, na, 1, ya), e(c, nc, 1, yc), e(c, nc, -1, yc), new Vector3(0, -1, 0), CONCRETE, [0, 0, 0, 1, 1, 1, 1, 0]);
      sincePost += L; const g = ground(c);
      if (sincePost > 26 && Math.min(a[2], c[2]) > 2.6) { sincePost = 0; const h = Math.atan2(nc[1], nc[0]); for (const k of half > 6 ? [-half * 0.55, half * 0.55] : [0]) b.tube(c[0] + nc[0] * k, g - 0.3, c[1] + nc[1] * k, 0.85, yc - 2 - g, CONCRETE, 0.85, 14); b.box(c[0], yc - 2.4, c[1], half * 2 - 0.6, 1.1, 1.7, CONCRETE, h); }
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('halfW', new Float32BufferAttribute(size, 1)); g.setAttribute('raised', new Float32BufferAttribute(up, 1)); g.setAttribute('outside', new Float32BufferAttribute(out, 2)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setIndex(ix);
  const m = patch(new MeshStandardMaterial({ roughness: 0.9, side: 2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), {
    key: 'roads', vertexPars: 'attribute float halfW, raised; attribute vec2 outside; varying float vHalf, vRaised; varying vec2 vOutside;', vertex: 'vHalf = halfW; vRaised = raised; vOutside = outside;', pars: 'varying float vHalf, vRaised; varying vec2 vOutside; uniform sampler2D uStreets; uniform vec4 uStreetsR;', emissive: 'if (uDark > .01) { float lit = texture2D(uStreets, (vWorld.xz - uStreetsR.xy) / uStreetsR.zw).r; totalEmissiveRadiance += (diffuseColor.rgb + .015) * vec3(1., .74, .46) * lit * lit * 2.2 * uDark; }', normal: 'if (!gl_FrontFacing) normal = -normal;',
    color: `float n = texture2D(uNoise, vWorld.xz / 5.).r, wide = texture2D(uNoise, vec2(vSurf.x / 60., vSurf.y / 5.)).b; float high = smoothstep(1., 2., vRaised); diffuseColor.rgb = mix(${ATL ? 'vec3(.262, .258, .243)' : 'vec3(.066, .067, .07)'}, vec3(.27, .265, .25), high) * (.72 + .3 * n + .25 * wide); float e = vHalf - .9 - abs(vSurf.y), open = step(0., vSurf.y < 0. ? vOutside.x : vOutside.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${ATL ? '.72' : '.5'}), line(e, .08) * open + line(mod(vSurf.y + vHalf - .9 + 1.75, 3.5) - 1.75, .08) * step(.6, e) * stripe(vSurf.x, 12., 0., 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .33, .3), step(e, -.5) * open);`,
  });
  const mesh = new Mesh(g, m), rails = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: 'concrete', color: 'diffuseColor.rgb *= .82 + .3 * texture2D(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * 3.) / 19.).b;' }));
  mesh.userData.live = true; // the shadows of cars move over it
  mesh.receiveShadow = rails.receiveShadow = true; rails.castShadow = true; // the surface itself would only speckle its own ground
  return new Group().add(mesh, rails);
}
