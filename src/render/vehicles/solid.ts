// From Flightline, with lamps marked so they can shine at night.
// Solids with a colour per corner and a mark for the faces that take the car's paint, shaded
// smooth across gentle turns and sharp at edges. +x is forward, y up, z to the right; metres, wheels resting on y = 0.
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type V = [number, number, number];

/** A paint colour, or null for the faces that take each vehicle's own paint. */
export type Tone = string | null;

/** A cut across a body at `x`: its right side from the floor to the top, as [y, z]. */
export interface Section { x: number; side: readonly [number, number][] }

export interface Shape {
  quad(a: V, b: V, c: V, d: V, tone: Tone): void;
  triangle(a: V, b: V, c: V, tone: Tone): void;
  /** A box between two corners, without its underside. */
  box(x: [number, number], y: [number, number], z: [number, number], tone: Tone, top?: Tone): void;
  /** A body whose side view is `roof` (front to back) above a flat floor; narrower at the floor. */
  hull(roof: readonly [number, number][], floor: number, halfFloor: number, half: number, tone: Tone): void;
  /** Windows all round under a painted roof: the base and top are [back, front] along x. */
  cabin(base: [number, number], top: [number, number], y: [number, number], half: [number, number], glass: string): void;
  /** A body drawn through cuts listed front to back, the left side mirroring the right, ends closed. */
  loft(sections: readonly Section[], tone: Tone): void;
  /** The dark opening round a wheel, flat on the side of a body: a half disc facing out. */
  arch(x: number, z: number, y: number, radius: number, tone: string): void;
  /** A wheel as a prism across the car, its outer face `hub` coloured. */
  wheel(x: number, z: number, radius: number, width: number, sides: number): void;
  build(): BufferGeometry;
}

export const TYRE = '#0e0e0f';
export const HUB = '#a4a8ad';
export const GLASS = '#1c2a35';
export const LAMP = '#eef1f3';
export const TAIL = '#8c0d10';
const WELL = '#5c6065'; // between the spokes
const CREASE_RAD = (38 * Math.PI) / 180; // faces meeting more sharply keep their edge

