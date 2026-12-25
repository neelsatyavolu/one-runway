// The city around the airport: every mapped building with its photographed roof, and a wall pattern by kind.
import { type IUniform, Mesh, MeshStandardMaterial, type Texture, Vector3 } from 'three';
import { openRoof } from './landside.ts';
import { ATL, MIDDLE, PICTURES, SFO, SURVEYED, SHAPES, TOWER } from './site.ts';
import { patch } from './shared.ts';
import { Builder, type RGB, outset } from './solids.ts';

/** `pier`: it stands over the water. */
/** A block with `d` stands here only as an outline: San Francisco has a finer model of it (structures.ts). */
export interface Things { buildings: { p: number[]; h: number; y: number; c: [number, number, number]; k: number; pier?: 1; d?: 1 }[]; trees: number[]; piers: number[][]; grove?: number[]; wood?: number[]; drives?: { p: number[] }[]; stores?: number[]; banks?: number[][] }

const lin = (v: number) => Math.pow(v / 255, 2.2);
const WALLS: readonly RGB[] = [[0.62, 0.58, 0.5], [0.52, 0.47, 0.4], [0.7, 0.68, 0.63], [0.45, 0.42, 0.38], [0.58, 0.5, 0.42], [0.36, 0.36, 0.37]];
const TOWERS: readonly RGB[] = [[0.16, 0.22, 0.27], [0.5, 0.48, 0.44], [0.3, 0.34, 0.37], [0.62, 0.6, 0.56], [0.2, 0.2, 0.22], [0.42, 0.3, 0.24]];

const HOTEL: RGB = [0.72, 0.68, 0.6];

