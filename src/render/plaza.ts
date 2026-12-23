// Terminal 2's parking plaza and the open car park beside it, traced from the aerial photograph.
import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { P2 } from '../sim/geom.ts';
import { type ParkedCar, park } from './cars.ts';
import { facade, lid, skin, sweep } from './facade.ts';
import { patch } from './shared.ts';
import { LAMP_HEIGHT, type StreetLamp } from './streets.ts';
import { Builder, type RGB, outset } from './solids.ts';

const PLAZA: P2[] = [[200, 657], [492, 580], [502, 602], [502, 626], [448, 692], [438, 706], [418, 717], [345, 737], [312, 741], [264, 727], [222, 731]];
const OPEN: P2[] = [[509, 584], [588, 550], [597, 563], [597, 621], [509, 613]];
export const PLAZA_TOP = 11.6; const DECK = 10.5, GROUND = 0.12;
export const PLAZA_OUTLINE: readonly P2[] = PLAZA;
/** Openings that let daylight down through the floors, along the rows. */
const WELLS: readonly (readonly [P2, P2])[] = [[[265, 657], [279, 714]], [[343, 636], [361, 708]], [[421, 615], [437, 676]]];
const CONCRETE: RGB = [0.5, 0.49, 0.46], TAR: RGB = [0.12, 0.12, 0.122], PAINT: RGB = [0.62, 0.62, 0.6], DARK: RGB = [0.03, 0.032, 0.036], STEEL: RGB = [0.3, 0.31, 0.32], GLASS: RGB = [0.05, 0.075, 0.09], SIGN: RGB = [0.02, 0.1, 0.22];
const TURN = -0.258, C = Math.cos(TURN), S = Math.sin(TURN), PITCH = 2.7, MODULE = 16.4;
const world = (o: P2, u: number, v: number): P2 => [o[0] + u * C - v * S, o[1] + u * S + v * C];
export function within(o: readonly P2[], x: number, z: number): boolean {
  let hit = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [ax, az] = o[i]!, [bx, bz] = o[j]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit; } return hit;
}
/** Stair and lift towers at the terminal side, where people walk over to the kerb. */
const STAIRS: readonly P2[] = [[232, 652], [345, 622], [462, 591]];
export const PLAZA_STAIRS: readonly P2[][] = STAIRS.map((o) => ([[-5.2, -3.7], [5.2, -3.7], [5.2, 3.7], [-5.2, 3.7]] as const).map(([u, v]) => world(o, u, v)));
const taken = (x: number, z: number): boolean => STAIRS.some(([a, b]) => Math.hypot(x - a, z - b) < 8.5) || WELLS.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 5.4; });

