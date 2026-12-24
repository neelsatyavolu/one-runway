import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { type Fit, fitShadow } from '../src/render/shadowFit.ts';

const SIZE = 2048, light = new Vector3(0.5, 0.7, -0.4).normalize();
function look(far: number, tilt: number, yaw: number, reversed = false, sun = light): { fit: Fit; c: PerspectiveCamera } {
  const c = new PerspectiveCamera(35, 1.6, 1, 9000), at = new Vector3(700, 0, -300); c.position.set(at.x - Math.cos(yaw) * Math.cos(tilt) * far, Math.sin(tilt) * far, at.z - Math.sin(yaw) * Math.cos(tilt) * far); c.lookAt(at); c.updateMatrixWorld();
  const rays = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector3(x, y, 0.5).unproject(c).sub(c.position).normalize());
  return { c, fit: fitShadow(c.position, rays, { x: Math.cos(yaw), z: Math.sin(yaw) }, sun, far * 1.25 + c.position.y * 8, SIZE, reversed) };
}
const put = (f: Fit, x: number, y: number, z: number) => { const m = f.to, r = [0, 4, 8, 12].map((i) => m[i]! * x + m[i + 1]! * y + m[i + 2]! * z + m[i + 3]!); return { x: r[0]! / r[3]!, y: r[1]! / r[3]!, z: r[2]! / r[3]!, w: r[3]! }; };
const VIEWS = [[60, 0.15, 0], [260, 0.45, -1.2], [450, 0.45, 0.2], [900, 0.3, 2.5], [1800, 1.5, 1]] as const;

describe('the shadow map over the ground in view', () => {
  it('covers all the ground that is on the screen, as far as shadows go', () => {
    for (const [far, tilt, yaw] of VIEWS) { const { fit, c } = look(far, tilt, yaw), out = far * 1.25 + c.position.y * 8; let n = 0;
      for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const d = new Vector3(i / 5 - 1, j / 5 - 1, 0.5).unproject(c).sub(c.position), k = -c.position.y / d.y; if (k < 0 || Math.hypot(d.x, d.z) * k > out) continue; const p = put(fit, c.position.x + d.x * k, 0, c.position.z + d.z * k); n++; expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThanOrEqual(1.0001); expect(p.w).toBeGreaterThan(0.99); }
      expect(n).toBeGreaterThan(20); }
  });
  it('puts a thing where its shadow falls, and what is nearer the sun in front', () => {
    for (const reversed of [false, true]) for (const [far, tilt, yaw] of VIEWS) { const { fit } = look(far, tilt, yaw, reversed), low = put(fit, 700, 0, -300), k = 40 / light.y, high = put(fit, 700 + light.x * k, 40, -300 + light.z * k); expect(high.x).toBeCloseTo(low.x, 6); expect(high.y).toBeCloseTo(low.y, 6);
      if (reversed) { expect(high.z).toBeGreaterThan(low.z); expect(low.z).toBeGreaterThan(0); expect(high.z).toBeLessThan(1); } else { expect(high.z).toBeLessThan(low.z); expect(high.z).toBeGreaterThan(-1); expect(low.z).toBeLessThan(1); } }
  });
  it('keeps right on the right, so that faces keep their front', () => { const { fit, c } = look(260, 0.45, 0), a = put(fit, 700, 0, -300), right = put(fit, 700, 0, -290), ahead = put(fit, 710, 0, -300); expect(c.position.x).toBeLessThan(700); expect(right.x).toBeGreaterThan(a.x); expect(ahead.y).toBeGreaterThan(a.y); });
  it('is far finer close by than one square over it all, and says how fine', () => {
    for (const [far, tilt, yaw] of VIEWS.slice(0, 4)) { const { fit, c } = look(far, tilt, yaw), square = (2 * Math.min(1900, far * 1.25 + c.position.y * 8)) / SIZE; expect(fit.fine).toBeLessThan(square * 0.6); expect(fit.grain(700, 0, -300, 5)).toBeLessThan(square); expect(fit.grain(700, 0, -300, 5)).toBeGreaterThanOrEqual(fit.fine); }
  });
  it('knows what can throw a shadow into view', () => {
    const { fit, c } = look(260, 0.45, 0); expect(fit.shade(700, 0, -300, 1)).toBe(true); expect(fit.shade(c.position.x - 400, 0, c.position.z, 5)).toBe(false);
    const k = 200 / light.y; expect(fit.shade(700 + light.x * k, 200, -300 + light.z * k, 1)).toBe(true); // high up beside the view, its shadow in the middle of it
  });
  it('stays sound with the sun at the horizon', () => { const { fit } = look(450, 0.45, 0.2, false, new Vector3(0.9, 0.01, 0.43).normalize()); for (const v of fit.to) expect(Number.isFinite(v)).toBe(true); expect(Math.abs(put(fit, 700, 0, -300).x)).toBeLessThan(1); });
});