const f1 = (n: number) => n.toFixed(1), corner = ([x, z, w, h]: readonly number[]) => `vec2(${f1(x!)}, ${f1(z!)})) / vec2(${f1(w!)}, ${f1(h!)})`;
const COLOR = /* glsl */ `
  if (vSurf.x < -.5) {
    vec2 a = (vWorld.xz - ${corner(PICTURES.near)}, b = (vWorld.xz - ${corner(PICTURES.mid)};
    bool sharp = all(greaterThan(a, vec2(0.))) && all(lessThan(a, vec2(1.)));
    vec3 roof = sharp ? mix(texture2D(uNear, a).rgb, diffuseColor.rgb, .5) : mix(mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))), .4), texture2D(uMid, b).rgb, .16) * (.8 + .4 * texture2D(uNoise, vWorld.xz / 33.).b);
    roof = mix(roof, vec3(dot(roof, vec3(.34)) + .06), smoothstep(.04, .22, (min(roof.g, roof.b) - roof.r) / max(roof.b, .04))); // the picture leans: where it shows the bay on a roof, the roof is grey
    vec2 at = vWorld.xz; float n = texture2D(uNoise, at / 7.).r, bluish = smoothstep(.02, .3, (roof.b - roof.r) / max(roof.b, .02)) * (1. - smoothstep(.07, .13, dot(roof, vec3(.33)))) * (sharp ? 1. : 0.) * (vColor.a > 2.5 && vColor.a < 3.5 ? 0. : 1.);
    roof *= .82 + .36 * n; roof *= 1. - .16 * stripe(at.x, 3.05, 0., .07) * shown(.3); // sheets of roofing
    // dark blue in the picture is solar panels
    vec2 cell = vec2(1.05, 1.95); float frame = max(stripe(at.x, cell.x, 0., .06), stripe(at.y, cell.y, 0., .06)), walk = stripe(at.y, cell.y * 4., 0., .9);
    vec3 solar = mix(vec3(.018, .03, .062) * (.8 + .4 * hash12(floor(at / cell))), vec3(.2, .21, .22), frame * .7 * shown(.25)); solar = mix(solar, vec3(.3, .3, .29) * (.8 + .4 * n), walk);
    diffuseColor.rgb = mix(roof * 1.06, solar, bluish);
  } else if (vColor.a > 8.5) { diffuseColor.rgb *= .75 + .5 * texture2D(uNoise, vWorld.xz / 6.).r; }
  else {
    // what kind of front: 0 small rendered, 1 ribbon windows, 2 curtain wall, 3 balconies, 4 sheds
    float kind = floor(vColor.a + .001), u = vSurf.x, v = vSurf.y;
    vec2 size = kind < .5 ? vec2(3.6, 3.1) : kind < 1.5 ? vec2(7.2, 3.7) : kind < 2.5 ? vec2(1.55, 3.8) : kind < 3.5 ? vec2(4.1, 3.2) : vec2(9., 9.);
    vec2 open = kind < .5 ? vec2(.42, .42) : kind < 1.5 ? vec2(.97, .5) : kind < 2.5 ? vec2(.93, .9) : kind < 3.5 ? vec2(.8, .72) : vec2(.4, .5);
    vec2 g = vec2(u, v) / size, f = fract(g), w = fwidth(g); vec2 id = floor(g); float r = hash12(id + 3.), fade = 1. - smoothstep(.25, .8, max(w.x, w.y));
    vec2 in2 = clamp((open * .5 - abs(f - vec2(.5, .54))) / max(w, .001) + .5, 0., 1.);
    float pane = mix(open.x * open.y, in2.x * in2.y, fade) * step(kind > 3.5 ? 99. : .9, v);
    diffuseColor.rgb *= .86 + .24 * texture2D(uNoise, vec2(u, v) / 29.).b; diffuseColor.rgb *= 1. - .14 * smoothstep(.55, .85, texture2D(uNoise, vec2(u / 3., v / 50.)).r);
    if (kind > .5 && kind < 1.5) { diffuseColor.rgb *= 1. - .22 * stripe(v, 3.7, 0., .12); pane *= 1. - .7 * stripe(u, 1.8, 0., .07) * fade; }
    if (kind > 1.5 && kind < 2.5) pane *= step(.13, mod(v, 3.8 * 9.) / 34.) * .5 + .5;
    if (kind > 2.5 && kind < 3.5) { // slab edge and rail in front of a shaded room
      float slab = stripe(v, 3.2, 0., .3), rail = stripe(v, 3.2, .3, 1.25) * step(.1, f.x) * step(f.x, .9); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15, slab); pane *= 1. - .55 * rail; diffuseColor.rgb *= 1. - .3 * (1. - slab) * step(.1, f.x) * step(f.x, .9) * fade; }
    if (kind > 4.5) { // a hangar for whole fleets: doors in leaves as high as a tail, a band of glass over them, ribbed sheeting above
      float leaf = floor(u / 13.), bay = floor(u / 78.), at = fract(u / 78.) * 78., doors = step(v, 25.) * step(3., at) * step(at, 75.), glazed = step(18.5, v) * step(v, 22.5);
      vec3 door = vec3(.36, .4, .43) * (.9 + .16 * hash12(vec2(leaf, 5.))) * (1. - .16 * stripe(u, 1.1, 0., .16) * shown(.6)) * (1. - .55 * stripe(u, 13., 0., .3)) * (1. - .3 * stripe(v, 6.2, 0., .16));
      vec3 lights = vec3(.09, .12, .14) * (.7 + .6 * hash12(floor(vec2(u / 2.2, v / 2.)))); door = mix(door, lights, glazed * (1. - stripe(u, 2.2, 0., .16)) * (1. - stripe(v, 2., .5, .12)));
      vec3 sheet = diffuseColor.rgb * (1. - .13 * stripe(u, .9, 0., .2) * shown(.5)) * (1. - .2 * stripe(v, 7.4, 0., .14)); sheet = mix(sheet, vec3(.035, .075, .19), step(28.2, v) * step(v, 31.6) * .9);
      diffuseColor.rgb = mix(sheet, door, doors); diffuseColor.rgb *= 1. - .3 * smoothstep(24., 25., v) * (1. - smoothstep(25., 25.8, v)); pane = 0.; kind = 9.;
    } else if (kind > 3.5) { diffuseColor.rgb *= 1. - .2 * stripe(u, .6, 0., .12); float door = step(.3, f.x) * step(f.x, .74) * step(v, 4.6) * step(.35, hash12(vec2(id.x, 2.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .43, .43) * (1. - .2 * stripe(v, .5, 0., .06)), door * fade); float band = step(6.2, v) * step(v, 7.2) * step(.55, hash12(vec2(id.x, 7.))); pane = band * .8; }
    // from far off windows show the sky more than the room
    vec3 glass = mix(vec3(.33, .37, .4), vec3(.03, .043, .052) * (.6 + .9 * r), .15 + .85 * fade); gPane = pane; gRoom = kind > .5 && kind < 1.5 ? vec2(floor(u / 3.6), id.y) : id;
    float close = (1. - smoothstep(.035, .13, max(w.x, w.y))) * step(kind, 3.5);
    if (close > 0.) { // from near by: frames, a sash, blinds let down to where each room likes them, and the shade of the opening
      float unit = kind > .5 && kind < 1.5 ? 1.8 : size.x * open.x, across = kind > .5 && kind < 1.5 ? fract(u / 1.8) : clamp((f.x - .5) / open.x + .5, 0., 1.), tall = size.y * open.y, up = clamp((f.y - .54) / open.y + .5, 0., 1.);
      float own = hash12(vec2(floor(u / (kind > .5 && kind < 1.5 ? 1.8 : size.x)), id.y) + 11.), drop = own < .4 ? 0. : .2 + .75 * fract(own * 17.);
      vec2 rim = vec2(min(across, 1. - across) * unit, min(up, 1. - up) * tall), rw = max(fwidth(vec2(u, v)), .001); float sash = kind < .5 || kind > 2.5 ? abs(across - .5) * unit : 9.;
      float frame = clamp((.07 - min(min(rim.x, rim.y), sash + .035)) / max(rw.x, rw.y) + .5, 0., 1.), blind = clamp((up - 1. + drop) * tall / rw.y + .5, 0., 1.) * step(.01, drop);
      vec3 room = mix(glass * (1.5 - up), vec3(.34, .33, .3) * (1. - .16 * stripe(v, .1, 0., .03)) * .62, blind * .8); room *= 1. - .5 * smoothstep(.3, .0, (1. - up) * tall);
      vec3 rimmed = kind < .5 ? vec3(.5, .49, .46) : vec3(.16, .165, .17); glass = mix(glass, mix(room, rimmed, frame), close); gPane *= 1. - close * frame;
      float sill = kind < .5 ? step(abs(f.x - .5), open.x * .5 + .02) * clamp(1. - abs((f.y - .54 + open.y * .5) * size.y + .07) / .07, 0., 1.) : 0.; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25, sill * close);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, pane);
  }
`;
const plot = (p: readonly [number, number][]): number => Math.abs(p.reduce((n, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]!; return n + x * b - a * z; }, 0)) / 2;
const TILES: readonly RGB[] = SFO ? [[0.2, 0.185, 0.165], [0.145, 0.14, 0.135], [0.255, 0.24, 0.215], [0.17, 0.135, 0.11], [0.11, 0.108, 0.106], [0.225, 0.18, 0.145]] : [[0.3, 0.13, 0.075], [0.2, 0.17, 0.145], [0.34, 0.17, 0.1], [0.26, 0.245, 0.23], [0.16, 0.15, 0.145]];
/** A tank rather than a house: nothing square about it. */
const round = (p: readonly [number, number][], area: number): boolean => p.length > 7 && (4 * Math.PI * area) / p.reduce((n, q, i) => n + Math.hypot(q[0] - p[(i + 1) % p.length]![0], q[1] - p[(i + 1) % p.length]![1]), 0) ** 2 > 0.93;
const within = (x: number, z: number, p: readonly [number, number][]): boolean => { let odd = false; p.forEach(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd; }); return odd; };
const some = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Air handlers, ducts and a stair head: what stands on every large flat roof. */
function plant(b: Builder, p: readonly [number, number][], area: number, y: number, seed: number): void {
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, [a, c] = p.reduce((m, q, i) => { const r = p[(i + 1) % p.length]!; return Math.hypot(r[0] - q[0], r[1] - q[1]) > Math.hypot(m[1]![0] - m[0]![0], m[1]![1] - m[0]![1]) ? [q, r] : m; }, [p[0]!, p[1]!]);
  const turn = Math.atan2(c![1] - a![1], c![0] - a![0]), want = Math.min(9, 2 + Math.floor(area / 650)), keep = b.tag; b.tag = 9;
  for (let k = 0, put = 0; k < 40 && put < want; k++) {
    const x = x0 + some(seed + k * 3.1) * w, z = z0 + some(seed + k * 5.7 + 9) * d; if (![[0, 0], [6, 6], [-6, 6], [6, -6], [-6, -6]].every(([u, v]) => within(x + u!, z + v!, p))) continue;
    const s = some(seed + k * 1.9 + 4), grey = 0.34 + 0.3 * some(k + seed), tone: RGB = [grey, grey, grey * 0.97]; b.box(x, y, z, 2.6 + s * 4, 1.4 + s * 1.4, 2.2 + s * 1.6, tone, turn); if (put++ % 3 === 0) b.box(x + Math.cos(turn) * 4, y + 0.4, z + Math.sin(turn) * 4, 6, 0.7, 0.8, tone, turn);
  }
  b.tag = keep;
}
/** From floor to floor, by kind of front, as in the shader. */
const STOREY = [3.1, 3.7, 3.8, 3.2];
/** Heights on the wall for its foot and its top, stretched a little so that whole floors stand on the ground and end at the roof. */
export function floors(kind: number, foot: number, ground: number, top: number): [number, number] {
  const one = STOREY[kind], high = top - ground; if (!one || high < one * 0.7) return [foot - ground, high];
  const by = (Math.round(high / one) * one) / high; return [(foot - ground) * by, high * by - 0.001];
}
/** Four walls under a hipped roof. */
function house(b: Builder, p: readonly [number, number][], y0: number, y1: number, wall: RGB, n: number, ground: number): void {
  const eave = y1 - 1.6, tile = TILES[n % TILES.length]!, [low, high] = floors(0, y0, ground, eave); b.prism(p, y0, eave, wall, tile, n % 97, low, high);
  const v = outset(p, 0.45).map(([x, z]) => new Vector3(x, eave, z)), long = v[0]!.distanceTo(v[1]!) > v[1]!.distanceTo(v[2]!) ? 0 : 1, at = (i: number) => v[(i + long) % 4]!, ends = [at(3).clone().add(at(0)).multiplyScalar(0.5), at(1).clone().add(at(2)).multiplyScalar(0.5)] as const, wide = at(1).distanceTo(at(2)) / 2, L = Math.max(0.1, ends[0].distanceTo(ends[1])), inset = Math.min(0.48, wide / L);
  const r0 = ends[0].clone().lerp(ends[1], inset).setY(y1 + 0.5), r1 = ends[1].clone().lerp(ends[0], inset).setY(y1 + 0.5), keep = b.tag; b.tag = 9;
  const face = (a: Vector3, c: Vector3, d: Vector3, e: Vector3) => { let m = c.clone().sub(a).cross(d.clone().sub(a)).normalize(); const up = m.y > 0; if (!up) m = m.negate(); if (up) b.quad(a, c, d, e, m, tile, [0, 0, 0, 0, 0, 0, 0, 0]); else b.quad(e, d, c, a, m, tile, [0, 0, 0, 0, 0, 0, 0, 0]); };
  face(at(0), at(1), r1, r0); face(at(2), at(3), r0, r1); face(at(1), at(2), r1, r1); face(at(3), at(0), r0, r0); b.tag = keep;
}
const centre = (p: readonly number[]): [number, number] => { let x = 0, z = 0; for (let k = 0; k < p.length; k += 2) { x += p[k]!; z += p[k + 1]!; } return [(x * 2) / p.length, (z * 2) / p.length]; };
const HANGARS = SHAPES.filter((s) => s.kind === 'hangar').map((s) => centre(s.p.flat()));
/** The deck of a pier, and how far it reaches out round the building on it. */
const DECK = -2.6, APRON = 5;
/** Buildings and trees set down on the land as it is drawn, which was levelled round the airfield after they were mapped. */
export function seated(t: Things, height: (x: number, z: number) => number): Things {
  const buildings = t.buildings.map((b) => { let y = 0; for (let k = 0; k < b.p.length; k += 2) y += height(b.p[k]!, b.p[k + 1]!); return { ...b, y: b.pier ? DECK : (y * 2) / b.p.length }; });
  return { ...t, buildings, trees: t.trees.map((v, i) => (i % 3 === 1 ? height(t.trees[i - 1]!, t.trees[i + 1]!) : v)) };
}
/** Inside Atlanta's fence, where the small buildings are sheds and offices, not houses. */
const inFence = ([x, z]: [number, number]): boolean => x > -760 && x < 3250 && z > -640 && z < 2450;
export function cityMesh(things: Things, near: IUniform<Texture>, mid: IUniform<Texture>, light = false): Mesh {
  const b = new Builder();
  things.buildings.forEach((t, i) => {
    if (t.d) return;
    if (Math.hypot(t.p[0]! - TOWER.x, t.p[1]! - TOWER.z) < (SURVEYED ? 12 : 40) || openRoof(t) || HANGARS.some(([x, z]) => Math.hypot(centre(t.p)[0] - x, centre(t.p)[1] - z) < 14)) return; // these have models of their own
    const pts: [number, number][] = []; for (let k = 0; k < t.p.length; k += 2) pts.push([t.p[k]!, t.p[k + 1]!]);
    const roof: RGB = [lin(t.c[0]), lin(t.c[1]), lin(t.c[2])], base = t.h > 34 ? TOWERS[(i * 7) % TOWERS.length]! : WALLS[(i * 5) % WALLS.length]!;
    const hotel = !SURVEYED && t.h > 16 && Math.abs(pts[0]![0]) < 3200 && pts[0]![1] > 620; // along the bay: cream, with a balcony to every room
    const wall: RGB = SURVEYED && plot(pts) > 20000 ? [0.5, 0.53, 0.55] : hotel ? HOTEL : t.h > 34 ? base : [base[0] * 0.6 + roof[0] * 0.3, base[1] * 0.6 + roof[1] * 0.3, base[2] * 0.6 + roof[2] * 0.3];
    const area = plot(pts), kind = SURVEYED && area > 20000 ? 5 : hotel ? 3 : t.h > 34 ? (i % 3 === 0 ? 3 : i % 3 === 1 ? 2 : 1) : t.h > 16 ? (i % 2 ? 3 : 1) : area > 1400 && t.h < 13 ? 4 : area > 500 ? 1 : 0;
    if (t.pier) { b.tag = 9.01; b.prism(outset(pts, APRON), -7, DECK, [0.24, 0.22, 0.19], [0.36, 0.34, 0.3], i % 97); }
    b.tag = (t.h < 10 && round(pts, area) ? 9 : kind) + 0.01;
    if (!t.k && pts.length === 4 && t.h < 9 && !(ATL && inFence(pts[0]!))) { house(b, pts, Math.min(t.y, 0) - 2.5, t.y + t.h, wall, i, t.y); return; }
    b.prism(pts, Math.min(t.y, 0) - 2.5, t.y + t.h, wall, roof, i % 97, ...floors(b.tag > 8 ? 9 : kind, Math.min(t.y, 0) - 2.5, t.y, t.y + t.h));
    if (area > 700 && t.h > 5 && Math.hypot(pts[0]![0] - MIDDLE[0], pts[0]![1] - MIDDLE[1]) < (light ? 1500 : 5200)) plant(b, pts, area, t.y + t.h, i);
    // a plant room or a crown, so towers do not end in a bare slab
    if (t.h > 34) {
      const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cz = pts.reduce((n, p) => n + p[1], 0) / pts.length, s = i % 2 ? 0.55 : 0.75;
      b.prism(pts.map(([x, z]) => [cx + (x - cx) * s, cz + (z - cz) * s]), t.y + t.h, t.y + t.h + 5 + (i % 4), wall, roof, i % 97);
    }
  });
  const g = b.build();
  const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.8 }), {
    key: 'city', uniforms: { uNear: near, uMid: mid }, pars: 'uniform sampler2D uNear, uMid; float gPane = 0.; vec2 gRoom = vec2(0.);', color: COLOR,
    surface: 'float sharpAt = 1. - smoothstep(900., 2600., length(vWorld - cameraPosition)); roughnessFactor = mix(roughnessFactor, mix(.55, .12, sharpAt), gPane); metalnessFactor = gPane * .35 * sharpAt;',
    emissive: `if (uDark > .01 && vSurf.x > -.5) { float r = hash12(gRoom + 11.);
      // floors are let and cleaned as a whole: most dark, a few lit from end to end, the rest here and there
      float level = hash12(vec2(gRoom.y, floor(gRoom.x / 40.) + 3.)), house = hash12(vec2(floor(gRoom.x / 90.), 17.)), share = (level < .4 ? .04 : level > .9 ? .85 : .3) * (.35 + 1.1 * house) * uWindows;
      float on = step(1. - share, r); on = mix(on, share, smoothstep(1.2, 3.6, max(fwidth(vSurf.x), fwidth(vSurf.y)))); totalEmissiveRadiance += mix(vec3(1., .72, .42), vec3(.85, .92, 1.), step(.75, fract(r * 91.))) * on * gPane * uDark * (.35 + .7 * fract(r * 37.)); }`,
  });
  const mesh = new Mesh(g, material); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
