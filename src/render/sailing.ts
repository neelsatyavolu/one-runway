// Boats under way on the bay: sails, motor yachts, the ferry and a grey ship, each on a course of its own.
import { type BufferGeometry, CatmullRomCurve3, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import type { P2 } from '../sim/geom.ts';
import { patch } from './shared.ts';
import { ATL, SFO } from './site.ts';
import { Builder, type RGB } from './solids.ts';

const SEA = -4.6, WHITE: RGB = [0.74, 0.74, 0.72], GREY: RGB = [0.33, 0.36, 0.38], DARK: RGB = [0.03, 0.035, 0.045], LIT = 2;
export type Kind = 'sail' | 'yacht' | 'ferry' | 'ship';
/** Closed courses, kept off the shore, the piers and the anchorage. `speed` in m/s. */
interface Course { kind: Kind; count: number; speed: number; at: readonly P2[] }
const SFO_COURSES: readonly Course[] = [
  { kind: 'sail', count: 4, speed: 2.6, at: [[4900, -900], [5700, -1500], [6500, -900], [6300, 100], [5400, 200]] },
  { kind: 'yacht', count: 2, speed: 7, at: [[4700, 1300], [6200, 1100], [7200, -600], [6500, -2200], [5400, -1900], [5100, 200]] },
  { kind: 'ship', count: 1, speed: 4.5, at: [[8500, 1500], [8600, 500], [8300, -3600], [8900, -3600], [9200, 500], [9000, 1500]] },
];
export const COURSES: readonly Course[] = ATL ? [] : SFO ? SFO_COURSES : [
  { kind: 'sail', count: 5, speed: 2.8, at: [[500, 1700], [1300, 1640], [2100, 1560], [2650, 1250], [2820, 1420], [2300, 1780], [1300, 1860], [600, 1860]] },
  { kind: 'sail', count: 3, speed: 2.4, at: [[2250, 1000], [2550, 900], [2800, 1010], [2720, 1160], [2420, 1190]] },
  { kind: 'yacht', count: 4, speed: 7.5, at: [[-500, 2250], [600, 1960], [1700, 1900], [2900, 1660], [3000, 1820], [1800, 2030], [600, 2080], [-400, 2420]] },
  { kind: 'ferry', count: 1, speed: 6, at: [[2960, 1560], [3010, 1860], [3270, 2300], [3370, 2290], [3110, 1830], [3060, 1560]] },
  { kind: 'ship', count: 1, speed: 4.5, at: [[-1050, 4300], [-900, 3200], [-350, 2560], [300, 2210], [820, 2110], [860, 2160], [380, 2290], [-250, 2660], [-800, 3260], [-950, 4300]] },
];
const LENGTH: Record<Kind, number> = { sail: 12, yacht: 16, ferry: 34, ship: 150 };

/** A sheet of cloth, seen from both sides. */
function cloth(b: Builder, p: readonly (readonly [number, number, number])[]): void {
  const v = p.map(([x, y, z]) => new Vector3(x, y, z)), n = v[1]!.clone().sub(v[0]!).cross(v[2]!.clone().sub(v[0]!)).normalize(), uv = [0, 0, 0, 0, 0, 0, 0, 0], c: RGB = [0.82, 0.81, 0.77];
  b.quad(v[0]!, v[1]!, v[2]!, v[2]!, n, c, uv); b.quad(v[2]!, v[1]!, v[0]!, v[0]!, n.clone().negate(), c, uv);
}
function shape(kind: Kind): BufferGeometry {
  const b = new Builder(), L = LENGTH[kind], hull = (wide: number, high: number, wall: RGB, deck: RGB) => b.prism([[L / 2, 0], [L * 0.26, wide / 2], [-L / 2, wide * 0.46], [-L / 2, -wide * 0.46], [L * 0.26, -wide / 2]], -0.6, high, wall, deck);
  if (kind === 'sail') {
    hull(3.6, 1.2, WHITE, [0.45, 0.36, 0.24]); b.box(-0.6, 1.2, 0, 4, 0.7, 1.8, WHITE); b.tube(0.9, 1.2, 0, 0.1, 16, [0.6, 0.6, 0.6], 0.06, 5);
    cloth(b, [[0.7, 2.6, 0], [-5, 2.7, 1.1], [0.7, 16.6, 0]]); cloth(b, [[1.1, 13.6, 0], [5.8, 1.6, 0], [0.4, 2.4, 1.3]]);
  } else if (kind === 'yacht') {
    hull(4.8, 1.8, WHITE, [0.5, 0.42, 0.3]); b.box(-1, 1.8, 0, 8.5, 1.5, 3.8, WHITE); b.tag = LIT; b.box(-0.8, 2.3, 0, 8.6, 0.7, 3.9, DARK); b.tag = 1; b.box(-1.8, 3.3, 0, 4.6, 1.2, 3, WHITE);
  } else if (kind === 'ferry') {
    hull(9, 2.2, [0.06, 0.12, 0.26], [0.4, 0.4, 0.38]); b.box(-1, 2.2, 0, 26, 2.7, 8, WHITE); b.box(-2, 4.9, 0, 22, 2.5, 7.4, WHITE); b.tag = LIT; b.box(-1, 3.1, 0, 26.1, 1.1, 8.1, DARK); b.box(-2, 5.8, 0, 22.1, 1, 7.5, DARK); b.tag = 1; b.box(6, 7.4, 0, 4, 2.2, 5, WHITE); b.tube(-6, 7.4, 0, 0.7, 2.6, [0.1, 0.15, 0.3]);
  } else {
    hull(18, 8, GREY, [0.25, 0.27, 0.28]); b.box(12, 8, 0, 34, 6, 15, GREY); b.box(15, 14, 0, 20, 6, 13, GREY); b.tag = LIT; b.box(18, 17, 0, 14.2, 1.2, 13.1, DARK); b.tag = 1; b.box(-28, 8, 0, 30, 6.5, 14, GREY);
    b.tube(6, 20, 0, 1.2, 15, GREY, 0.5, 6); b.box(6, 29, 0, 1.4, 0.8, 9, GREY); b.box(-10, 8, 0, 9, 11, 7, GREY); b.box(-24, 14.5, 0, 7, 6, 6, GREY); b.tube(47, 8, 0, 2.4, 2.6, GREY, 2, 8); b.box(51, 9.2, 0, 7, 0.5, 0.5, GREY);
  }
  return b.build();
}

interface Boat { kind: Kind; course: CatmullRomCurve3; length: number; s: number; speed: number; mesh: InstancedMesh; i: number; seed: number }
export class Sailing {
  readonly group = new Group(); private readonly boats: Boat[] = []; private readonly wake: InstancedMesh;
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly e = new Euler(); private readonly at = new Vector3(); private readonly to = new Vector3(); private readonly one = new Vector3(1, 1, 1); private readonly wide = new Vector3();
  private time = 0;
  constructor() {
    const paint = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), { key: 'boats', emissive: 'if (vColor.a > 1.5) totalEmissiveRadiance += vec3(1., .74, .42) * .9 * uDark;' });
    for (const kind of Object.keys(LENGTH) as Kind[]) {
      const mine = COURSES.filter((c) => c.kind === kind), mesh = new InstancedMesh(shape(kind), paint, mine.reduce((n, c) => n + c.count, 0)); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; this.group.add(mesh); let i = 0;
      for (const c of mine) { const course = curve(c.at), length = course.getLength(); for (let k = 0; k < c.count; k++, i++) this.boats.push({ kind, course, length, s: ((k + 0.37 * ((k * 7) % 3)) / c.count) * length, speed: c.speed * (0.92 + ((k * 0.37) % 0.16)), mesh, i, seed: i * 1.7 }); }
    }
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0); // astern of the origin, x from -1 to 0
    this.wake = new InstancedMesh(flat, patch(new MeshStandardMaterial({ color: 0xf2f7f7, roughness: 1, transparent: true, depthWrite: false }), {
      key: 'wake', color: `float back = 1. - vSurf.x, side = abs(vSurf.y - .5) * 2.; float arms = 1. - smoothstep(.0, .22, abs(side - .12 - back * .8)), churn = (1. - smoothstep(.0, .3 + .2 * back, side)) * .8;
        diffuseColor.a = min(.85, max(arms * .7, churn) * pow(1. - back, 1.2) * (.5 + 1.3 * texture2D(uNoise, vWorld.xz / 7.).r)) * (1. - .82 * uDark);`,
    }), this.boats.length); this.wake.instanceMatrix.setUsage(DynamicDrawUsage); this.wake.frustumCulled = false; this.wake.renderOrder = 2; this.group.add(this.wake);
    this.update(0);
  }
  update(passed: number): void {
    const dt = Math.max(0, passed); this.time += dt; // the first frame can come out a hair before the clock started
    this.boats.forEach((b, n) => {
      b.s = (b.s + b.speed * dt) % b.length; const u = b.s / b.length; b.course.getPointAt(u, this.at); b.course.getPointAt((u + 12 / b.length) % 1, this.to);
      const h = Math.atan2(this.to.z - this.at.z, this.to.x - this.at.x), L = LENGTH[b.kind], small = b.kind === 'ship' ? 0.1 : 1, t = this.time + b.seed;
      this.at.y = SEA + Math.sin(t * 0.9) * 0.12 * small;
      this.q.setFromEuler(this.e.set((b.kind === 'sail' ? 0.16 : 0) + Math.sin(t * 0.8) * 0.03 * small, -h, Math.sin(t * 1.1) * 0.02 * small, 'YXZ'));
      b.mesh.setMatrixAt(b.i, this.m.compose(this.at, this.q, this.one));
      this.at.y = SEA + 0.12; this.at.x += Math.cos(h) * L * 0.3; this.at.z += Math.sin(h) * L * 0.3;
      this.wake.setMatrixAt(n, this.m.compose(this.at, this.q.setFromEuler(this.e.set(0, -h, 0)), this.wide.set(L * 1.1 + b.speed * 9, 1, L * 0.35 + b.speed * 2.4)));
    });
    for (const c of this.group.children) (c as InstancedMesh).instanceMatrix.needsUpdate = true;
  }
}
export const curve = (at: readonly P2[]): CatmullRomCurve3 => { const c = new CatmullRomCurve3(at.map(([x, z]) => new Vector3(x, SEA, z)), true, 'centripetal'); c.arcLengthDivisions = 600; return c; };
