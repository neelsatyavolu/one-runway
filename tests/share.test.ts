import { BoxGeometry, InstancedBufferAttribute, Mesh } from 'three';
import { expect, it } from 'vitest';
import { repeating, share } from '../src/render/share.ts';

const corners = (g: BoxGeometry | ReturnType<BoxGeometry['toNonIndexed']>) => Array.from({ length: g.index?.count ?? g.attributes.position!.count }, (_, i) => { const v = g.index?.getX(i) ?? i; return ['position', 'normal', 'uv'].map((k) => { const a = g.attributes[k]!; return Array.from({ length: a.itemSize }, (_, j) => a.getComponent(v, j)).join(); }).join('|'); });
it('joins corners that are the same, and changes nothing else', () => {
  const g = new BoxGeometry(2, 3, 4, 2, 2, 2).toNonIndexed(), was = corners(g); share(g);
  expect(g.attributes.position!.count).toBe(54); expect(g.index!.count).toBe(was.length); expect(corners(g)).toEqual(was);
});
it('leaves alone what belongs to each copy, and shapes that share already', () => {
  const g = new BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), tint = new InstancedBufferAttribute(new Float32Array(6), 3); g.setAttribute('tint', tint); for (const x of repeating(new Mesh(g))) share(x); expect(g.attributes.tint).toBe(tint); expect(g.attributes.position!.count).toBeLessThan(120);
  const h = new BoxGeometry(1, 1, 1, 3, 3, 3), at = h.attributes.position; for (const x of repeating(new Mesh(h))) share(x); expect(h.attributes.position).toBe(at);
});
