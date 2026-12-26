// Where cards, tags and pointers go on the screen. Numbers in, numbers out.
import { clamp } from '../sim/geom.ts';

export interface Box { x: number; y: number; w: number; h: number }
export type Dot = readonly [number, number];
export type Side = 'right' | 'left' | 'below' | 'above';

export const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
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
/** Places round a plane, in the order they are liked: how far the tag's middle is off to the side in tag widths, and how many rows above (or, below 0, under) the nearest. */
const AROUND: readonly Dot[] = [[0, 0], [0.42, 0], [-0.42, 0], [0.62, -0.75], [-0.62, -0.75], [0, 1], [0.6, 1], [-0.6, 1], [0, -1.9], [0.45, -1.9], [-0.45, -1.9], [0.95, 0], [-0.95, 0], [0, 2], [0.8, 2], [-0.8, 2], [0.95, -1.9], [-0.95, -1.9], [0, -2.9], [0.7, -2.9], [-0.7, -2.9], [0, 3], [1.1, 3], [-1.1, 3], [1.5, 1], [-1.5, 1]];
type Lead = readonly [number, number, number, number];
/** Where the line from a tag to its plane begins and ends. */
export const leadOf = (b: Box, x: number, y: number): Lead => [clamp(x, b.x + 6, b.x + b.w - 6), y < b.y ? b.y : y > b.y + b.h ? b.y + b.h : y, x, y];
const turnOf = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const meet = (a: Lead, b: Lead): boolean => turnOf(a[0], a[1], a[2], a[3], b[0], b[1]) * turnOf(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 && turnOf(b[0], b[1], b[2], b[3], a[0], a[1]) * turnOf(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;
const under = (b: Box, l: Lead): boolean => Math.max(l[0], l[2]) > b.x && Math.min(l[0], l[2]) < b.x + b.w && Math.max(l[1], l[3]) > b.y && Math.min(l[1], l[3]) < b.y + b.h && (meet([b.x, b.y, b.x + b.w, b.y + b.h], l) || meet([b.x, b.y + b.h, b.x + b.w, b.y], l));
/** What a place costs, in pixels of line: lying on another plane, a line that runs under a tag, two lines that cross. A tag moves only for a gain of STAY. */
const ON_PLANE = 80, UNDER = 70, CROSS = 45, STAY = 45;
/** Places labels in order of importance beside their planes, on short lines that keep clear of the other tags, lines and planes. x and y are the plane. */
export function placeLabels(list: readonly Label[], free: Box, taken: readonly Box[], last: ReadonlyMap<string, number>): Placed[] {
  const boxes = new Map<string, { box: Box; lead: Lead; spot: number }>();
  const place = (l: Label, i: number): Box => { const [ax, up] = AROUND[i]!; return { x: l.x + ax * l.w - l.w / 2, y: up <= -1.5 ? l.y + l.lift + (-up - 1.9) * (l.h + 3) : l.y - l.lift - l.h - up * (l.h + 3), w: l.w, h: l.h }; };
  const best = (l: Label): { box: Box; lead: Lead; spot: number } | null => {
    const before = boxes.get(l.id)?.spot ?? last.get(l.id); let found: { box: Box; lead: Lead; spot: number } | null = null, least = Infinity;
    for (let i = 0; i < AROUND.length; i++) {
      const b = place(l, i);
      if (b.x < free.x || b.x + b.w > free.x + free.w || b.y < free.y || b.y + b.h > free.y + free.h) continue;
      const lead = leadOf(b, l.x, l.y); let cost = Math.hypot(lead[2] - lead[0], lead[3] - lead[1]) + i * 0.8 - (i === before ? STAY : 0); if (cost >= least) continue;
      const near = { x: b.x - 3, y: b.y - 2, w: b.w + 6, h: b.h + 4 };
      if (taken.some((u) => shared(u, near) > 0)) continue;
      let clear = true;
      for (const [id, o] of boxes) { if (id === l.id) continue; if (shared(o.box, near) > 0) { clear = false; break; } if (under(o.box, lead)) cost += UNDER; if (under(b, o.lead)) cost += UNDER; if (meet(lead, o.lead)) cost += CROSS; }
      if (!clear || cost >= least) continue;
      for (const o of list) if (holds(near, o.x, o.y)) cost += o === l ? ON_PLANE * 2 : ON_PLANE;
      if (cost < least) { least = cost; found = { box: b, lead, spot: i }; }
    }
    return found;
  };
  // those that can stay where they were have their places first, so one tag coming or going does not set all of them moving
  for (const l of list) {
    const spot = last.get(l.id); if (spot === undefined) continue; const b = place(l, spot), near = { x: b.x - 3, y: b.y - 2, w: b.w + 6, h: b.h + 4 };
    if (b.x < free.x || b.x + b.w > free.x + free.w || b.y < free.y || b.y + b.h > free.y + free.h || taken.some((u) => shared(u, near) > 0) || [...boxes.values()].some((o) => shared(o.box, near) > 0)) continue;
    boxes.set(l.id, { box: b, lead: leadOf(b, l.x, l.y), spot });
  }
  // once in order of importance, and once more now that every tag knows where the others are
  for (let round = 0; round < 2; round++) for (const l of list) { const at = best(l); if (at) boxes.set(l.id, at); }
  return list.flatMap((l) => { const b = boxes.get(l.id); return b ? [{ id: l.id, x: b.box.x, y: b.box.y, spot: b.spot }] : []; });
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
