import { describe as group, expect, it } from 'vitest';
import { type Box, clearOf, covered, dotted, holds, onEdge, placeCard, placeLabels } from '../src/ui/layout.ts';

const free: Box = { x: 290, y: 56, w: 1140, h: 760 }, size = { w: 292, h: 240 };
const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const some = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
group('the card', () => {
  it('stays on the screen and never covers its plane', () => {
    const r = some(5);
    for (let i = 0; i < 3000; i++) {
      const p = { x: free.x + r() * free.w, y: free.y + r() * free.h, r: 14 + r() * 120 }, b = placeCard(p, size, free, [], null);
      expect(b.x).toBeGreaterThanOrEqual(free.x); expect(b.x + b.w).toBeLessThanOrEqual(free.x + free.w); expect(b.y).toBeGreaterThanOrEqual(free.y); expect(b.y + b.h).toBeLessThanOrEqual(free.y + free.h);
      expect(holds(b, p.x, p.y)).toBe(false);
    }
  });
  it('moves out of the way of a route', () => {
    const p = { x: 800, y: 400, r: 40 }, line = Array.from({ length: 40 }, (_, i) => [840 + i * 14, 400] as const);
    expect(placeCard(p, size, free, [], null).side).toBe('right'); const b = placeCard(p, size, free, line, null);
    expect(line.filter(([x, y]) => holds(b, x, y))).toHaveLength(0);
  });
  it('leaves a whole route in sight wherever there is room, even one that winds past every side of the plane', () => {
    const r = some(77); let clear = 0; const n = 400;
    for (let i = 0; i < n; i++) {
      const p = { x: free.x + r() * free.w, y: free.y + r() * free.h, r: 14 + r() * 60 }, line: [number, number][] = [[p.x, p.y]];
      for (let k = 0; k < 4; k++) { const [x, y] = line[line.length - 1]!; line.push(k % 2 ? [free.x + r() * free.w, y] : [x, free.y + r() * free.h]); }
      const dots = dotted(line, free), b = placeCard(p, size, free, dots, null); if (!covered(b, dots, 0)) clear++; expect(b.x).toBeGreaterThanOrEqual(free.x - 0.01); expect(b.y + b.h).toBeLessThanOrEqual(free.y + free.h + 0.01);
    }
    expect(clear / n).toBeGreaterThan(0.9);
  });
  it('keeps its side while a plane drifts', () => { const a = placeCard({ x: 1100, y: 400, r: 30 }, size, free, [], null); expect(placeCard({ x: 1106, y: 402, r: 30 }, size, free, [], a.side).side).toBe(a.side); });
});
group('the tags', () => {
  it('never overlap each other or a panel, with 25 planes crowded together', () => {
    const panel: Box = { x: 300, y: 600, w: 400, h: 80 };
    for (let s = 1; s < 60; s++) {
      const r = some(s * 91), list = Array.from({ length: 25 }, (_, i) => ({ id: `P${i}`, x: 700 + r() * 500, y: 300 + r() * 160, w: 80 + r() * 90, h: 24, lift: 18 }));
      const out = placeLabels(list, free, [panel], new Map()), boxes = out.map((o) => ({ x: o.x, y: o.y, w: list.find((l) => l.id === o.id)!.w, h: 24 }));
      boxes.forEach((a, i) => { expect(hit(a, panel)).toBe(false); boxes.slice(i + 1).forEach((b) => expect(hit(a, b)).toBe(false)); });
      expect(out[0]!.id).toBe('P0'); expect(out.length).toBeGreaterThan(12);
    }
  });
  it('stay where they were if they can', () => {
    const list = [{ id: 'A', x: 800, y: 400, w: 100, h: 24, lift: 18 }]; expect(placeLabels(list, free, [], new Map([['A', 4]]))[0]!.spot).toBe(4);
  });
});
group('pointers', () => {
  it('sit on the edge, toward the plane', () => { const e = onEdge(5000, 436, free); expect(e.x).toBeCloseTo(1430, 5); expect(e.y).toBeCloseTo(436, 5); expect(Math.abs(e.angle)).toBeLessThan(0.01); });
  it('find a clear place, or say there is none', () => {
    const b: Box = { x: 300, y: 400, w: 150, h: 32 }, c = clearOf(b, free, [{ x: 290, y: 380, w: 200, h: 90 }])!; expect(hit(c, { x: 290, y: 380, w: 200, h: 90 })).toBe(false);
    expect(clearOf(b, free, [free])).toBeNull();
  });
});