/** The glass, doors and sign of one stair tower. */
function stair(c: Builder, o: P2): void {
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, colour: RGB) => { const [x, z] = world(o, u, v); c.box(x, DECK + y, z, w, h, d, colour, TURN); };
  for (const s of [-1, 1]) {
    box(-1.6, 0.35, s * 3.02, 5, 4.4, 0.06, GLASS); for (let k = 0; k <= 4; k++) box(-4.1 + k * 1.25, 0.3, s * 3.06, 0.07, 4.5, 0.1, STEEL); for (const y of [0.3, 2.3, 4.75]) box(-1.6, y, s * 3.06, 5.07, 0.08, 0.1, STEEL);
    box(2.6, 0, s * 3.03, 2.2, 2.3, 0.07, STEEL); for (const k of [-0.5, 0.5]) box(2.6 + k, 0.08, s * 3.07, 0.9, 2.1, 0.04, GLASS);
    box(2.6, 2.6, s * 3.05, 2.4, 0.7, 0.1, SIGN); box(2.6, 2.86, s * 3.11, 1.5, 0.18, 0.02, PAINT);
  }
  box(3, 5.55, 0, 2.2, 1, 2.2, CONCRETE);
}
/** Every parking space of one level: its middle, in rows two deep with a lane between. */
function spaces(outline: readonly P2[], from: P2, wide: number, deep: number): P2[] {
  const edge = outset(outline, -4), out: P2[] = [];
  for (let m = 0; m * MODULE < wide; m++) for (const k of [2.6, MODULE - 2.6]) for (let v = PITCH / 2; v < deep; v += PITCH) { const p = world(from, m * MODULE + k, v); if (within(edge, ...p) && !taken(...p)) out.push(p); }
  return out;
}
/** Planted ground between the plaza and Harbor Drive; as in land.ts. */
export const VERGE = [185, 500, 710, 812] as const;
const SHEDS: readonly P2[] = [[531, 675], [476, 697]];
export const verge = (x: number, z: number): boolean => x > 185 && x < 710 && z + (x - 200) * 0.264 > 648 && z + (x - 230) * 0.289 < 812 && !within(outset(PLAZA, 1.5), x, z) && !within(outset(OPEN, 1.5), x, z) && !SHEDS.some(([a, b]) => Math.hypot(x - a, z - b) < 24);
const DECK_SPACES = spaces(PLAZA, [200, 657], 330, 160), OPEN_SPACES = spaces(OPEN, [509, 584], 100, 90);
/** A share of the spaces taken: fuller toward the terminal, as people park. */
export function plazaCars(): ParkedCar[] {
  const fill = (places: readonly P2[], y: number, full: number, seed: number) => { const n = park([{ x: 0, z: 0, y, bays: places.length, rows: 1, pitch: 1, row: 1, full }], seed); return n.map((c) => { const [x, z] = places[Math.floor(c.x)]!; return { ...c, x, z, h: TURN + (c.h > 0 ? 0 : Math.PI) }; }); };
  return [...fill(DECK_SPACES, DECK, 0.52, 4211), ...fill(OPEN_SPACES, GROUND, 0.8, 917)];
}
/** Floors people drive on: slab joints, a dark track down each lane, oil where engines stand, patches and stains. */
const floor = () => patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), {
  key: 'plaza-floor',
  color: `bool up = vWorld.y > 5.; vec2 q = vWorld.xz - (up ? vec2(200., 657.) : vec2(509., 584.)); q = vec2(q.x * ${C.toFixed(5)} + q.y * ${S.toFixed(5)}, q.y * ${C.toFixed(5)} - q.x * ${S.toFixed(5)});
    float m = mod(q.x, ${MODULE}), lane = abs(m - ${MODULE / 2}), bay = min(m, ${MODULE}. - m), v = mod(q.y, ${PITCH}) - ${PITCH / 2};
    float broad = texture2D(uNoise, vWorld.xz / 61.).g, mid = texture2D(uNoise, vWorld.xz / 13.).b, fine = texture2D(uNoise, vWorld.xz / 2.3).r, which = hash12(floor(vec2(q.x / ${MODULE / 2}, q.y / ${PITCH})) + 3.);
    diffuseColor.rgb *= .74 + .34 * broad + .2 * mid; diffuseColor.rgb *= mix(1., .86 + .28 * fine, shown(.3));
    diffuseColor.rgb *= 1. - (up ? .2 : .1) * ((1. - smoothstep(.1, .5, abs(lane - .85))) * .7 + (1. - smoothstep(.6, 3.4, lane)) * .5) * (.5 + mid);
    diffuseColor.rgb *= 1. - .5 * step(.35, which) * (1. - smoothstep(.1, .75, length(vec2((bay - 1.5) * .8, v)) + .35 * (mid - .5)));
    if (up) diffuseColor.rgb *= 1. - .4 * max(line(mod(q.x, 8.2) - 4.1, .03), line(mod(q.y, 10.) - 5., .03)); else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05), .6 * (1. - smoothstep(.004, .012, abs(texture2D(uNoise, vWorld.xz / 90.).b - .5))) * shown(.5));`.replaceAll(`${MODULE}.`, `${MODULE}`),
  // the lamps stand 32.8 m apart down every other lane, in two rows
  emissive: `if (uDark > .01) { bool up = vWorld.y > 5.; vec2 q = vWorld.xz - (up ? vec2(200., 657.) : vec2(509., 584.)); q = vec2(q.x * ${C.toFixed(5)} + q.y * ${S.toFixed(5)}, q.y * ${C.toFixed(5)} - q.x * ${S.toFixed(5)});
    float u = mod(q.x - 24. + 16.4, 32.8) - 16.4, a = u * u + (q.y - 28.) * (q.y - 28.), b = u * u + (q.y - 66.) * (q.y - 66.);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .93, .8) * uDark * (up ? .5 : .35) * (1. / (1. + a / 34.) + 1. / (1. + b / 34.) + .04); }`,
});
const heads: P2[] = [];
/** The lamps' own light, for the points that show from far off. */
export const plazaLamps = (): readonly StreetLamp[] => heads.map(([x, z]) => ({ x, y: DECK + 7.15 - LAMP_HEIGHT, z, ax: 0, az: 0, fast: false }));
export function plaza(): Group {
  heads.length = 0;
  const b = new Builder(), c = new Builder(), f = new Builder(); c.tag = 0;
  sweep(b, PLAZA, [0, -2], [{ out: 0, y: PLAZA_TOP, skin: 'deck', colour: [0.55, 0.54, 0.5] }, { out: -0.3, y: PLAZA_TOP, skin: 'plain', colour: CONCRETE }, { out: -0.3, y: DECK, skin: 'plain', colour: CONCRETE }], 0);
  lid(f, outset(PLAZA, -0.3), DECK, [0.36, 0.352, 0.33], 'plain');
  sweep(b, OPEN, [0, -2], [{ out: 0, y: GROUND, skin: 'plain', colour: CONCRETE }], 0); lid(f, OPEN, GROUND, TAR, 'plain');
  for (const [x, z] of STAIRS) { b.tag = skin('office'); b.box(x, DECK, z, 9, 5.2, 6, CONCRETE, TURN); b.tag = skin('plain'); b.box(x, DECK + 5.2, z, 10.4, 0.35, 7.4, PAINT, TURN); stair(c, [x, z]); }
  const line = ([x, z]: P2, y: number) => { for (const s of [-1, 1]) c.box(x - S * s * (PITCH / 2), y, z + C * s * (PITCH / 2), 5, 0.03, 0.11, PAINT, TURN); };
  for (const p of DECK_SPACES) line(p, DECK); for (const p of OPEN_SPACES) line(p, GROUND);
  for (const [a, d] of WELLS) { const L = Math.hypot(d[0] - a[0], d[1] - a[1]), h = Math.atan2(d[1] - a[1], d[0] - a[0]), x = (a[0] + d[0]) / 2, z = (a[1] + d[1]) / 2; c.box(x, DECK, z, L, 1.1, 4.6, CONCRETE, h); c.box(x, DECK + 1.1, z, L - 0.5, 0.03, 4.1, DARK, h); }
  // lamps down the middle of every other lane
  for (let u = 24; u < 300; u += MODULE * 2) for (const v of [28, 66]) { const [x, z] = world([200, 657], u, v); if (!within(outset(PLAZA, -6), x, z)) continue; c.tube(x, DECK, z, 0.11, 7, STEEL, 0.08, 6); c.box(x, DECK + 7, z, 2.6, 0.12, 0.4, STEEL, TURN); heads.push([x, z]); }
  const top = new Mesh(b.build(), facade()), paint = new Mesh(c.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { key: 'plain-worn', color: 'diffuseColor.rgb *= .85 + .28 * texture2D(uNoise, (vWorld.xz + vWorld.y) / 7.).b;' }));
  const ground = new Mesh(f.build(), floor()); ground.receiveShadow = true;
  top.castShadow = top.receiveShadow = paint.castShadow = paint.receiveShadow = true;
  return new Group().add(top, paint, ground);
}
