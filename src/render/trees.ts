// Trees where the aerial picture shows them: round crowns, and the palms that say San Diego.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Matrix4, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, Color, Vector3 } from 'three';
import { FROND, leafyCrown, LEAVES } from './leaves.ts';
import { type Level, Scatter } from './scatter.ts';
import { patch } from './shared.ts';
import { Builder } from './solids.ts';

/** Clusters of leaves standing out of a lump, so its edge is ragged. */
function sprays([cx, cy, cz]: readonly [number, number, number], r: number, seed: number): BufferGeometry {
  const at: number[] = [], out: number[] = [], roll = (k: number) => { const v = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 34; i++) {
    const u = roll(i) * 2 - 0.75, a = roll(i + 50) * Math.PI * 2, y = Math.max(-0.7, Math.min(1, u)), f = Math.sqrt(1 - y * y), n = [f * Math.cos(a), y, f * Math.sin(a)] as const, turn = roll(i + 90) * 6.3, size = 0.13 + 0.12 * roll(i + 130);
    for (let c = 0; c < 3; c++) { // a leaf cluster: one corner in the crown, two out in the light
      const w = turn + c * 2.1, k = r * (c ? 1.08 : 0.86); at.push(cx + n[0] * k + Math.cos(w) * size, cy + n[1] * k * 0.85 + Math.sin(w) * size, cz + n[2] * k + Math.sin(w + 1) * size); out.push(...n);
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(out), 3)); return g;
}
/** A crown of several lumps; `fine` for trees that are seen from close by, a single ball for the far ones. */
export function crown(fine: boolean, far = false, least = false): BufferGeometry {
  const b = new Builder(), lumps = fine ? [[0, 1.75, 0, 0.72], [0.5, 1.45, 0.15, 0.55], [-0.42, 1.4, 0.35, 0.55], [-0.15, 1.35, -0.5, 0.58], [0.3, 2.05, -0.3, 0.45]] : far ? [[0, 1.55, 0, 1]] : [[0.1, 1.75, 0, 0.8], [-0.5, 1.4, 0.3, 0.62], [0.35, 1.35, -0.5, 0.6]];
  b.tube(0, 0, 0, 0.1, 1.2, [0.12, 0.09, 0.06], 0.06, least ? 3 : 6);
  lumps.forEach(([cx, cy, cz, r], n) => {
    const g = new IcosahedronGeometry(1, fine ? 2 : least ? 0 : 1), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = r! * (least ? 1.22 : far ? 1.07 : 1) * (0.8 + 0.3 * Math.abs(Math.sin(x * 7.1 + y * 5.3 + z * 9.7 + n)) + (fine ? 0.14 * Math.sin(x * 23 + n) * Math.sin(z * 19 + y * 21) : 0)); p.setXYZ(i, cx! + x * k, cy! + y * k * 0.85, cz! + z * k); }
    const nor = g.getAttribute('normal'); for (let i = 0; i < p.count; i++) { const x = p.getX(i) - cx!, y = p.getY(i) - cy!, z = p.getZ(i) - cz!, l = Math.hypot(x, y, z) || 1; nor.setXYZ(i, x / l, y / l, z / l); } // smooth, as if lit through leaves
    (g as BufferGeometry).deleteAttribute('uv'); const s = 0.8 + 0.12 * n; b.add(g, [0.06 * s, 0.088 * s, 0.034 * s]);
    if (fine) for (const lit of [0.75, 1.05, 1.45]) b.add(sprays([cx!, cy!, cz!], r!, n * 3 + lit), [0.06 * lit, 0.09 * lit, 0.034 * lit]);
  });
  return b.build();
}
/** A crown a few pixels tall: eight faces lit as a ball, down to the ground. */
export function speck(): BufferGeometry {
  const b = new Builder(), g = new OctahedronGeometry(1, 0), p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) { n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) * 1.4, 1.4 + p.getY(i) * 1.42, p.getZ(i) * 1.4); }
  (g as BufferGeometry).deleteAttribute('uv'); b.add(g, [0.052, 0.077, 0.03]); return b.build();
}
/** Unit height 2.6. `fine` makes a date palm: thick trunk, a full head of folded fronds. */
function palm(fine: boolean, least = false, full = false, tiny = false): BufferGeometry {
  const b = new Builder(), fronds = fine ? 46 : tiny ? 5 : least ? 7 : full ? 18 : 11, steps = fine ? 6 : tiny ? 1 : least ? 2 : 3;
  if (fine) { for (let i = 0; i < 9; i++) b.tube(0, i * 0.285, 0, 0.062, 0.29, i % 2 ? [0.12, 0.09, 0.06] : [0.17, 0.125, 0.085], 0.07, 8); b.tube(0, 2.5, 0, 0.08, 0.2, [0.16, 0.12, 0.05], 0.05, 8); } else b.tube(0, 0, 0, full ? 0.065 : 0.035, 2.6, [0.2, 0.16, 0.11], full ? 0.06 : 0.022, least ? 3 : 5);
  for (let i = 0; i < fronds; i++) {
    const lift = fine || full ? 1.25 - 1.6 * (i / fronds) : 0.35, long = fine || full ? 0.95 : 0.62, g = new PlaneGeometry(1, 1, steps, least ? 1 : 2), p = g.getAttribute('position') as BufferAttribute;
    for (let k = 0; k < p.count; k++) { const t = p.getX(k) + 0.5, v = p.getY(k) * 2, x = t * long * Math.cos(lift * 0.8), wide = (full ? (least ? 0.27 : 0.17) : fine ? 0.13 : least ? 0.14 : 0.08) * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.7; p.setXYZ(k, x, 2.62 + t * long * Math.sin(lift) - t * t * long * (fine || full ? 0.34 : 0.5) - Math.abs(v) * wide * 0.55, v * wide); }
    g.computeVertexNormals(); const s = 0.75 + 0.5 * ((i * 0.37) % 1); b.tag = fine ? FROND : 1; b.add(g, lift < -0.15 && (fine || full) ? [0.2 * s, 0.17 * s, 0.075 * s] : [0.115 * s, 0.165 * s, 0.06 * s], new Matrix4().makeRotationY(i * 2.39996), 0, true);
  }
  return b.build();
}
const PALMY = 0.55;
/** Palms this near the terminals are date palms, with thick trunks and full heads. */
const NEAR = (x: number, z: number) => x > -250 && x < 2300 && z > 330 && z < 1000;
export const treeMaterial = (): MeshStandardMaterial => patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5, side: 2 }), { key: 'trees', color: `if (vColor.a < 1.5 || vColor.a > 2.5) { diffuseColor.rgb *= .72 + .6 * texture2D(uNoise, vWorld.xz / 9. + vWorld.y / 5.).r; vec3 side = pow(abs(normalize(vWorldN)), vec3(3.)); side /= side.x + side.y + side.z; float near = shown(.35), leaf = texture2D(uNoise, vWorld.zy / 1.7).r * side.x + texture2D(uNoise, vWorld.xz / 1.7).r * side.y + texture2D(uNoise, vWorld.xy / 1.7).r * side.z, twig = texture2D(uNoise, vWorld.zy / .43).r * side.x + texture2D(uNoise, vWorld.xz / .43).r * side.y + texture2D(uNoise, vWorld.xy / .43).r * side.z; diffuseColor.rgb *= mix(1., .35 + 1.3 * smoothstep(.25, .8, leaf * .55 + twig * .45), .35 + .6 * near); float rim = 1. - abs(dot(normalize(vWorldN), normalize(cameraPosition - vWorld))); if (vColor.g > vColor.r * 1.3 && vColor.r < .14 && shown(.8) > .3 && texture2D(uNoise, vec2(vWorld.x + vWorld.y * .7, vWorld.z - vWorld.y * .9) / 5.1).r > 1. - .62 * rim) discard; } ${LEAVES}`, normal: 'if (!gl_FrontFacing && (vColor.a < 1.5 || vColor.a > 2.5)) normal = -normal;' });
/** San Diego is one tree in three a palm; round San Francisco Bay most of those are pines and cypresses, handed on as x, z, height, 1. */
export function northern(list: readonly number[]): { round: number[]; pines: number[] } {
  const round: number[] = [], pines: number[] = [];
  for (let i = 0; i < list.length; i += 3) { const r = Math.sin(i * 12.9); if (r <= PALMY || r > 0.985) round.push(list[i]!, list[i + 1]!, list[i + 2]!); else pines.push(list[i]!, list[i + 2]!, 8 + 9 * Math.abs(Math.sin(i * 7.3)), 1); }
  return { round, pines };
}
export function trees(list: readonly number[], palms: readonly number[], share: number, palmy = PALMY): Scatter[] {
  const material = treeMaterial();
  const o = new Object3D(), tint = new Color(), sets: [number, number, number][][] = [[], [], []];
  for (let i = 0; i < list.length; i += 3) { if ((i / 3) % 100 / 100 > share) continue; sets[Math.sin(i * 12.9) <= palmy ? 0 : NEAR(list[i]!, list[i + 2]!) ? 2 : 1]!.push([list[i]!, list[i + 1]!, list[i + 2]!]); }
  for (let i = 0; i < palms.length; i += 3) sets[2]!.push([palms[i]!, palms[i + 1]!, palms[i + 2]!]);
  const plainPalm = palm(false), leastPalm = palm(false, true), shapes: Level[][] = [
    [{ shape: leafyCrown(), from: 105 }, { shape: crown(true), from: 34 }, { shape: crown(false), from: 17 }, { shape: crown(false, true), from: 7 }, { shape: crown(false, true, true), from: 3.6 }, { shape: speck(), from: 0 }],
    [{ shape: palm(true), from: 70 }, { shape: plainPalm, from: 14 }, { shape: leastPalm, from: 7 }, { shape: palm(false, true, false, true), from: 0 }], [{ shape: palm(true), from: 45 }, { shape: palm(false, false, true), from: 14 }, { shape: palm(false, true, true), from: 0 }]];
  return sets.map((set, n) => {
    const kind = n > 0, matrices = new Float32Array(set.length * 16), colours = new Float32Array(set.length * 3);
    set.forEach(([x, y, z], i) => {
      const r = Math.abs(Math.sin(i * 78.2)), size = kind ? 4.2 + r * 2.6 : 2.4 + r * 2.4;
      o.position.set(x, y - 0.2, z); o.rotation.set(kind ? 0.05 * Math.sin(i * 5.1) : 0, i * 2.4, kind ? 0.05 * Math.sin(i * 3.7) : 0); o.scale.set(size, size * (0.85 + 0.35 * Math.abs(Math.sin(i * 3.3))), size); o.updateMatrix(); o.matrix.toArray(matrices, i * 16);
      tint.setRGB(0.8 + r * 0.6, 0.85 + r * 0.4, 0.75 + r * 0.4).toArray(colours, i * 3);
    });
    return new Scatter({ levels: shapes[n]!, material, matrices, colours, tall: kind ? 14 : 9 });
  });
}

