// A small map that stays on screen: the airport to scale, with the way in and the way out folded up at its ends.
import airfield from '../../data/ksan/airfield.json';
import { type P2, clamp } from '../sim/geom.ts';
import { RUNWAY } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { eyeOf } from '../render/rig.ts';
import type { View } from '../view.ts';
import { describe } from './describe.ts';
import { cls, h, text } from './dom.ts';

const C = { field: '#3b4d49', runway: '#101a19', paint: '#eef2ea', soft: '#a9b8b2', in: '#8ccbe8', out: '#f2b84b', bad: '#ff8a73', desk: '#162322' };
/** The part drawn to scale, metres. */
const CORE = { x0: -270, x1: 2880, z0: -610, z1: 600 };
const WIDE = 96, SLIM = 24, EDGE = 12, FAR = 5200, NM = 1852, EVERY = 60;
const STILL: ReadonlySet<string> = new Set(['gate', 'parked']);

export interface Frame { w: number; h: number; scale: number; left: number; right: number }
/** The arrivals' end of the runway gets the room. */
export function frameFor(w: number, end: World['end']): Frame {
  const left = end === '27' ? SLIM : WIDE, right = end === '27' ? WIDE : SLIM, scale = (w - left - right) / (CORE.x1 - CORE.x0);
  return { w, h: Math.round((CORE.z1 - CORE.z0) * scale + EDGE * 2), scale, left, right };
}
/** Distance beyond the airport, squeezed: the first miles get most of the room and nothing falls off the edge. */
const squeeze = (metres: number, room: number): number => room * (1 - Math.exp(-metres / FAR));
export function toMap(f: Frame, x: number, z: number): P2 {
  const cx = clamp(x, CORE.x0, CORE.x1), cz = clamp(z, CORE.z0, CORE.z1);
  return [f.left + (cx - CORE.x0) * f.scale + squeeze(Math.max(0, x - CORE.x1), f.right - 5) - squeeze(Math.max(0, CORE.x0 - x), f.left - 5),
    EDGE + (cz - CORE.z0) * f.scale + squeeze(Math.max(0, z - CORE.z1), EDGE - 5) - squeeze(Math.max(0, CORE.z0 - z), EDGE - 5)];
}
/** The ground under a point of the map, or null where the map is squeezed. */
export function toGround(f: Frame, x: number, y: number): P2 | null {
  const gx = (x - f.left) / f.scale + CORE.x0, gz = (y - EDGE) / f.scale + CORE.z0;
  return gx < CORE.x0 || gx > CORE.x1 || gz < CORE.z0 || gz > CORE.z1 ? null : [gx, gz];
}

export class MiniMap {
  readonly root = h('section.mini', { 'aria-label': 'Minimap' });
  folded: boolean;
  private readonly canvas = h('canvas', { role: 'img' }) as HTMLCanvasElement;
  private readonly fold = h('button.fold', { type: 'button', title: 'Minimap (B)' });
  private readonly c = this.canvas.getContext('2d')!;
  private back: HTMLCanvasElement | null = null; private made = ''; private f: Frame = frameFor(380, '27');
  private spots: { p: Plane; x: number; y: number }[] = []; private hover: string | null = null; private last = 0;
  private readonly view: View; private readonly kept: (folded: boolean) => void;

  constructor(view: View, choose: (id: string) => void, folded: boolean, kept: (folded: boolean) => void) {
    this.view = view; this.folded = folded; this.kept = kept;
    void document.fonts.load('500 11px "Barlow Semi Condensed"').then(() => { this.made = ''; }); // the still part was drawn before the letters came
    this.fold.onclick = () => this.toggle(); this.root.append(this.canvas, this.fold); this.label();
    this.canvas.onpointermove = (e) => { this.hover = this.near(e)?.id ?? null; this.canvas.style.cursor = this.hover || toGround(this.f, e.offsetX, e.offsetY) ? 'pointer' : ''; };
    this.canvas.onpointerleave = () => { this.hover = null; };
    this.canvas.onclick = (e) => { const p = this.near(e), at = toGround(this.f, e.offsetX, e.offsetY); if (p) choose(p.id); else if (at) view.look(at[0], at[1]); };
  }
  toggle(): void { this.folded = !this.folded; this.kept(this.folded); this.label(); }
  private label(): void { this.canvas.hidden = this.folded; text(this.fold, this.folded ? 'Show minimap' : 'Fold'); this.fold.setAttribute('aria-expanded', String(!this.folded)); cls(this.root, 'folded', this.folded); }
  private near(e: MouseEvent): Plane | null {
    let best: Plane | null = null, d = matchMedia('(pointer: coarse)').matches ? 22 : 13;
    for (const s of this.spots) { const k = Math.hypot(s.x - e.offsetX, s.y - e.offsetY) + (STILL.has(s.p.phase) ? 5 : 0); if (k < d) { d = k; best = s.p; } } // one that moves wins over one at its gate
    return best;
  }

