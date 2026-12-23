// What stands and moves on the ramp: baggage tractors and carts, ground power, tow tugs, cones, chocks and people.
// +x is forward, y up; metres.
import type { BufferGeometry } from 'three';
import { TRIM } from './carModel.ts';
import { GLASS, HUB, LAMP, type Shape, TAIL, createShape } from './solid.ts';

const WHITE = '#dcdad2', YELLOW = '#d6a90f', GREY = '#8d9094', ORANGE = '#d9581a', VEST = '#c6e02a', NAVY = '#1b2436', SKIN = '#8a5a3c';
const built = (draw: (s: Shape) => void): BufferGeometry => { const s = createShape(); draw(s); return s.build(); };
const wheels = (s: Shape, xs: readonly number[], half: number, r: number, wide = 0.24) => { for (const x of xs) for (const z of [-half, half]) s.wheel(x, z, r, wide, 10); };

/** A low towbarless pushback tractor: cradle at -x under the nose wheels, cab at +x. */
export const pushTug = (): BufferGeometry => built((s) => {
  const h = 1.95;
  for (const z of [[-h, -1.1], [1.1, h]] as [number, number][]) { s.box([-3.9, -0.9], [0.22, 0.8], z, WHITE, YELLOW); }
  s.hull([[4.9, 0.85], [4.7, 1.05], [2.4, 1.15], [-0.9, 1.05]], 0.25, h * 0.96, h, WHITE);
  s.box([-0.6, 2.2], [1.05, 1.12], [-1.4, 1.4], TRIM); s.box([-0.95, 4.75], [0.62, 0.78], [-h - 0.01, h + 0.01], ORANGE);
  s.box([3.1, 4.6], [1.0, 1.3], [-1.3, 1.3], WHITE); s.cabin([3.15, 4.58], [3.3, 4.4], [1.3, 1.95], [1.28, 1.14], GLASS); s.box([3.25, 4.45], [1.95, 2.03], [-1.17, 1.17], WHITE); s.box([3.75, 4.0], [2.03, 2.2], [-0.35, 0.35], '#f0901a');
  for (const z of [[-1.7, -1.35], [1.35, 1.7]] as [number, number][]) { s.box([4.86, 4.93], [0.55, 0.72], z, LAMP); s.box([-3.93, -3.89], [0.4, 0.55], z, TAIL); }
  wheels(s, [3.5, -0.2], h - 0.18, 0.58, 0.5); wheels(s, [-3.1], h - 0.18, 0.42, 0.4);
});
export const bagTractor = (): BufferGeometry => built((s) => {
  s.hull([[1.5, 0.75], [1.4, 0.98], [0.35, 1.02], [0.3, 0.7], [-1.5, 0.7]], 0.28, 0.66, 0.7, null); s.box([-1.45, -0.7], [0.7, 1.02], [-0.68, 0.68], null);
  s.box([-0.65, -0.1], [0.7, 0.92], [-0.55, 0.55], TRIM); s.box([-0.75, -0.62], [0.9, 1.35], [-0.5, 0.5], TRIM); s.box([0.25, 0.32], [1.0, 1.25], [-0.25, 0.25], TRIM);
  for (const x of [-0.95, 0.42]) for (const z of [-0.62, 0.62]) s.box([x - 0.03, x + 0.03], [0.9, 1.95], [z - 0.03, z + 0.03], TRIM); s.box([-1.05, 0.6], [1.95, 2.03], [-0.7, 0.7], WHITE);
  for (const z of [[-0.6, -0.35], [0.35, 0.6]] as [number, number][]) { s.box([1.48, 1.53], [0.6, 0.76], z, LAMP); s.box([-1.53, -1.48], [0.55, 0.7], z, TAIL); }
  s.box([-1.8, -1.5], [0.42, 0.5], [-0.05, 0.05], TRIM); wheels(s, [0.95, -0.95], 0.62, 0.34); s.box([-0.45, -0.2], [0.92, 1.5], [-0.24, 0.24], VEST); s.box([-0.42, -0.22], [1.5, 1.74], [-0.1, 0.1], SKIN);
});
const BAGS = ['#1a1c22', '#4b1d1f', '#20384f', '#2c2d30', '#5a4632', '#23402f', '#6b6d72', '#161719'];
/** A covered cart, its drawbar reaching forward. `load` picks the bags. */
export const cart = (load: number): BufferGeometry => built((s) => {
  s.box([-1.5, 1.5], [0.45, 0.56], [-0.78, 0.78], GREY); s.box([1.5, 2.2], [0.42, 0.48], [-0.04, 0.04], TRIM);
  for (const x of [-1.46, 1.46]) for (const z of [-0.74, 0.74]) s.box([x - 0.03, x + 0.03], [0.56, 1.98], [z - 0.03, z + 0.03], GREY);
  s.box([-1.5, -1.44], [0.56, 1.98], [-0.76, 0.76], '#a9acae'); s.box([1.44, 1.5], [0.56, 1.98], [-0.76, 0.76], '#a9acae'); s.box([-1.54, 1.54], [1.98, 2.05], [-0.82, 0.82], null);
  if (load) for (let i = 0; i < 12; i++) { const r = ((i * 7 + load * 3) % 5) / 5, x = -1.15 + (i % 4) * 0.72, y = 0.56 + Math.floor(i / 4) * 0.42; if (i > 7 && (i + load) % 3 === 0) continue; s.box([x - 0.3, x + 0.3], [y, y + 0.32 + r * 0.1], [-0.62 + r * 0.1, 0.6 - r * 0.12], BAGS[(i * 3 + load) % BAGS.length]!); }
  wheels(s, [1.0, -1.0], 0.62, 0.24, 0.16);
});
/** A flat dolly carrying an air cargo container. */
export const container = (): BufferGeometry => built((s) => {
  s.box([-1.7, 1.7], [0.4, 0.52], [-1.2, 1.2], GREY); wheels(s, [1.2, -1.2], 1.0, 0.22, 0.16); s.box([1.7, 2.6], [0.38, 0.44], [-0.05, 0.05], TRIM);
  s.loft([{ x: 0.78, side: [[0.54, 0.78], [1.1, 1.17], [2.12, 1.17], [2.14, 1.1]] }, { x: -0.78, side: [[0.54, 0.78], [1.1, 1.17], [2.12, 1.17], [2.14, 1.1]] }], '#b9bdc0');
  s.box([0.78, 0.8], [0.7, 2.0], [-0.95, 0.95], '#989ca0'); s.box([0.8, 0.81], [1.5, 1.8], [-0.5, 0.5], '#23508f');
});
export const powerUnit = (): BufferGeometry => built((s) => { s.box([-1.5, 1.5], [0.4, 1.55], [-0.8, 0.8], YELLOW); s.box([-1.2, 1.2], [0.7, 1.35], [-0.815, 0.815], TRIM); s.box([-0.4, 0.4], [1.55, 1.68], [-0.4, 0.4], GREY); s.box([1.5, 2.4], [0.4, 0.46], [-0.05, 0.05], TRIM); wheels(s, [1, -1], 0.7, 0.27, 0.18); });
export const towbar = (): BufferGeometry => built((s) => { s.box([-2.4, 2.4], [0.35, 0.47], [-0.06, 0.06], ORANGE); s.box([2.3, 2.7], [0.3, 0.52], [-0.28, 0.28], GREY); s.box([-2.7, -2.4], [0.36, 0.46], [-0.12, 0.12], HUB); wheels(s, [-0.3], 0.35, 0.2, 0.12); });
export const cone = (): BufferGeometry => built((s) => { s.box([-0.2, 0.2], [0, 0.04], [-0.2, 0.2], TRIM); const n = 8, ring = (r: number, y: number, i: number): [number, number, number] => [Math.cos((i / n) * 2 * Math.PI) * r, y, -Math.sin((i / n) * 2 * Math.PI) * r]; for (const [r0, y0, r1, y1, t] of [[0.15, 0.04, 0.1, 0.3, ORANGE], [0.1, 0.3, 0.075, 0.45, WHITE], [0.075, 0.45, 0.025, 0.72, ORANGE]] as const) for (let i = 0; i < n; i++) s.quad(ring(r0, y0, i), ring(r0, y0, i + 1), ring(r1, y1, i + 1), ring(r1, y1, i), t); });
export const chock = (): BufferGeometry => built((s) => { for (const x of [-0.75, 0.6]) s.box([x, x + 0.16], [0, 0.18], [-0.45, 0.45], YELLOW); });
type Ring = readonly [x: number, y: number, z: number, along: number, across: number];
/** A rounded limb through rings listed from the bottom up, the last one closed. */
function limb(s: Shape, rings: readonly Ring[], tone: string | null): void {
  const n = 10, at = (r: Ring, i: number): [number, number, number] => { const a = (i / n) * 2 * Math.PI; return [r[0] + Math.cos(a) * r[3], r[1], r[2] + Math.sin(a) * r[4]]; };
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) s.quad(at(rings[k]!, i), at(rings[k + 1]!, i), at(rings[k + 1]!, i + 1), at(rings[k]!, i + 1), tone);
  const top = rings.at(-1)!; for (let i = 0; i < n; i++) s.triangle([top[0], top[1], top[2]], at(top, i + 1), at(top, i), tone);
}
/** A standing worker. `arms`: 0 at the sides, 1 raised with wands. The vest takes the crew's colour. */
export const worker = (arms: 0 | 1, stride = 0): BufferGeometry => built((s) => {
  for (const [z, f] of [[-0.1, stride], [0.1, -stride]] as const) {
    limb(s, [[f * 1.15, 0.07, z, 0.075, 0.07], [f * 0.55 + Math.abs(f) * 0.3, 0.47, z, 0.08, 0.075], [0, 0.92, z * 0.9, 0.1, 0.1]], NAVY); s.box([f * 1.15 - 0.09, f * 1.15 + 0.18], [0, 0.1], [z - 0.055, z + 0.055], TRIM);
  }
  limb(s, [[0, 0.82, 0, 0.125, 0.185], [0, 1.08, 0, 0.125, 0.175]], null); limb(s, [[0, 1.08, 0, 0.13, 0.18], [0, 1.15, 0, 0.132, 0.187]], '#d9dcdd');
  limb(s, [[0, 1.15, 0, 0.13, 0.185], [0, 1.36, 0, 0.13, 0.205], [0, 1.45, 0, 0.105, 0.17], [0, 1.5, 0, 0.06, 0.07]], null);
  limb(s, [[0, 1.48, 0, 0.05, 0.05], [0.01, 1.54, 0, 0.055, 0.052], [0.01, 1.6, 0, 0.09, 0.076], [0.01, 1.68, 0, 0.098, 0.08]], SKIN);
  limb(s, [[0.01, 1.67, 0, 0.115, 0.1], [0, 1.74, 0, 0.108, 0.094], [0, 1.79, 0, 0.06, 0.055]], arms ? ORANGE : NAVY); s.box([0.09, 0.19], [1.665, 1.685], [-0.07, 0.07], arms ? ORANGE : NAVY); // helmet or cap, with its peak
  for (const z of [-1, 1]) {
    limb(s, [[0, 1.59, z * 0.095, 0.035, 0.022], [0, 1.67, z * 0.095, 0.035, 0.022]], TRIM); // ear defenders
    const f = stride * z * 1.1;
    if (arms) { limb(s, [[0, 1.36, z * 0.2, 0.055, 0.055], [0.03, 1.62, z * 0.34, 0.045, 0.045], [0.06, 1.92, z * 0.3, 0.04, 0.04]], VEST); limb(s, [[0.06, 1.92, z * 0.3, 0.025, 0.025], [0.1, 2.36, z * 0.27, 0.025, 0.025]], '#ff5a1c'); }
    else { limb(s, [[f + 0.06, 0.8, z * 0.27, 0.04, 0.035], [f + 0.05, 0.88, z * 0.27, 0.042, 0.038]], SKIN); limb(s, [[f + 0.05, 0.87, z * 0.27, 0.045, 0.042], [f * 0.4, 1.12, z * 0.265, 0.05, 0.048], [0, 1.4, z * 0.2, 0.06, 0.055]], NAVY); }
  }
});
