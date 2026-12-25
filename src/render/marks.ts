// Painted numbers, hold lines and lit signs.
import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { CONNECTORS, EDGES, LINES, NODES, STANDS, airline, edgesAt, facing, leaving, lineNamed, offLine, outward, pointsFrom } from '../sim/network.ts';
import type { P2 } from '../sim/geom.ts';
import { patch } from './shared.ts';
import { ATL, SURVEYED } from './site.ts';
import { Builder } from './solids.ts';

const CELL_W = 256, CELL_H = 64, COLUMNS = 8, ROWS = ATL ? 24 : SURVEYED ? 16 : 24;
/** San Francisco's signs as surveyed (tools/flightline/structures.py): place, the way they face, what sort, and what they say. */
const SIGNS = SURVEYED ? (await (ATL ? import('../../data/katl/signs.json', { with: { type: 'json' } }) : import('../../data/ksfo/signs.json', { with: { type: 'json' } }))).default as unknown as readonly (readonly [number, number, number, number, string])[] : [];
/** An order, where you are, where to turn, how far is left: letters, board and rim. */
const SORTS = [['#f2f0e8', '#b3161b', '#f2f0e8'], ['#f4c31c', '#101113', '#f4c31c'], ['#101113', '#f0bd1a', '#101113'], ['#f2f0e8', '#101113', '#101113']] as const, TALL = 1.05;
class Sheet {
  readonly canvas = document.createElement('canvas'); private readonly c: CanvasRenderingContext2D; private n = 0; private readonly known = new Map<string, number[]>();
  constructor() { this.canvas.width = CELL_W * COLUMNS; this.canvas.height = CELL_H * ROWS; this.c = this.canvas.getContext('2d')!; }
  /** Draws once and returns the corners u0, v0, u1, v1. */
  cell(key: string, draw: (c: CanvasRenderingContext2D) => void): number[] {
    const old = this.known.get(key); if (old) return old;
    if (this.n >= COLUMNS * ROWS) throw new Error(`no room on the sheet for ${key}`);
    const i = this.n++, x = (i % COLUMNS) * CELL_W, y = Math.floor(i / COLUMNS) * CELL_H, c = this.c;
    c.save(); c.beginPath(); c.rect(x, y, CELL_W, CELL_H); c.clip(); c.translate(x, y); draw(c); c.restore();
    const uv = [(x + 1) / this.canvas.width, (y + 1) / this.canvas.height, (x + CELL_W - 1) / this.canvas.width, (y + CELL_H - 1) / this.canvas.height];
    this.known.set(key, uv); return uv;
  }
}
const FACE = '700 50px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
const label = (s: Sheet, t: string, colour: string, back: string | null, font = FACE) => s.cell(`${t}|${colour}|${back}`, (c) => {
  if (back) { c.fillStyle = back; c.fillRect(0, 0, CELL_W, CELL_H); }
  c.fillStyle = colour; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, CELL_W / 2, CELL_H / 2 + 3, CELL_W - 12);
});

