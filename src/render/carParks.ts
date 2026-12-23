// The open car parks of the city round the airport: marked asphalt in each mapped outline, and cars that never move.
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, ShapeUtils, Vector2 } from 'three';
import { PAINT, plain } from './cars.ts';
import { patch } from './shared.ts';
import { Set3, tint, unlit } from './vehicles/fleet.ts';

type Ring = readonly number[];
/** `p` outline, `h` holes, `t` the way the rows run, `x` and `z` where they begin along and across that way; cars are x, z in decimetres and heading in hundredths. */
export interface CarParks { lots: readonly { p: Ring; h: readonly Ring[]; t: number; x: number; z: number }[]; cars: readonly number[] }
const CELL = 800, LONGEST = 24, LIFT = 0.05;
type Height = (x: number, z: number) => number;

function surface(lots: CarParks['lots'], height: Height): Mesh {
  const at: number[] = [], uv: number[] = [], ring = (r: Ring) => Array.from({ length: r.length / 2 }, (_, i) => new Vector2(r[i * 2], r[i * 2 + 1]));
  for (const l of lots) {
    const c = Math.cos(l.t), s = Math.sin(l.t), outer = ring(l.p), holes = l.h.map(ring), all = [...outer, ...holes.flat()];
    const put = (v: Vector2) => { at.push(v.x, height(v.x, v.y) + LIFT, v.y); uv.push(v.x * c + v.y * s - l.x, -v.x * s + v.y * c - l.z); };
    // halve the longest side until each piece lies on the ground: small enough, and nothing standing up through it
    const flat = (a: Vector2, b: Vector2, d: Vector2) => {
      const A = height(a.x, a.y), B = height(b.x, b.y), D = height(d.x, d.y);
      return [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.34, 0.33, 0.33]].every(([i, j, k]) => height(a.x * i! + b.x * j! + d.x * k!, a.y * i! + b.y * j! + d.y * k!) - (A * i! + B * j! + D * k!) < LIFT * 0.7);
    };
    const lay = (a: Vector2, b: Vector2, d: Vector2, deep: number): void => {
      const ab = a.distanceTo(b), bd = b.distanceTo(d), da = d.distanceTo(a), most = Math.max(ab, bd, da);
      if (most < 4 || deep > 30 || (most < LONGEST && flat(a, b, d))) { put(a); put(d); put(b); return; }
      if (ab < most) { if (bd === most) lay(b, d, a, deep + 1); else lay(d, a, b, deep + 1); return; }
      const m = a.clone().add(b).multiplyScalar(0.5); lay(a, m, d, deep + 1); lay(m, b, d, deep + 1);
    };
    for (const [i, j, k] of ShapeUtils.triangulateShape(outer, holes) as [number, number, number][]) lay(all[i]!, all[j]!, all[k]!, 0);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = patch(new MeshStandardMaterial({ roughness: 0.93, side: 2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), {
    key: 'car-parks', normal: 'if (!gl_FrontFacing) normal = -normal;',
    // two rows of bays either side of an aisle, every 17 m, as tools/build_lots.py parks the cars
    color: `float v = mod(vSurf.y, 17.), n = texture2D(uNoise, vWorld.xz / 5.).r, wide = texture2D(uNoise, vWorld.xz / 61.).b;
      float bays = step(.4, v) * step(v, 5.6) + step(11.6, v) * step(v, 16.8); vec3 tar = vec3(.115, .115, .114) * (.68 + .3 * n + .4 * wide); tar *= 1. - .22 * bays * smoothstep(.45, .7, texture2D(uNoise, vWorld.xz / 2.3).r);
      diffuseColor.rgb = mix(tar, vec3(.52), .8 * bays * stripe(vSurf.x - .15, 2.7, 0., .11));`,
    emissive: 'if (uDark > .01) { vec2 q = mod(vSurf.xy, vec2(42., 34.)) - vec2(21., 17.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .82, .58) * uDark * (1.3 * exp(-dot(q, q) / 130.) + .12); }',
  });
  const mesh = new Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
function parked(cars: readonly number[], height: Height, share: number): Group {
  const cells = new Map<string, number[]>(), out = new Group();
  for (let i = 0; i < cars.length; i += 3) { if (((i / 3) * 0.618) % 1 >= share) continue; const k = `${Math.floor(cars[i]! / 10 / CELL)},${Math.floor(cars[i + 1]! / 10 / CELL)}`; const cell = cells.get(k); if (cell) cell.push(i); else cells.set(k, [i]); }
  for (const list of cells.values()) {
    const set = new Set3(plain(), list.length, false);
    for (const i of list) { const x = cars[i]! / 10, z = cars[i + 1]! / 10; set.put(x, z, cars[i + 2]! / 100, unlit(tint(PAINT[(i * 7 + Math.floor(Math.abs(x))) % PAINT.length]!)), height(x, z) + LIFT); }
    set.done(); set.mesh.computeBoundingSphere(); set.mesh.frustumCulled = true; out.add(set.mesh);
  }
  return out;
}
export const carParks = (file: CarParks, height: Height, share: number): Group => new Group().add(surface(file.lots, height), parked(file.cars, height, share));
