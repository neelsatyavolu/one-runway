// Street lamps along the real streets: where they stand, their posts, and one picture of the light they lay on the ground.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardMaterial, Quaternion, RedFormat, UnsignedByteType, Vector3, Vector4 } from 'three';
import { type P3, type Road, midline } from './roads.ts';
import { patch, shared } from './shared.ts';
import { Scatter } from './scatter.ts';
import { Builder } from './solids.ts';

/** A lamp's foot, which way its arm reaches (unit x, z), and whether it stands on a motorway. */
export interface StreetLamp { x: number; y: number; z: number; ax: number; az: number; fast: boolean }
export const LAMP_HEIGHT = 9;
const PIXEL = 4, REACH = 26;

/** One lamp every `gap` metres, on alternate sides of the road, never closer than half that to another road's lamp. */
export function streetLamps(roads: readonly Road[], height: (x: number, z: number) => number, skip: (x: number, z: number) => boolean, gap = 46): StreetLamp[] {
  const out: StreetLamp[] = [], taken = new Map<string, StreetLamp[]>(), cell = gap / 2, key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const crowded = (x: number, z: number): boolean => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of taken.get(key(x + i * cell, z + j * cell)) ?? []) if (Math.hypot(q.x - x, q.z - z) < cell) return true; return false; };
  for (const r of roads) {
    const fast = r.v > 20, wide = (r.one ? r.n : r.n * 2) * 1.75 + 1.2, line: P3[] = midline(r, 8), every = fast ? gap * 1.35 : gap; let run = every / 2, side = 1;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!, b = line[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue; run += L; if (run < every) continue; run = 0; side = -side;
      const nx = (-(b[1] - a[1]) / L) * side, nz = ((b[0] - a[0]) / L) * side, x = b[0] + nx * wide, z = b[1] + nz * wide;
      if (skip(x, z) || crowded(x, z)) continue;
      const lamp = { x, y: height(x, z) + b[2], z, ax: -nx, az: -nz, fast }, k = key(x, z); out.push(lamp); taken.set(k, [...(taken.get(k) ?? []), lamp]);
    }
  }
  return out;
}
/** Paints every lamp's light into one small picture that the ground reads at night. */
export function lightStreets(lamps: readonly StreetLamp[]): void {
  if (!lamps.length) return;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const { x, z } of lamps) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 40; z0 -= 40; const nx = Math.ceil((x1 + 40 - x0) / PIXEL), nz = Math.ceil((z1 + 40 - z0) / PIXEL), light = new Float32Array(nx * nz);
  for (const l of lamps) {
    const cx = l.x + l.ax * 2.4, cz = l.z + l.az * 2.4;
    for (let j = Math.max(0, Math.floor((cz - z0 - REACH) / PIXEL)); j < Math.min(nz, (cz - z0 + REACH) / PIXEL); j++) for (let i = Math.max(0, Math.floor((cx - x0 - REACH) / PIXEL)); i < Math.min(nx, (cx - x0 + REACH) / PIXEL); i++) {
      const dx = x0 + (i + 0.5) * PIXEL - cx, dz = z0 + (j + 0.5) * PIXEL - cz, dd = dx * dx + dz * dz; if (dd >= REACH * REACH) continue;
      const k = 1 + dd / 64; light[j * nx + i]! += (1 / (k * Math.sqrt(k))) * (1 - Math.sqrt(dd) / REACH);
    }
  }
  const bytes = new Uint8Array(light.length); for (let i = 0; i < light.length; i++) if (light[i]! > 0) bytes[i] = Math.min(255, Math.sqrt(light[i]!) * 190); // most of it is dark
  const t = new DataTexture(bytes, nx, nz, RedFormat, UnsignedByteType);
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  shared.uStreets.value = t; shared.uStreetsR.value = new Vector4(x0, z0, nx * PIXEL, nz * PIXEL);
}
/** Left out once a post is a few pixels tall, and so a small part of one across. */
export function lampPosts(lamps: readonly StreetLamp[]): Scatter {
  const GREY: [number, number, number] = [0.34, 0.35, 0.35], post = (sides: number) => new Builder().tube(0, 0, 0, 0.1, LAMP_HEIGHT, GREY, 0.06, sides).box(1.2, LAMP_HEIGHT - 0.1, 0, 2.4, 0.09, 0.09, GREY);
  const at = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), p = new Vector3(), matrices = new Float32Array(lamps.length * 16);
  lamps.forEach((l, i) => at.compose(p.set(l.x, l.y, l.z), q.setFromAxisAngle(up, Math.atan2(-l.az, l.ax)), one).toArray(matrices, i * 16));
  const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { key: 'plain-colour' });
  return new Scatter({ levels: [{ shape: post(4).box(2.3, LAMP_HEIGHT - 0.16, 0, 0.7, 0.12, 0.26, GREY).build(), from: 32 }, { shape: post(3).build(), from: 11 }, { shape: null, from: 0 }], material, matrices, colours: new Float32Array(lamps.length * 3).fill(1), tall: LAMP_HEIGHT, shadow: false });
}