class Quads {
  private p: number[] = []; private u: number[] = []; private n: number[] = [];
  /** Lies on the ground, reading with `up` away from the reader. */
  flat(at: P2, up: P2, wide: number, tall: number, uv: readonly number[]): void {
    const r: P2 = [-up[1], up[0]], y = 0.035, k = (a: number, b: number) => [at[0] + (r[0] * a * wide) / 2 + (up[0] * b * tall) / 2, y, at[1] + (r[1] * a * wide) / 2 + (up[1] * b * tall) / 2];
    this.push([k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)], uv, [0, 1, 0]);
  }
  stand(at: P2, face: P2, y0: number, wide: number, tall: number, uv: readonly number[]): void {
    const r: P2 = [face[1], -face[0]], k = (a: number, y: number) => [at[0] + (r[0] * a * wide) / 2, y, at[1] + (r[1] * a * wide) / 2];
    this.push([k(-1, y0), k(1, y0), k(1, y0 + tall), k(-1, y0 + tall)], uv, [face[0], 0, face[1]]);
  }
  private push(c: number[][], [u0, v0, u1, v1]: readonly number[], n: number[]): void {
    const t = [[u0!, v1!], [u1!, v1!], [u1!, v0!], [u0!, v0!]];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...c[i]!); this.u.push(...t[i]!); this.n.push(...n); }
  }
  build(): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); return g; }
}
/** Boards at their surveyed places, each as wide as its words. */
function surveyed(signs: Quads, posts: Builder, sheet: Sheet): void {
  for (const [x, z, h, sort, text] of SIGNS) {
    const wide = Math.max(1.4, text.length * 0.42 + 0.6), px = Math.min(CELL_W, Math.round((wide / TALL) * CELL_H)), [ink, board, rim] = SORTS[sort]!, face: P2 = [Math.cos(h), Math.sin(h)];
    const [u0, v0, , v1] = sheet.cell(`${sort}|${text}`, (c) => { c.fillStyle = board; c.fillRect(0, 0, px, CELL_H); c.strokeStyle = rim; c.lineWidth = 3; c.strokeRect(4.5, 4.5, px - 9, CELL_H - 9); c.fillStyle = ink; c.font = FACE; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, px / 2, CELL_H / 2 + 3, px - 18); });
    signs.stand([x + face[0] * 0.13, z + face[1] * 0.13], face, 0.35, wide, TALL, [u0!, v0!, u0! + (px - 2) / (CELL_W * COLUMNS), v1!]);
    posts.box(x, 0.3, z, wide + 0.12, TALL + 0.1, 0.24, [0.13, 0.135, 0.14], h + Math.PI / 2); for (const s of [-0.36, 0.36]) posts.box(x - face[1] * s * wide, 0, z + face[0] * s * wide, 0.09, 0.3, 0.09, [0.3, 0.3, 0.31], h);
  }
}
const NAMED = /^[A-Z]\d*$/, BEFORE = 44, BESIDE = 3.4;
/** Painted before a junction: the taxiway you are on, left of the line, and the one ahead with its way to turn. */
function names(paint: Quads, sheet: Sheet): void {
  for (const e of EDGES) for (const node of [e.a, e.b]) {
    if (!NAMED.test(e.via) || e.length < 70 || node.startsWith('H:')) continue;
    const across = edgesAt(node).filter((f) => f.via !== e.via && NAMED.test(f.via) && !CONNECTORS[f.via]), path = pointsFrom(e, node), [a, b] = [path[0]!, path[1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!across.length || L < BEFORE + 6) continue;
    const up: P2 = [(a[0] - b[0]) / L, (a[1] - b[1]) / L], right: P2 = [-up[1], up[0]], at = (side: number): P2 => [NODES[node]![0] - up[0] * BEFORE + right[0] * side, NODES[node]![1] - up[1] * BEFORE + right[1] * side];
    const sides = new Set(across.map((f) => { const h = leaving(f, node); return Math.sign(Math.cos(h) * right[0] + Math.sin(h) * right[1]); })), name = across[0]!.via;
    paint.flat(at(-BESIDE), up, 4.6, 2.6, label(sheet, e.via, '#f0bd1a', '#17181b'));
    paint.flat(at(BESIDE), up, 4.6, 2.6, label(sheet, sides.size > 1 ? `← ${name} →` : sides.has(-1) ? `← ${name}` : `${name} →`, '#17181b', '#dba51c'));
  }
}
/** As painted: 27, 9, 28L over two lines at real ones, here in one. */
const painted = (end: string): string => end.replace(/^0/, '');

export function marks(anisotropy: number): Mesh[] {
  const sheet = new Sheet(), paint = new Quads(), signs = new Quads(), posts = new Builder(), WHITE = '#e9e9e4', big = '700 66px "Arial Narrow", "Barlow Semi Condensed", sans-serif';
  const number = (t: string) => sheet.cell(`rwy${t}`, (c) => { c.fillStyle = WHITE; c.font = big; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(CELL_W / 2, CELL_H / 2 + 4); c.scale(3.1, 1); c.fillText(t, 0, 0); c.restore(); });
  if (!SURVEYED) for (const l of LINES) for (const [end, way] of [[l.high, -1], [l.low, 1]] as const) paint.flat(offLine(l, l.thresholds[end]! + way * 72, 0), [l.u[0] * way, l.u[1] * way], painted(end).length > 2 ? 34 : 24, 19, number(painted(end)));
  const bars = sheet.cell('hold', (c) => { c.fillStyle = '#15161a'; c.fillRect(0, 0, CELL_W, CELL_H); c.fillStyle = '#e0a020'; c.fillRect(0, 34, CELL_W, 8); c.fillRect(0, 50, CELL_W, 8); for (let x = 0; x < CELL_W; x += 25.6) { c.fillRect(x, 4, 13, 8); c.fillRect(x, 19, 13, 8); } });
  if (SURVEYED) surveyed(signs, posts, sheet); else for (const c of Object.values(CONNECTORS)) {
    const l = lineNamed(c.line), n = outward(c), up: P2 = [-n[0], -n[1]], right: P2 = [-n[1], n[0]], way = Math.sign(right[0] * Math.abs(l.u[0]) + right[1] * Math.abs(l.u[1]));
    const name = facing(l, c.hold).map(painted).join('-'), off = (r: number, f: number): P2 => [c.hold[0] + right[0] * way * r + n[0] * f, c.hold[1] + right[1] * way * r + n[1] * f];
    paint.flat(c.hold, up, 27, 2.3, bars);
    paint.flat(off(0, 5), up, 5.4, 2.2, label(sheet, name, WHITE, '#a3181c'));
    for (const side of [-1, 1]) {
      const at = off(side * 21, 1.5), h = Math.atan2(right[1], right[0]), id = c.id.replace(/\..*/, '');
      signs.stand(at, n, 0.35, 3.4, 1.05, label(sheet, name, '#fff', '#b3161b'));
      signs.stand(off(side * 23.7, 1.5), n, 0.35, 1.7, 1.05, label(sheet, id, '#f4c31c', '#101113'));
      signs.stand(off(side * 22, 1.15), up, 0.35, 3, 1.05, label(sheet, `${id} ↑`, '#101113', '#f0bd1a'));
      const post = off(side * 22, 1.33); posts.box(post[0], 0.25, post[1], 5.6, 1.25, 0.24, [0.05, 0.05, 0.055], h);
    }
  }
  if (!SURVEYED) names(paint, sheet);
  if (!SURVEYED) for (const s of Object.values(STANDS)) {
    const d: P2 = [Math.cos(s.heading), Math.sin(s.heading)];
    const back = airline(s) ? -40 : 7.5, side = back < 0 ? 5 : 0; // read by the crew turning in
    paint.flat([s.stop[0] + d[0] * back - d[1] * side, s.stop[1] + d[1] * back + d[0] * side], d, 7.2, 2.6, label(sheet, s.id, '#f0bd1a', '#17181b'));
  }
  const map = new CanvasTexture(sheet.canvas); map.flipY = false; map.colorSpace = SRGBColorSpace; map.anisotropy = anisotropy;
  const flat = new Mesh(paint.build(), patch(new MeshStandardMaterial({ map, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, depthWrite: false }), { key: 'paint', color: 'float worn = texture2D(uNoise, vWorld.xz / 2.3).r; diffuseColor.a *= .72 + .34 * worn; diffuseColor.rgb *= .86;' }));
  flat.receiveShadow = true; flat.renderOrder = 1;
  const lit = new Mesh(signs.build(), patch(new MeshStandardMaterial({ map, roughness: 0.6, side: 0 }), { key: 'signs', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (.12 + .95 * uDark);' }));
  const post = new Mesh(posts.build(), patch(new MeshStandardMaterial({ vertexColors: true }), { key: 'plain-colour' })); post.castShadow = true;
  return SURVEYED ? [lit, post] : [flat, lit, post];
}
