// Where cards, tags and pointers go on the screen. Numbers in, numbers out.
import { clamp } from '../sim/geom.ts';

export interface Box { x: number; y: number; w: number; h: number }
export type Dot = readonly [number, number];
export type Side = 'right' | 'left' | 'below' | 'above';

const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export const holds = (b: Box, x: number, y: number): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
export const within = (free: Box, b: Box): Box => ({ ...b, x: clamp(b.x, free.x, Math.max(free.x, free.x + free.w - b.w)), y: clamp(b.y, free.y, Math.max(free.y, free.y + free.h - b.h)) });

/** A line on the screen as dots this many pixels apart, those in the free space only. */
const DOT = 10;
export function dotted(line: readonly Dot[], free: Box): Dot[] {
  const out: Dot[] = [];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1]!, [c, d] = line[i]!; if (Math.max(a, c) < free.x || Math.min(a, c) > free.x + free.w || Math.max(b, d) < free.y || Math.min(b, d) > free.y + free.h) continue;
    const n = Math.min(400, Math.ceil(Math.hypot(c - a, d - b) / DOT)); for (let k = 0; k < n; k++) { const x = a + ((c - a) * k) / n, y = b + ((d - b) * k) / n; if (holds(free, x, y)) out.push([x, y]); }
  }
  return out;
}
/** How much of the line lies under a box, with a little room round it. */
export const covered = (b: Box, dots: readonly Dot[], room = 8): number => { const r = { x: b.x - room, y: b.y - room, w: b.w + room * 2, h: b.h + room * 2 }; return dots.reduce((n, [x, y]) => n + (holds(r, x, y) ? 1 : 0), 0); };

/** Beside the plane, clear of it and of the routes being shown. Keeps its side while that side still works; when every side lies on a route, the nearest place that does not. */
export function placeCard(plane: { x: number; y: number; r: number }, size: { w: number; h: number }, free: Box, avoid: readonly Dot[], last: Side | null, taken: readonly Box[] = []): Box & { side: Side } {
  const { x, y, r } = plane, { w, h } = size, gap = r + 26, body: Box = { x: x - r, y: y - r * 0.6, w: r * 2, h: r * 1.2 };
  const spots: [Side, number, number][] = [['right', x + gap, y - h * 0.4], ['left', x - gap - w, y - h * 0.4], ['below', x - w / 2, y + r * 0.6 + 30], ['above', x - w / 2, y - r * 0.6 - 54 - h]];
  let best: (Box & { side: Side }) | null = null, least = Infinity, under = 0;
  const weigh = (side: Side, b: Box, more: number) => {
    const cost = more + shared(b, body) * 0.05 + taken.reduce((n, t) => n + shared(b, t), 0) * 0.012; if (cost >= least) return;
    const crossed = covered(b, avoid), all = cost + (crossed ? 90 + crossed * 14 : 0); if (all < least) { least = all; best = { ...b, side }; under = crossed; }
  };
  spots.forEach(([side, sx, sy], i) => { const b = within(free, { x: sx, y: sy, w, h }); weigh(side, b, Math.hypot(b.x - sx, b.y - sy) * 0.2 + i * 6 - (side === last ? 40 : 0)); });
  if (under) for (let gy = 0; gy <= 8; gy++) for (let gx = 0; gx <= 14; gx++) {
    const b = { x: free.x + (Math.max(0, free.w - w) * gx) / 14, y: free.y + (Math.max(0, free.h - h) * gy) / 8, w, h }, [nx, ny] = nearestOn(b, x, y); weigh(nx > x ? 'right' : nx < x ? 'left' : ny > y ? 'below' : 'above', b, 30 + Math.hypot(nx - x, ny - y) * 0.25);
  }
  return best!;
}

export interface Label { id: string; x: number; y: number; w: number; h: number; lift: number }
export interface Placed { id: string; x: number; y: number; spot: number }
const AROUND: readonly Dot[] = [[0, 0], [0.62, -0.1], [-0.62, -0.1], [0, -1.15], [0.8, -1.15], [-0.8, -1.15], [0, -2.3], [0.9, -2.3], [-0.9, -2.3], [0, -3.45], [1.1, -3.45], [-1.1, -3.45], [0, 2.6], [0.8, 2.6], [-0.8, 2.6]];
/** Places labels in order of importance over their planes. Each tries the place it had last time first. x and y are the middle top. */
export function placeLabels(list: readonly Label[], free: Box, taken: readonly Box[], last: ReadonlyMap<string, number>): Placed[] {
  const used: Box[] = [...taken], out: Placed[] = [];
  for (const l of list) {
    const before = last.get(l.id), order = before === undefined ? AROUND.map((_, i) => i) : [before, ...AROUND.map((_, i) => i).filter((i) => i !== before)];
    let done: Placed | null = null;
    for (const i of order) {
      const [ax, ay] = AROUND[i]!, b: Box = { x: l.x + ax * l.w - l.w / 2, y: l.y - l.lift - l.h + ay * (l.h + 3), w: l.w, h: l.h };
      if (b.x < free.x || b.x + b.w > free.x + free.w || b.y < free.y || b.y + b.h > free.y + free.h) continue;
      if (used.some((u) => shared({ x: u.x - 3, y: u.y - 2, w: u.w + 6, h: u.h + 4 }, b) > 0)) continue;
      used.push(b); done = { id: l.id, x: b.x, y: b.y, spot: i }; break;
    }
    if (done) out.push(done);
  }
  return out;
}

/** Moves a box up or down until it is clear of the others, nearest place first. Null when nothing is free. */
export function clearOf(b: Box, free: Box, used: readonly Box[], step = 6): Box | null {
  for (let i = 0; i * step < free.h; i++) for (const y of i ? [b.y - i * step, b.y + i * step] : [b.y]) {
    const c = { ...b, y };
    if (y >= free.y && y + b.h <= free.y + free.h && !used.some((u) => shared({ x: u.x - 3, y: u.y - 3, w: u.w + 6, h: u.h + 6 }, c) > 0)) return c;
  }
  return null;
}
/** The point on a box's edge nearest to a place outside it. */
export const nearestOn = (b: Box, x: number, y: number): Dot => [clamp(x, b.x, b.x + b.w), clamp(y, b.y, b.y + b.h)];

/** Where a pointer to something off the screen sits: on the edge of the free space, in its direction. */
export function onEdge(x: number, y: number, free: Box, pad = 0): { x: number; y: number; angle: number } {
  const cx = free.x + free.w / 2, cy = free.y + free.h / 2, dx = x - cx, dy = y - cy;
  const k = Math.min((free.w / 2 - pad) / Math.max(1e-6, Math.abs(dx)), (free.h / 2 - pad) / Math.max(1e-6, Math.abs(dy)));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}
