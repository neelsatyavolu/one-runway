// Small helpers for building shapes out of boxes, cylinders and extruded outlines, merged into one mesh.
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, BoxGeometry, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';

export type RGB = readonly [number, number, number];
const m = new Matrix4(), q = new Quaternion(), e = new Euler(), one = new Vector3(), at = new Vector3();

const UNIT = new BoxGeometry(1, 1, 1), CORNERS = UNIT.getAttribute('position').array, FACING = UNIT.getAttribute('normal').array, ORDER = [...UNIT.index!.array];
/** Collects triangles with normals, a colour and two numbers per corner. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = []; private ix: number[] = [];
  /** Rides along as the colour's fourth number, for shaders that want it. */
  tag = 1;
  private tags: number[] = [];
  get empty(): boolean { return !this.ix.length; }

  /** `own` keeps the shape's texture coordinates. */
  add(g: BufferGeometry, colour: RGB, matrix?: Matrix4, u = 0, own = false): this {
    if (matrix) g.applyMatrix4(matrix);
    const base = this.p.length / 3, pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = own ? g.getAttribute('uv') : null;
    for (let i = 0; i < pos.count; i++) { this.p.push(pos.getX(i), pos.getY(i), pos.getZ(i)); this.n.push(nor.getX(i), nor.getY(i), nor.getZ(i)); this.c.push(...colour); if (uv) this.u.push(uv.getX(i), uv.getY(i)); else this.u.push(u, 0); this.tags.push(this.tag); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(base + g.index.getX(i)); else for (let i = 0; i < pos.count; i++) this.ix.push(base + i);
    return this;
  }
  /** A box resting at (x, y, z), its length along the heading. */
  box(x: number, y: number, z: number, long: number, high: number, wide: number, colour: RGB, turn = 0, u = 0): this {
    const base = this.p.length / 3, c = Math.cos(turn), s = Math.sin(turn); // straight from the unit box: there are tens of thousands of these
    for (let i = 0; i < 72; i += 3) {
      const px = CORNERS[i]! * long, pz = CORNERS[i + 2]! * wide, nx = FACING[i]!, nz = FACING[i + 2]!;
      this.p.push(x + px * c - pz * s, y + high / 2 + CORNERS[i + 1]! * high, z + px * s + pz * c); this.n.push(nx * c - nz * s, FACING[i + 1]!, nx * s + nz * c); this.c.push(colour[0], colour[1], colour[2]); this.u.push(u, 0); this.tags.push(this.tag);
    }
    for (const i of ORDER) this.ix.push(base + i); return this;
  }
  tube(x: number, y: number, z: number, r: number, high: number, colour: RGB, top = r, sides = 10, u = 0): this {
    return this.add(new CylinderGeometry(top, r, high, sides), colour, m.compose(at.set(x, y + high / 2, z), q.identity(), one.set(1, 1, 1)), u);
  }
  wheel(x: number, z: number, r: number, wide: number, colour: RGB = [0.02, 0.02, 0.02]): this {
    return this.add(new CylinderGeometry(r, r, wide, 10), colour, m.compose(at.set(x, r, z), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), one.set(1, 1, 1)));
  }
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, normal: Vector3, colour: RGB, uv: readonly number[]): this {
    const base = this.p.length / 3;
    [a, b, c, d].forEach((v, i) => { this.p.push(v.x, v.y, v.z); this.n.push(normal.x, normal.y, normal.z); this.c.push(...colour); this.u.push(uv[i * 2]!, uv[i * 2 + 1]!); this.tags.push(this.tag); });
    this.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }
  /** Walls and a flat roof over an outline. Wall uv: metres along, metres up (or from `low` to `high`). Roof uv: -1, seed. */
  prism(outline: readonly (readonly [number, number])[], y0: number, y1: number, wall: RGB, roof: RGB, seed = 0, low = 0, high = y1 - y0): this {
    const pts = outline.map(([x, z]) => new Vector2(x, z));
    if (ShapeUtils.area(pts) < 0) pts.reverse(); // counted anticlockwise in x, z
    let along = seed * 7;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!, L = a.distanceTo(b); if (L < 0.05) continue;
      const nx = (b.y - a.y) / L, nz = -(b.x - a.x) / L;
      this.quad(new Vector3(a.x, y0, a.y), new Vector3(a.x, y1, a.y), new Vector3(b.x, y1, b.y), new Vector3(b.x, y0, b.y), new Vector3(nx, 0, nz), wall, [along, low, along, high, along + L, high, along + L, low]);
      along += L;
    }
    const base = this.p.length / 3;
    for (const v of pts) { this.p.push(v.x, y1, v.y); this.n.push(0, 1, 0); this.c.push(...roof); this.u.push(-1, seed); this.tags.push(this.tag); }
    for (const [a, b, c] of ShapeUtils.triangulateShape(pts, [])) this.ix.push(base + a!, base + c!, base + b!);
    return this;
  }
  /** A flat face over an outline given anticlockwise in x, z. */
  face(outline: readonly (readonly [number, number])[], y: number, colour: RGB): this {
    const base = this.p.length / 3;
    for (const [x, z] of outline) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.c.push(...colour); this.u.push(x, z); this.tags.push(this.tag); }
    for (const [a, b, c] of ShapeUtils.triangulateShape(outline.map(([x, z]) => new Vector2(x, z)), [])) this.ix.push(base + a!, base + c!, base + b!);
    return this;
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    const c = new Float32Array(this.tags.length * 4); for (let i = 0; i < this.tags.length; i++) { c[i * 4] = this.c[i * 3]!; c[i * 4 + 1] = this.c[i * 3 + 1]!; c[i * 4 + 2] = this.c[i * 3 + 2]!; c[i * 4 + 3] = this.tags[i]!; }
    g.setAttribute('color', new BufferAttribute(c, 4)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(this.p.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.ix), 1) : new BufferAttribute(new Uint16Array(this.ix), 1));
    return g;
  }
}
const c = new Color();
export const hex = (h: string): RGB => { c.set(h); return [c.r, c.g, c.b]; };
/** The outline moved outwards by d. */
export function outset(outline: readonly (readonly [number, number])[], d: number): [number, number][] {
  const n = outline.length, sign = ShapeUtils.area(outline.map(([x, z]) => new Vector2(x, z))) < 0 ? -1 : 1;
  return outline.map((p, i) => {
    const a = outline[(i + n - 1) % n]!, b = outline[(i + 1) % n]!;
    const u = new Vector2(p[0] - a[0], p[1] - a[1]).normalize(), v = new Vector2(b[0] - p[0], b[1] - p[1]).normalize();
    const nx = (u.y + v.y) * sign, nz = -(u.x + v.x) * sign, l = Math.hypot(nx, nz) || 1, k = d / Math.max(0.45, l / 2);
    return [p[0] + (nx / l) * k, p[1] + (nz / l) * k];
  });
}
