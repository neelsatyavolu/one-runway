import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { covered, Line, round } from '../src/render/trains.ts';
import { type Rails, viaducts } from '../src/render/viaducts.ts';

const rails = JSON.parse(readFileSync('public/world-sfo/rails.json', 'utf8')) as Rails, flat = () => 3;
it('sets off gently, keeps to its speed and stops on the mark', () => {
  let was = 0, v = 0; for (let t = 0; t < 60; t += 0.1) { const s = covered(t, 500, 13), now = (s - was) / 0.1; expect(now).toBeLessThan(13.01); expect(now).toBeGreaterThanOrEqual(-1e-9); expect(Math.abs(now - v)).toBeLessThan(0.12); was = s; v = now; }
  expect(covered(1e4, 500, 13)).toBe(500);
});
const lines = rails.mover.map((r) => { const line = new Line(r.p, flat, !r.back); return { line, r, way: round(r.stops, line.length - 2 * r.back, 13.3) }; });
it('runs both people mover lines round after round without a jump', () => {
  for (const { line, way } of lines) {
    const was = line.put(way.at(0), new Vector3()), now = new Vector3();
    for (let t = 0.5; t < way.period * 2.2; t += 0.5) { line.put(way.at(t), now); expect(now.distanceTo(was)).toBeLessThan(6.8); was.copy(now); }
  }
});
it('never has one train inside another', () => {
  const trains = lines.flatMap(({ line, way }, k) => { const n = k ? 5 : 2; return Array.from({ length: n }, (_, i) => ({ line, at: (t: number) => way.at(t + (i * way.period) / n + k * 47) })); });
  for (let t = 0; t < 3000; t += 3) { const at = trains.map((x) => x.line.put(x.at(t), new Vector3())); at.forEach((a, i) => { for (const b of at.slice(i + 1)) expect(a.distanceTo(b)).toBeGreaterThan(3.2); }); }
});
it('keeps every line on its deck', () => {
  expect(rails.columns.length % 6).toBe(0); expect(rails.columns.length).toBeGreaterThan(1800);
  for (const r of rails.mover) for (let i = 2; i < r.p.length; i += 3) { expect(r.p[i]).toBeGreaterThan(6); expect(r.p[i]).toBeLessThan(24); }
});
it('winds every face of the decks the way it looks', () => {
  const g = viaducts({ ...rails, tracks: rails.tracks.slice(0, 3), columns: rails.columns.slice(0, 12) }, flat).geometry, p = g.attributes.position!, n = g.attributes.normal!, i = g.index!, at = (k: number) => new Vector3().fromBufferAttribute(p, i.getX(k)); let wrong = 0;
  for (let k = 0; k < i.count; k += 3) { const a = at(k), face = at(k + 1).sub(a).cross(at(k + 2).sub(a)); if (face.length() > 1e-4 && face.dot(new Vector3().fromBufferAttribute(n, i.getX(k))) < 0) wrong++; }
  expect(wrong).toBe(0);
});