  draw(now: number, w: World, selected: string | null, hot: ReadonlySet<string>): void {
    if (this.folded || now - this.last < EVERY) return;
    this.last = now; const width = this.canvas.clientWidth; if (!width) return;
    const d = Math.min(2, devicePixelRatio), key = `${width}|${d}|${w.end}`, c = this.c;
    if (key !== this.made) { this.made = key; this.f = frameFor(width, w.end); this.canvas.style.height = `${this.f.h}px`; this.canvas.width = width * d; this.canvas.height = this.f.h * d; this.back = this.ground(d, w.end); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); c.drawImage(this.back!, 0, 0); c.setTransform(d, 0, 0, d, 0, 0);
    this.looking();
    this.spots = w.planes.map((p) => { const [x, y] = toMap(this.f, p.x, p.z); return { p, x, y }; });
    const rank = (p: Plane) => (p.id === selected ? 3 : hot.has(p.id) ? 2 : STILL.has(p.phase) ? 0 : 1);
    for (const s of [...this.spots].sort((a, b) => rank(a.p) - rank(b.p))) this.plane(s, s.p.id === selected, hot.has(s.p.id));
    this.names(selected, hot);
    this.canvas.setAttribute('aria-label', `Map of the airport: ${w.planes.filter((p) => p.arrival && p.alt > 1).length} planes on the way in, ${w.planes.filter((p) => p.alt <= 1 && !STILL.has(p.phase)).length} moving on the ground`);
  }
  /** Everything that does not move, drawn once. */
  private ground(d: number, end: World['end']): HTMLCanvasElement {
    const { f } = this, el = document.createElement('canvas'), c = el.getContext('2d')!; el.width = f.w * d; el.height = f.h * d; c.scale(d, d);
    const shape = new Path2D(), at = (x: number, z: number) => toMap(f, x, z);
    for (const poly of airfield.pavement as number[][][]) { poly.forEach(([x, z], i) => { const [u, v] = at(x!, z!); if (i) shape.lineTo(u, v); else shape.moveTo(u, v); }); shape.closePath(); }
    c.fillStyle = C.field; c.fill(shape, 'evenodd');
    const [x0, y] = at(0, 0), [x1] = at(RUNWAY.length, 0); c.fillStyle = C.runway; c.fillRect(x0, y - 3.5, x1 - x0, 7);
    c.strokeStyle = C.paint; c.lineWidth = 1; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(x0 + 3, y); c.lineTo(x1 - 3, y); c.stroke();
    // the way in, with a tick at 1, 3 and 6 miles
    const out = end === '27' ? 1 : -1, from = end === '27' ? RUNWAY.length : 0; c.strokeStyle = C.in; c.globalAlpha = 0.55; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(at(from, 0)[0], y); c.lineTo(at(from + out * 60000, 0)[0], y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    c.fillStyle = C.soft; c.strokeStyle = C.soft; c.font = '500 11px "Barlow Semi Condensed"'; c.textAlign = 'center';
    for (const n of [1, 3, 6]) { const u = at(from + out * n * NM, 0)[0]; c.beginPath(); c.moveTo(u, y - 4); c.lineTo(u, y + 4); c.stroke(); c.fillText(n === 6 ? '6 nm' : String(n), u, y + 16); }
    return el;
  }
  /** Where the camera stands and which way it faces. */
  private looking(): void {
    const o = this.view.kept; if (!o) return;
    const c = this.c, e = eyeOf(o), [x, y] = toMap(this.f, e.x, e.z), a = o.yaw, r = 26;
    c.fillStyle = '#eef2ea38'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a - 0.45, a + 0.45); c.closePath(); c.fill(); c.fillStyle = C.paint; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill();
  }
  private plane({ p, x, y }: { p: Plane; x: number; y: number }, on: boolean, bad: boolean): void {
    const c = this.c, still = STILL.has(p.phase), colour = bad ? C.bad : p.arrival ? C.in : C.out;
    if (still && !on) { c.globalAlpha = 0.6; c.fillStyle = colour; c.beginPath(); c.arc(x, y, 1.8, 0, 7); c.fill(); c.globalAlpha = 1; return; }
    if (on || describe(p).wants) { c.strokeStyle = C.paint; c.lineWidth = on ? 2 : 1.2; c.beginPath(); c.arc(x, y, on ? 9 : 8, 0, 7); c.stroke(); }
    c.save(); c.translate(x, y); c.rotate(p.h); c.fillStyle = colour; c.strokeStyle = C.desk; c.lineWidth = 2; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(6.5, 0); c.lineTo(-4.5, 4.5); c.lineTo(-2.2, 0); c.lineTo(-4.5, -4.5); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  /** Names for the chosen plane, the one under the pointer, any in trouble and those on the way in, where they fit. */
  private names(selected: string | null, hot: ReadonlySet<string>): void {
    const c = this.c, used: { x: number; y: number; w: number }[] = []; c.font = '600 11px "Barlow Semi Condensed"'; c.textAlign = 'left';
    const rank = (p: Plane) => (p.id === this.hover ? 0 : p.id === selected ? 1 : hot.has(p.id) ? 2 : p.arrival && p.alt > 1 ? 3 : 9);
    for (const { p, x, y } of this.spots.filter((s) => rank(s.p) < 9).sort((a, b) => rank(a.p) - rank(b.p) || a.x - b.x)) {
      const w = c.measureText(p.id).width + 6, u = clamp(x - w / 2, 1, this.f.w - w - 1);
      const v = [y - 25, y + 11, y - 40, y + 26].find((t) => t > 0 && t < this.f.h - 15 && !used.some((q) => Math.abs(q.y - t) < 15 && u < q.x + q.w && q.x < u + w)); if (v === undefined) continue;
      used.push({ x: u, y: v, w }); c.fillStyle = '#162322d9'; c.fillRect(u, v, w, 14); c.fillStyle = hot.has(p.id) ? C.bad : C.paint; c.fillText(p.id, u + 3, v + 11);
    }
  }
}
