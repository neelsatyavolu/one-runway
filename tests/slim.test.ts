import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, SphereGeometry } from 'three';
import { expect, it } from 'vitest';
import { bounds } from '../src/render/shed.ts';
import { slim } from '../src/render/slim.ts';

it('packs directions and colours without a change anyone could see', () => {
  const g = new SphereGeometry(5, 20, 20), n = g.attributes.normal!.clone(), count = n.count, colour = Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? i % 37 : (i % 100) / 100));
  g.setAttribute('color', new BufferAttribute(colour.slice(), 4)); g.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2)); slim(g);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) expect(Math.abs(g.attributes.normal!.getComponent(i, k) - n.getComponent(i, k))).toBeLessThan(5e-5);
  for (let i = 0; i < count; i++) { expect(g.attributes.color!.getW(i)).toBe(colour[i * 4 + 3]); expect(Math.abs(g.attributes.color!.getX(i) - colour[i * 4]!)).toBeLessThan(5e-4); }
  expect(g.attributes.uv).toBeUndefined();
});
it('leaves alone surface places in use, directions longer than one, and what belongs to each copy', () => {
  const g = new BufferGeometry(), uv = new BufferAttribute(new Float32Array([0, 0, 1, 0]), 2), long = new BufferAttribute(new Float32Array([0, 2, 0, 0, 1, 0]), 3), tint = new InstancedBufferAttribute(new Float32Array(8), 4);
  g.setAttribute('uv', uv); g.setAttribute('normal', long); g.setAttribute('color', tint); slim(g); expect([g.attributes.uv, g.attributes.normal, g.attributes.color]).toEqual([uv, long, tint]);
});
it('finds the same box and ball round a shape as three.js', () => {
  const g = new SphereGeometry(5, 9, 7).translate(3, -8, 20).scale(1, 2, 0.3), h = g.clone(); bounds(g); h.computeBoundingBox(); h.computeBoundingSphere();
  expect(g.boundingBox!.min.distanceTo(h.boundingBox!.min) + g.boundingBox!.max.distanceTo(h.boundingBox!.max)).toBeLessThan(1e-9); expect(g.boundingSphere!.center.distanceTo(h.boundingSphere!.center) + Math.abs(g.boundingSphere!.radius - h.boundingSphere!.radius)).toBeLessThan(1e-6);
});
