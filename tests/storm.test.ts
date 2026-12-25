import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BufferGeometry, Mesh, Scene, Vector3, Vector4 } from 'three';

// only Atlanta has thunderstorms
type Storm = typeof import('../src/sim/storm.ts'); type Bolt = typeof import('../src/render/lightning.ts');
let storm: Storm, bolt: Bolt, share: typeof import('../src/render/share.ts');
beforeAll(async () => { vi.stubEnv('AIRPORT', 'katl'); vi.resetModules(); storm = await import('../src/sim/storm.ts'); bolt = await import('../src/render/lightning.ts'); share = await import('../src/render/share.ts'); });
afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('lightning', () => {
  it('strikes in heavy rain only', () => {
    expect(storm.strikes(7, 0.4, 0, 3600)).toHaveLength(0);
    const hard = storm.strikes(7, 0.9, 0, 3600).length; expect(hard).toBeGreaterThan(90); expect(hard).toBeLessThanOrEqual(180);
  });
  it('strikes at the same moments however the time is cut up', () => {
    const whole = storm.strikes(7, 0.85, 1000, 1600), bits = Array.from({ length: 6000 }, (_, i) => storm.strikes(7, 0.85, 1000 + i / 10, 1000 + (i + 1) / 10)).flat();
    expect(bits.map((s) => s.at)).toEqual(whole.map((s) => s.at));
  });
  it('flashes twice and goes out', () => {
    const f = Array.from({ length: 200 }, (_, i) => bolt.flash(i / 200)); let rises = 0; for (let i = 1; i < f.length; i++) if (f[i]! > f[i - 1]! + 0.01) rises++;
    expect(rises).toBe(1); expect(f[0]).toBe(1); expect(bolt.flash(0.8)).toBe(0);
  });
  it('draws a bolt from the cloud to the ground, also after the shapes were joined up', () => {
    const scene = new Scene(), l = new bolt.Lightning(scene, new Vector4(), false); share.repeating(scene).forEach(share.share);
    const at = 1000, world = { clock: at, skySeed: 7, sky: { rain: 0.95 } } as never as import('../src/sim/world.ts').World & { clock: number }, eye = new Vector3(0, 60, 0); let most = 0;
    l.update(world, 0, eye); while (!most && world.clock < at + 400) { (world as { clock: number }).clock += 0.1; most = l.update(world, 0, eye); }
    expect(most).toBeGreaterThan(0); const { position } = ((scene.children[0] as Mesh).geometry as BufferGeometry).attributes, y = Array.from({ length: position!.count }, (_, i) => position!.getY(i));
    expect(Math.max(...y)).toBe(1300); expect(Math.min(...y)).toBe(0); expect(new Set(y).size).toBeGreaterThan(20);
  });
  it('spares whoever asked for less motion', () => {
    const l = new bolt.Lightning(new Scene(), new Vector4(), true), world = { clock: 0, skySeed: 7, sky: { rain: 1 } }; let most = 0;
    for (let i = 0; i < 4000; i++) { world.clock += 0.1; most = Math.max(most, l.update(world as never, 0.1, new Vector3())); } expect(most).toBe(0);
  });
});