export function createShape(): Shape {
  const positions: number[] = [];
  const colours: number[] = [];
  const paint: number[] = [];
  const gloss: number[] = [];
  const lamp: number[] = [];
  const colour = new Color();

  const triangle: Shape['triangle'] = (a, b, c, tone) => {
    colour.set(tone ?? '#ffffff');
    for (const p of [a, b, c]) {
      positions.push(...p);
      colours.push(colour.r, colour.g, colour.b);
      paint.push(tone === null ? 1 : 0);
      gloss.push(tone === GLASS ? 1 : 0);
      lamp.push(tone === LAMP ? 1 : tone === TAIL ? 2 : 0);
    }
  };
  /** Corners anticlockwise as seen from outside. */
  const quad: Shape['quad'] = (a, b, c, d, tone) => {
    triangle(a, b, c, tone);
    triangle(a, c, d, tone);
  };

  const box: Shape['box'] = ([x0, x1], [y0, y1], [z0, z1], tone, top = tone) => {
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tone);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tone);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tone);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tone);
  };

  const hull: Shape['hull'] = (roof, floor, halfFloor, half, tone) => {
    for (let i = 0; i + 1 < roof.length; i++) {
      const [x1, y1] = roof[i]!; // nearer the front
      const [x0, y0] = roof[i + 1]!;
      quad([x0, y0, half], [x1, y1, half], [x1, y1, -half], [x0, y0, -half], tone);
      quad([x0, floor, halfFloor], [x1, floor, halfFloor], [x1, y1, half], [x0, y0, half], tone);
      quad([x1, floor, -halfFloor], [x0, floor, -halfFloor], [x0, y0, -half], [x1, y1, -half], tone);
    }
    const [front, frontTop] = roof[0]!;
    const [back, backTop] = roof[roof.length - 1]!;
    quad([front, floor, halfFloor], [front, floor, -halfFloor], [front, frontTop, -half], [front, frontTop, half], tone);
    quad([back, floor, -halfFloor], [back, floor, halfFloor], [back, backTop, half], [back, backTop, -half], tone);
  };

  const cabin: Shape['cabin'] = ([bb, bf], [tb, tf], [y0, y1], [h0, h1], glass) => {
    quad([bf, y0, h0], [bf, y0, -h0], [tf, y1, -h1], [tf, y1, h1], glass);
    quad([bb, y0, -h0], [bb, y0, h0], [tb, y1, h1], [tb, y1, -h1], glass);
    quad([bb, y0, h0], [bf, y0, h0], [tf, y1, h1], [tb, y1, h1], glass);
    quad([bf, y0, -h0], [bb, y0, -h0], [tb, y1, -h1], [tf, y1, -h1], glass);
    quad([tb, y1, h1], [tf, y1, h1], [tf, y1, -h1], [tb, y1, -h1], null);
  };

  const loft: Shape['loft'] = (sections, tone) => {
    const right = ({ x, side }: Section, i: number): V => [x, side[i]![0], side[i]![1]];
    const left = ({ x, side }: Section, i: number): V => [x, side[i]![0], -side[i]![1]];
    const top = sections[0]!.side.length - 1;
    for (let k = 0; k + 1 < sections.length; k++) {
      const [ahead, behind] = [sections[k]!, sections[k + 1]!];
      for (let i = 0; i < top; i++) {
        quad(right(behind, i), right(ahead, i), right(ahead, i + 1), right(behind, i + 1), tone);
        quad(left(ahead, i), left(behind, i), left(behind, i + 1), left(ahead, i + 1), tone);
      }
      quad(right(behind, top), right(ahead, top), left(ahead, top), left(behind, top), tone);
    }
    const [first, last] = [sections[0]!, sections[sections.length - 1]!];
    for (let i = 0; i < top; i++) {
      quad(right(first, i), left(first, i), left(first, i + 1), right(first, i + 1), tone);
      quad(left(last, i), right(last, i), right(last, i + 1), left(last, i + 1), tone);
    }
  };

  const ARCH_STEPS = 6;
  const arch: Shape['arch'] = (x, z, y, radius, tone) => {
    const at = (i: number): V => {
      const angle = (i / ARCH_STEPS) * Math.PI;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
    };
    for (let i = 0; i < ARCH_STEPS; i++) {
      if (z >= 0) triangle([x, y, z], at(i), at(i + 1), tone);
      else triangle([x, y, z], at(i + 1), at(i), tone);
    }
  };

  const wheel: Shape['wheel'] = (x, z, radius, width, sides) => {
    const out = z >= 0 ? 1 : -1;
    const inner = z - (out * width) / 2;
    const outer = z + (out * width) / 2;
    const at = (i: number, depth: number, share: number): V => {
      const angle = (i / sides) * Math.PI * 2;
      return [x + Math.cos(angle) * radius * share, radius + Math.sin(angle) * radius * share, depth];
    };
    /** A band between two rings, facing out of the vehicle (or round, for the tread). */
    const band = (i: number, d0: number, r0: number, d1: number, r1: number, tone: string) => {
      const corners: [V, V, V, V] = [at(i, d0, r0), at(i + 1, d0, r0), at(i + 1, d1, r1), at(i, d1, r1)];
      if (out > 0) quad(...corners, tone);
      else quad(corners[1], corners[0], corners[3], corners[2], tone);
    };
    const cap = (i: number, depth: number, share: number, tone: string) => {
      if (out > 0) triangle([x, radius, depth], at(i, depth, share), at(i + 1, depth, share), tone);
      else triangle([x, radius, depth], at(i + 1, depth, share), at(i, depth, share), tone);
    };
    for (let i = 0; i < sides; i++) {
      band(i, inner, 1, outer - out * 0.05, 1, TYRE); // tread
      band(i, outer - out * 0.05, 1, outer, 0.82, TYRE); // shoulder and side wall
      band(i, outer, 0.82, outer + out * 0.006, 0.6, HUB); // rim
      cap(i, outer + out * 0.006, 0.6, i % 2 === 0 ? HUB : WELL); // spokes
      if (out > 0) triangle([x, radius, inner], at(i + 1, inner, 1), at(i, inner, 1), TYRE); else triangle([x, radius, inner], at(i, inner, 1), at(i + 1, inner, 1), TYRE); // the back of it
    }
  };

  return {
    quad, triangle, box, hull, cabin, loft, arch, wheel,
    build: () => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
      geometry.setAttribute('paint', new BufferAttribute(new Float32Array(paint), 1));
      geometry.setAttribute('lamp', new BufferAttribute(new Float32Array(lamp), 1));
      geometry.setAttribute('gloss', new BufferAttribute(new Float32Array(gloss), 1));
      const shaded = toCreasedNormals(geometry, CREASE_RAD);
      shaded.computeBoundingSphere();
      return shaded;
    },
  };
}