/** Leaves and stones low on the ground; a tag of 2 marks leaves. */
const bedMaterial = (): MeshStandardMaterial => patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: 2 }), { key: 'beds', color: 'float leaf = texture2D(uNoise, (vWorld.xz + vWorld.yy) / .9).r, twig = texture2D(uNoise, (vWorld.zx - vWorld.yy * 1.3) / .37).r; diffuseColor.rgb *= mix(1., .4 + 1.2 * smoothstep(.25, .8, leaf * .5 + twig * .5), .5 + .5 * shown(.25)) * (.5 + .5 * smoothstep(-.05, .5, vWorld.y)); if (vColor.a > 1.5) diffuseColor.rgb *= (.5 + .95 * smoothstep(.3, .75, texture2D(uNoise, (vWorld.xz + vWorld.yy * .8) / 4.7).r * .6 + texture2D(uNoise, (vWorld.zx - vWorld.yy) / 11.).b * .4)) * (.62 + .5 * clamp(vWorldN.y + .35, 0., 1.)); float rim = 1. - abs(dot(normalize(vWorldN), normalize(cameraPosition - vWorld))); if (vColor.a > 1.5 && shown(.4) > .3 && twig > 1.12 - .75 * rim) discard;', normal: 'if (!gl_FrontFacing) normal = -normal;' });
/** Hedges and scrub as mapped from the picture: many, so each is one rough lump, and they grow into each other. */
export function hedges(at: readonly number[], height: (x: number, z: number) => number, share: number): Scatter {
  const lump = (fine: boolean, least = false) => {
    const b = new Builder(), g = least ? new OctahedronGeometry(1.36, 0) : new IcosahedronGeometry(1, fine ? 1 : 0), p = g.getAttribute('position'), n = g.getAttribute('normal'); b.tag = 2;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (0.85 + 0.3 * Math.sin(x * 7 + 1) * Math.sin(z * 6 + y * 5)) * (fine ? 1 : 1.08); p.setXYZ(i, x * k, (y * k + 0.6) * 0.75, z * k); n.setXYZ(i, x, y, z); }
    (g as BufferGeometry).deleteAttribute('uv'); b.add(g, [0.07, 0.095, 0.04]); return b.build();
  };
  const each = share < 1 ? 2 : 1, count = Math.floor(at.length / 2 / each), o = new Object3D(), c = new Color(), matrices = new Float32Array(count * 16), colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const x = at[i * each * 2]!, z = at[i * each * 2 + 1]!, r = Math.abs(Math.sin(i * 78.2)), s = (1.5 + r * 1.1) * (each > 1 ? 1.3 : 1); o.position.set(x, height(x, z) - 0.1, z); o.rotation.y = i * 2.4; o.scale.set(s, s * (0.8 + 0.6 * r), s); o.updateMatrix(); o.matrix.toArray(matrices, i * 16); c.setRGB(0.8 + r * 0.6, 0.85 + r * 0.4, 0.75 + r * 0.5).toArray(colours, i * 3); }
  return new Scatter({ levels: [{ shape: lump(true), from: 9 }, { shape: lump(false), from: 3.4 }, { shape: lump(false, true), from: 0 }], material: bedMaterial(), matrices, colours, tall: 3 });
}
/** Low planting and boulders in the dry beds, kept off the roads. */
export function beds(inside: (x: number, z: number) => boolean, clear: (x: number, z: number) => boolean, area: readonly [number, number, number, number], count: number): Scatter[] {
  let seed = 311; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), at: [number, number, number][][] = [[], [], []], [x0, z0, x1, z1] = area;
  for (let i = 0; i < count; i++) { // clumps of a few, not an even scatter
    const x = x0 + (x1 - x0) * next(), z = z0 + (z1 - z0) * next(), kind = next() < 0.5 ? 0 : next() < 0.7 ? 1 : 2;
    for (let k = 0; k < 3 + next() * 7; k++) { const px = x + (next() - 0.5) * 11, pz = z + (next() - 0.5) * 6; if (inside(px, pz) && clear(px, pz)) at[next() < 0.8 ? kind : 2]!.push([px, pz, next()]); }
  }
  const agave = new Builder(); for (let i = 0; i < 16; i++) { const g = new PlaneGeometry(1, 1, 3, 1), p = g.getAttribute('position'); const lift = 0.35 + 0.9 * (i / 16); for (let k = 0; k < p.count; k++) { const t = p.getX(k) + 0.5; p.setXYZ(k, t * Math.cos(lift) * 0.9, t * Math.sin(lift) * 0.9, p.getY(k) * 0.16 * (1.05 - t)); } (g as BufferGeometry).deleteAttribute('uv'); g.computeVertexNormals(); agave.add(g, i % 3 ? [0.12, 0.17, 0.12] : [0.17, 0.21, 0.14], new Matrix4().makeRotationY(i * 2.4)); }
  // a shrub is a few low lumps grown together, dark inside and at the foot
  const shrub = (() => { const b = new Builder(); b.tag = 2; [[0, 0, 0.8], [0.62, 0.3, 0.58], [-0.5, 0.42, 0.62], [-0.2, -0.6, 0.55], [0.45, -0.5, 0.5]].forEach(([cx, cz, r], k) => {
    const g = new IcosahedronGeometry(1, k ? 1 : 2), p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = r! * (0.86 + 0.26 * Math.sin(x * 9 + k * 2) * Math.sin(z * 8 + y * 7)); p.setXYZ(i, cx! + x * q, (y * q + r! * 0.55) * 0.8, cz! + z * q); n.setXYZ(i, x, y, z); }
    (g as BufferGeometry).deleteAttribute('uv'); b.add(g, [0.085, 0.115, 0.05]); }); return b.build(); })();
  // a boulder keeps its faces, their edges worn
  const boulder = (() => { const b = new Builder(), g = new IcosahedronGeometry(1, 3), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.28 * Math.sin(x * 4.1 + 1) * Math.sin(z * 3.7 + y * 2.9) - 0.12 * Math.max(0, y) - 0.1 * Math.abs(Math.sin(x * 6.3 + y * 4.1 + 2) * Math.sin(z * 5.7 - y * 3.3)) + 0.03 * Math.sin(x * 17 + z * 13) * Math.sin(y * 19); p.setXYZ(i, x * k * 1.15, (y * k + 0.45) * 0.62, z * k * 0.9); } (g as BufferGeometry).deleteAttribute('uv'); g.computeVertexNormals(); const n = g.getAttribute('normal'), v = new Vector3(), round = new Vector3(); for (let i = 0; i < n.count; i++) { round.fromBufferAttribute(p, i).setY(p.getY(i) - 0.2).normalize(); v.fromBufferAttribute(n, i).lerp(round, 0.5).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return b.add(g, [0.27, 0.235, 0.19]).build(); })();
  const lump = (tone: readonly [number, number, number], high: number, tag: number) => { const b = new Builder(), g = new IcosahedronGeometry(1, 0), p = g.getAttribute('position'); b.tag = tag; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.05, (p.getY(i) + 0.6) * high, p.getZ(i) * 1.05); (g as BufferGeometry).deleteAttribute('uv'); return b.add(g, [...tone]).build(); };
  const far = [lump([0.085, 0.115, 0.05], 0.62, 2), lump([0.13, 0.18, 0.12], 0.6, 0), lump([0.27, 0.235, 0.19], 0.5, 0)];
  const m = bedMaterial(), o = new Object3D(), c = new Color();
  // here and there a bougainvillea
  return [shrub, agave.build(), boulder].map((g, kind) => {
    const set = at[kind]!, matrices = new Float32Array(set.length * 16), colours = new Float32Array(set.length * 3);
    set.forEach(([x, z, r], i) => { const s = kind === 2 ? 0.3 + r * r * 1.5 : 0.45 + r * 0.7; o.position.set(x, -0.05, z); o.rotation.y = r * 40; o.scale.set(s, s, s * (0.8 + 0.4 * r)); o.updateMatrix(); o.matrix.toArray(matrices, i * 16); (kind === 0 && (i >> 3) % 6 === 0 ? c.setRGB(3.6 + r, 0.42, 1.9 + r) : c.setRGB(0.8 + r * 0.5, 0.85 + r * 0.3, 0.7 + r * 0.5)).toArray(colours, i * 3); });
    return new Scatter({ levels: [{ shape: g, from: 11 }, { shape: far[kind]!, from: 2.2 }, { shape: null, from: 0 }], material: m, matrices, colours, tall: 1.1, tile: 70 });
  });
}
