import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type P = [number, number];
const read = (f: string) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')), things = read('public/world-sfo/things.json') as { grove: number[]; stores: number[] };
const net = read('data/ksfo/network.json') as { nodes: Record<string, P>; edges: { a: string; b: string; bends: P[] }[]; stands: { x?: number; z?: number }[] };
const legs = net.edges.flatMap((e) => { const l = [net.nodes[e.a]!, ...e.bends, net.nodes[e.b]!]; return l.slice(1).map((q, i) => [l[i]!, q] as const); });
const off = (x: number, z: number) => Math.min(...legs.map(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }));

describe('what stands about at San Francisco', () => {
  it('has whole trees and containers', () => { expect(things.grove.length % 4).toBe(0); expect(things.grove.length / 4).toBeGreaterThan(800); expect(things.stores.length % 5).toBe(0); expect(things.stores.length / 5).toBeGreaterThan(400); });
  it('keeps every tree and container off the taxiways', () => {
    for (let i = 0; i < things.grove.length; i += 4) expect(off(things.grove[i]!, things.grove[i + 1]!), `tree at ${things.grove[i]}, ${things.grove[i + 1]}`).toBeGreaterThan(24);
    for (let i = 0; i < things.stores.length; i += 5) expect(off(things.stores[i]!, things.stores[i + 1]!), `container at ${things.stores[i]}, ${things.stores[i + 1]}`).toBeGreaterThan(20);
  });
});
