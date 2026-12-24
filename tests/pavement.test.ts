import { expect, it } from 'vitest';
import { paved } from '../src/render/clear.ts';
import { CONNECTORS, EDGES, LINES, onLine, outward, STANDS, type Connector } from '../src/sim/network.ts';
import { findRoute } from '../src/sim/routes.ts';
import type { P2 } from '../src/sim/geom.ts';

const HALF = 6; // metres from the line to the outer wheels of the widest gear, and a little over
const runway = (x: number, z: number) => LINES.some((l) => { const [s, t] = onLine(l, x, z); return s > -60 && s < l.length + 60 && Math.abs(t) <= l.width / 2; });
const firm = (x: number, z: number) => paved(x, z) || runway(x, z);
/** Points along a line where a wheel to either side would be on the grass. */
const soft = (points: readonly P2[]): string[] => points.slice(1).flatMap((b, i) => {
  const a = points[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L] as const, out: string[] = [];
  for (let d = 0; d <= L; d += 3) for (const k of [-HALF, 0, HALF]) { const x = a[0] + u[0] * d - u[1] * k, z = a[1] + u[1] * d + u[0] * k; if (!firm(x, z)) out.push(`${x.toFixed()},${z.toFixed()}`); }
  return out;
});

it('keeps every taxiway, and every way on, off and over the runways, on the pavement', () => {
  const bad: string[] = [], look = (name: string, points: readonly P2[]) => { const s = soft(points); if (s.length) bad.push(`${name} at ${s[0]}`); };
  for (const e of EDGES) look(`${e.a} to ${e.b}`, e.points);
  for (const c of Object.values(CONNECTORS)) {
    for (const [end, path] of Object.entries(c.entries)) look(`${c.id} onto ${end}`, [c.hold, ...path!]);
    for (const [end, x] of Object.entries(c.exits)) look(`${end} off at ${c.id}`, [...x!.path, c.hold]);
  }
  expect(bad).toEqual([]);
});

it('paints each hold line square across its taxiway, all of it on the pavement', () => {
  const ends = (c: Connector) => { const n = outward(c); return [-13, 13].map((k): P2 => [c.hold[0] - n[1] * k, c.hold[1] + n[0] * k]); };
  expect(Object.values(CONNECTORS).filter((c) => !ends(c).every(([x, z]) => firm(x, z))).map((c) => c.id)).toEqual([]);
});

it('lets the widest plane of every gate reach it from any way off on its side, over no runway', () => {
  const bad: string[] = [], beyond = (l: (typeof LINES)[number], at: P2) => Math.sign(onLine(l, ...at)[1]);
  for (const c of Object.values(CONNECTORS)) for (const x of Object.values(c.exits)) for (const s of Object.values(STANDS)) {
    if (LINES.some((l) => l.u[0] === 1 && beyond(l, c.hold) !== beyond(l, s.stop))) continue;
    const a = x!.path.at(-1)!, r = findRoute({ from: `H:${c.id}`, heading: Math.atan2(c.hold[1] - a[1], c.hold[0] - a[0]), to: s.node, span: s.span });
    if (!r) bad.push(`${c.id} to ${s.id}`);
  }
  expect(bad).toEqual([]);
});
