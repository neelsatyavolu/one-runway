import { describe as group, expect, it } from 'vitest';
import { isSwipe } from '../src/render/swipe.ts';
import { LIMITS, type Orbit, between, block, eyeOf, floorAt, grounded, isOrbit, lookOf, slide, standing, turn, zoomAt } from '../src/render/rig.ts';

const o: Orbit = { x: 1200, y: 0, z: 250, far: 300, yaw: Math.PI / 2, tilt: 0.3, fov: 45 };
group('the camera', () => {
  it('stands behind its point, looking the way it faces', () => {
    const e = eyeOf(o);
    expect(e.x).toBeCloseTo(1200, 5); expect(e.z).toBeLessThan(250); expect(Math.hypot(e.x - o.x, e.y, e.z - o.z)).toBeCloseTo(300, 5);
  });
  it('slides right and forward as seen on screen', () => {
    // facing south (+z), the right hand is west (-x)
    expect(slide(o, 10, 0).x).toBeCloseTo(1190, 5); expect(slide(o, 0, 10).z).toBeCloseTo(260, 5);
  });
  it('keeps the ground under the pointer still while zooming', () => {
    const at = { x: 1300, y: 0, z: 300 }, n = zoomAt(o, 0.5, at);
    expect(n.far).toBe(150); expect(n.x - at.x).toBeCloseTo((o.x - at.x) / 2, 5); expect(n.z - at.z).toBeCloseTo((o.z - at.z) / 2, 5);
  });
  it('does not slide when it cannot zoom any closer', () => {
    const n = zoomAt({ ...o, far: LIMITS.near }, 0.5, { x: 1300, y: 0, z: 300 }); expect(n.x).toBeCloseTo(o.x, 5); expect(n.far).toBe(LIMITS.near);
  });
  it('stays over the airport and between its limits', () => {
    let n = o; for (let i = 0; i < 300; i++) n = turn(zoomAt(slide(n, 900, 900), 1.2, null), 0.4, 0.2);
    expect(n.x).toBeGreaterThanOrEqual(LIMITS.x[0]); expect(n.z).toBeLessThanOrEqual(LIMITS.z[1]); expect(n.far).toBe(LIMITS.far); expect(n.tilt).toBe(LIMITS.high); expect(Math.abs(n.yaw)).toBeLessThanOrEqual(Math.PI);
  });
  it('looks up instead of digging into the ground', () => { const up = { ...o, tilt: -0.3 }; expect(eyeOf(up).y).toBeGreaterThan(0); expect(lookOf(up).y).toBeGreaterThan(50); });
  it('keeps the same picture when it lets go of a flying plane', () => {
    const air = { ...o, y: 800, tilt: 0.2, far: 95 }, n = grounded(air), a = eyeOf(air), b = eyeOf(n);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.01); expect(n.y).toBeLessThan(3); expect(n.yaw).toBe(air.yaw); expect(n.tilt).toBe(air.tilt);
  });
  it('stands still in the tower, wherever it looks', () => {
    const eye = { x: 1497, y: 47, z: -358 };
    for (const yaw of [-3, 0, 1.8]) for (const tilt of [-0.3, 0, 0.05, 0.11, 0.6, 1.2]) for (const fov of [8, 29, 60]) {
      const v = standing(eye, yaw, tilt, fov), e = eyeOf(v), l = lookOf(v); expect(Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z), `${yaw} ${tilt}`).toBeLessThan(1e-6);
      expect(Math.atan2(l.z - e.z, l.x - e.x)).toBeCloseTo(yaw, 5); expect(l.y < e.y).toBe(tilt > 0); expect(v.far).toBeLessThan(LIMITS.far);
    }
  });
  it('tells a trackpad from a mouse wheel', () => {
    expect(isSwipe({ deltaMode: 0, deltaX: 0, deltaY: 7, wheelDeltaY: -21 })).toBe(true); expect(isSwipe({ deltaMode: 0, deltaX: 3, deltaY: 0, wheelDeltaY: 0 })).toBe(true);
    expect(isSwipe({ deltaMode: 0, deltaX: 0, deltaY: 100, wheelDeltaY: -120 })).toBe(false); expect(isSwipe({ deltaMode: 1, deltaX: 0, deltaY: 3 })).toBe(false);
  });
  it('turns the short way round between two views', () => {
    const m = between({ ...o, yaw: 3 }, { ...o, yaw: -3, far: 1200 }, 0.5); expect(Math.abs(Math.sin(m.yaw))).toBeLessThan(0.15); expect(m.far).toBeCloseTo(600, 5);
  });
  it('is lifted over a building and left alone beside one', () => {
    const b = [block([[0, 0], [40, 0], [40, 40], [0, 40]], 19)];
    expect(floorAt(b, 20, 20, 0)).toBe(21); expect(floorAt(b, 42, 20, 0)).toBe(21); expect(floorAt(b, 60, 20, 0)).toBeCloseTo(1.7, 5);
  });
  it('knows a saved view from rubbish', () => { expect(isOrbit(o)).toBe(true); expect(isOrbit({ ...o, far: null })).toBe(false); expect(isOrbit(null)).toBe(false); });
});
