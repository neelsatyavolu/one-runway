// Two small maps that stay on screen: the sky round the airport with everyone's way in, and the airport with everyone's way over the ground.
import { type P2, clamp } from '../sim/geom.ts';
import { LINES, RUNWAY, lineOf, offLine } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { eyeOf } from '../render/rig.ts';
import { ATL, RINGS, SFO, SURVEYED, TERMINALS } from '../render/site.ts';
import type { View } from '../view.ts';
import { describe } from './describe.ts';
import { cls, h, text } from './dom.ts';

const C = { field: '#3b4d49', house: '#56665f', runway: '#101a19', paint: '#eef2ea', soft: '#a9b8b2', in: '#8ccbe8', out: '#f2b84b', bad: '#ff8a73', desk: '#162322' };
/** Milliseconds between two drawings of the maps while the player does nothing. */
const SLOW = 95;
const NM = 1852, EVERY = 33, RINGS_NM = [3, 6, 9, 12];
const STILL: ReadonlySet<string> = new Set(['gate', 'parked']);

/** A piece of ground drawn to scale, north up. */
export interface Frame { w: number; h: number; scale: number; x0: number; z0: number }
const frame = (w: number, x0: number, x1: number, z0: number, z1: number): Frame => { const scale = w / (x1 - x0); return { w, h: Math.round((z1 - z0) * scale), scale, x0, z0 }; };
export const airportFrame = (w: number): Frame => (ATL ? frame(w, -620, 3260, -420, 1560) : SFO ? frame(w, -330, 3700, -1010, 1880) : frame(w, -330, 2960, -600, 620));
/** From where planes join to where they leave, with the room on the side they come from. */
export const skyFrame = (w: number, end: World['end']): Frame => (lineOf(end).high === end ? frame(w, -5500, 29500, -9200, 9200) : frame(w, RUNWAY.length - 29500, RUNWAY.length + 5500, -11800, 10000));
export const toMap = (f: Frame, x: number, z: number): P2 => [(x - f.x0) * f.scale, (z - f.z0) * f.scale];
export const toGround = (f: Frame, x: number, y: number): P2 => [x / f.scale + f.x0, y / f.scale + f.z0];
const inside = (f: Frame, x: number, y: number, edge = 2): boolean => x > edge && y > edge && x < f.w - edge && y < f.h - edge;

/** The way a plane still has to go: down to the runway, or over the ground. */
export function wayAhead(p: Plane): P2[] {
  const out: P2[] = [], walk = (path: { at(s: number): { x: number; z: number } }, from: number, to: number, step: number) => { for (let s = from; s < to; s += step) { const q = path.at(s); out.push([q.x, q.z]); } const q = path.at(Math.max(from, to)); out.push([q.x, q.z]); };
  if (p.air && (p.phase === 'pattern' || p.phase === 'final' || p.phase === 'goaround')) walk(p.air.path, p.air.s, p.air.threshold, 250);
  else if (p.drive && (p.phase === 'taxiOut' || p.phase === 'push' || p.phase === 'crossing' || p.phase === 'rollout' || (p.phase === 'taxiIn' && p.routed))) walk(p.drive.path, p.drive.s, p.drive.path.length, 12);
  return out;
}

interface Pane { root: HTMLElement; canvas: HTMLCanvasElement; c: CanvasRenderingContext2D; f: Frame; back: HTMLCanvasElement | null; made: string; spots: { p: Plane; x: number; y: number }[] }
export class MiniMap {
  readonly root = h('section.mini', { 'aria-label': 'Minimaps' });
  folded: boolean;
  private readonly fold = h('button.fold', { type: 'button', title: 'Minimaps (B)' });
  private readonly sky = this.pane('Approach'); private readonly field = this.pane('Airport');
  private hover: string | null = null; private last = 0;
  private readonly view: View; private readonly choose: (id: string) => void; private readonly kept: (folded: boolean) => void;

  constructor(view: View, choose: (id: string) => void, folded: boolean, kept: (folded: boolean) => void) {
    this.view = view; this.choose = choose; this.folded = folded; this.kept = kept;
    void document.fonts.load('500 11px "Barlow Semi Condensed"').then(() => { this.sky.made = this.field.made = ''; }); // the still part was drawn before the letters came
    this.fold.onclick = () => this.toggle(); this.root.append(this.fold, this.sky.root, this.field.root); this.label();
  }
  private pane(name: string): Pane {
    const canvas = h('canvas', { role: 'img' }) as HTMLCanvasElement, p: Pane = { root: h('div.pane', {}, h('h4', {}, name), canvas), canvas, c: canvas.getContext('2d')!, f: airportFrame(340), back: null, made: '', spots: [] };
    canvas.onpointermove = (e) => { this.hover = this.near(p, e)?.id ?? null; canvas.style.cursor = 'pointer'; };
    canvas.onpointerleave = () => { this.hover = null; };
    canvas.onclick = (e) => { const q = this.near(p, e); if (q) this.choose(q.id); else if (p === this.field) this.view.look(...toGround(p.f, e.offsetX, e.offsetY)); };
    return p;
  }
  toggle(): void { this.folded = !this.folded; this.kept(this.folded); this.label(); }
  private label(): void { this.sky.root.hidden = this.field.root.hidden = this.folded; text(this.fold, this.folded ? 'Show minimaps' : 'Fold'); this.fold.setAttribute('aria-expanded', String(!this.folded)); cls(this.root, 'folded', this.folded); }
  private near(pane: Pane, e: MouseEvent): Plane | null {
    let best: Plane | null = null, d = matchMedia('(pointer: coarse)').matches ? 22 : 13;
    for (const s of pane.spots) { const k = Math.hypot(s.x - e.offsetX, s.y - e.offsetY) + (STILL.has(s.p.phase) ? 5 : 0); if (k < d) { d = k; best = s.p; } } // one that moves wins over one at its gate
    return best;
  }

  private asked = ''; private drawn = -Infinity;
  /** `trying`: the route under the pointer in the card, before it is given. */
  draw(now: number, w: World, selected: string | null, hot: ReadonlySet<string>, trying: readonly P2[]): void {
    if (this.folded || now - this.last < EVERY) return;
    // on the maps the planes creep by a few pixels a second: only what the player does is shown at once
    const o = this.view.kept, state = `${selected}|${this.hover}|${hot.size}|${trying.length}|${w.end}|${o ? `${Math.round(o.x)},${Math.round(o.z)},${Math.round(o.far)},${o.yaw.toFixed(2)}` : ''}`, asked = state !== this.asked;
    if (!asked && now - this.drawn < SLOW) return;
    this.last = now; const width = this.field.canvas.clientWidth; if (!width) return;
    this.asked = state; this.drawn = now;
    this.start(this.sky, skyFrame(width, w.end), w.end, (c, f) => this.air(c, f, w.end)); this.start(this.field, airportFrame(width), w.end, (c, f) => this.ground(c, f));
    const flying = (p: Plane) => p.alt > 1;
    this.fill(this.sky, w.planes.filter(flying), selected, hot, []);
    this.fill(this.field, w.planes, selected, hot, trying);
    this.sky.canvas.setAttribute('aria-label', `Approach map: ${w.planes.filter((p) => p.arrival && flying(p)).length} planes on the way in`);
    this.field.canvas.setAttribute('aria-label', `Airport map: ${w.planes.filter((p) => !flying(p) && !STILL.has(p.phase)).length} planes moving on the ground`);
  }
  private start(pane: Pane, f: Frame, end: string, still: (c: CanvasRenderingContext2D, f: Frame) => void): void {
    const d = Math.min(2, devicePixelRatio), key = `${f.w}|${d}|${end}`, { canvas, c } = pane;
    if (key !== pane.made) {
      pane.made = key; pane.f = f; canvas.style.height = `${f.h}px`; canvas.width = f.w * d; canvas.height = f.h * d;
      const back = pane.back = document.createElement('canvas'), b = back.getContext('2d')!; back.width = canvas.width; back.height = canvas.height; b.scale(d, d); still(b, f);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); c.drawImage(pane.back!, 0, 0); c.setTransform(d, 0, 0, d, 0, 0);
  }
  private fill(pane: Pane, planes: readonly Plane[], selected: string | null, hot: ReadonlySet<string>, trying: readonly P2[]): void {
    const { f, c } = pane, rank = (p: Plane) => (p.id === selected ? 3 : p.id === this.hover || hot.has(p.id) ? 2 : STILL.has(p.phase) ? 0 : 1);
    if (pane === this.field) this.looking(c, f);
    pane.spots = planes.map((p) => { const [x, y] = toMap(f, p.x, p.z); return { p, x, y }; }).filter((s) => inside(f, s.x, s.y)).sort((a, b) => rank(a.p) - rank(b.p));
    for (const { p } of pane.spots) if (rank(p)) this.way(c, f, wayAhead(p), hot.has(p.id) ? C.bad : p.arrival ? C.in : C.out, p.id === selected || p.id === this.hover, pane === this.sky, !!selected);
    if (trying.length) this.way(c, f, trying, C.paint, true, false);
    for (const s of pane.spots) this.plane(c, s, s.p.id === selected, hot.has(s.p.id));
    this.names(pane, selected, hot);
  }
  /** The way still to go, brighter for the chosen plane, ending in a dot. */
  private way(c: CanvasRenderingContext2D, f: Frame, way: readonly P2[], colour: string, on: boolean, dashed: boolean, quiet = false): void {
    if (way.length < 2) return;
    c.strokeStyle = c.fillStyle = colour; c.globalAlpha = on ? 1 : quiet ? 0.28 : 0.5; c.lineWidth = on ? 3.4 : 1.3; c.lineJoin = 'round'; c.setLineDash(dashed && !on ? [4, 3] : []);
    c.beginPath(); way.forEach(([x, z], i) => { const [u, v] = toMap(f, x, z); if (i) c.lineTo(u, v); else c.moveTo(u, v); });
    if (on) { c.strokeStyle = C.desk; c.lineWidth = 6.5; c.stroke(); c.strokeStyle = colour; c.lineWidth = 3.4; }
    c.stroke(); c.setLineDash([]);
    const [u, v] = toMap(f, ...way[way.length - 1]!); c.beginPath(); c.arc(u, v, on ? 4.5 : 2, 0, 7); c.fill(); c.globalAlpha = 1;
  }
  private ground(c: CanvasRenderingContext2D, f: Frame): void {
    const shape = new Path2D();
    for (const poly of RINGS) { poly.forEach(([x, z], i) => { const [u, v] = toMap(f, x!, z!); if (i) shape.lineTo(u, v); else shape.moveTo(u, v); }); shape.closePath(); }
    c.fillStyle = C.field; c.fill(shape, 'evenodd');
    c.fillStyle = C.house; for (const t of TERMINALS) { c.beginPath(); t.p.forEach(([x, z], i) => { const [u, v] = toMap(f, x, z); if (i) c.lineTo(u, v); else c.moveTo(u, v); }); c.fill(); }
    const bar = (l: (typeof LINES)[number], inset: number) => { c.beginPath(); c.moveTo(...toMap(f, ...offLine(l, inset / f.scale, 0))); c.lineTo(...toMap(f, ...offLine(l, l.length - inset / f.scale, 0))); c.stroke(); };
    c.strokeStyle = C.runway; c.lineWidth = SURVEYED ? 5.5 : 7; for (const l of LINES) bar(l, 0);
    c.strokeStyle = C.paint; c.lineWidth = 1; c.setLineDash([5, 4]); for (const l of LINES) bar(l, 3);
  }
  private air(c: CanvasRenderingContext2D, f: Frame, end: World['end']): void {
    const high = lineOf(end).high === end, out = high ? 1 : -1, from = high ? RUNWAY.length : 0, y = toMap(f, 0, 0)[1], [t] = toMap(f, from, 0);
    c.strokeStyle = C.field; c.lineWidth = 1; c.fillStyle = C.soft; c.font = '500 11px "Barlow Semi Condensed"'; c.textAlign = 'center';
    for (const n of RINGS_NM) { c.beginPath(); c.arc(t, y, n * NM * f.scale, 0, 7); c.stroke(); }
    c.setLineDash([2, 3]); c.beginPath(); c.moveTo(t, y); c.lineTo(out > 0 ? f.w : 0, y); c.stroke(); c.setLineDash([]);
    this.marks = [];
    for (const n of RINGS_NM) { const u = toMap(f, from + out * n * NM, 0)[0]; this.marks.push({ x: u - (n === 12 ? 15 : 9), y: y + 5, w: n === 12 ? 30 : 18 }); c.fillStyle = C.desk; c.fillRect(u - (n === 12 ? 15 : 9), y + 5, n === 12 ? 30 : 18, 13); c.fillStyle = C.soft; c.fillText(n === 12 ? '12 nm' : String(n), u, y + 15); }
    c.strokeStyle = C.paint; c.lineWidth = SURVEYED ? 1.6 : 3; for (const l of LINES) { c.beginPath(); c.moveTo(...toMap(f, ...offLine(l, 0, 0))); c.lineTo(...toMap(f, ...offLine(l, l.length, 0))); c.stroke(); }
  }
  /** Where the camera stands and which way it faces. */
  private looking(c: CanvasRenderingContext2D, f: Frame): void {
    const o = this.view.kept; if (!o) return;
    const e = eyeOf(o), at = toMap(f, e.x, e.z), x = clamp(at[0], 3, f.w - 3), y = clamp(at[1], 3, f.h - 3), a = o.yaw, r = 30;
    c.fillStyle = '#eef2ea30'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a - 0.45, a + 0.45); c.closePath(); c.fill(); c.fillStyle = C.paint; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill();
  }
  private plane(c: CanvasRenderingContext2D, { p, x, y }: { p: Plane; x: number; y: number }, on: boolean, bad: boolean): void {
    const colour = bad ? C.bad : p.arrival ? C.in : C.out;
    if (STILL.has(p.phase) && !on) { c.globalAlpha = 0.6; c.fillStyle = colour; c.beginPath(); c.arc(x, y, 1.8, 0, 7); c.fill(); c.globalAlpha = 1; return; }
    if (on || describe(p).wants) { c.strokeStyle = C.paint; c.lineWidth = on ? 2 : 1.2; c.beginPath(); c.arc(x, y, on ? 9 : 8, 0, 7); c.stroke(); }
    c.save(); c.translate(x, y); c.rotate(p.h); c.fillStyle = colour; c.strokeStyle = C.desk; c.lineWidth = 2; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(6.5, 0); c.lineTo(-4.5, 4.5); c.lineTo(-2.2, 0); c.lineTo(-4.5, -4.5); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  /** Where the figures of the scale are, which names keep off if they can. */
  private marks: { x: number; y: number; w: number }[] = [];
  /** Names in the sky; on the ground for the chosen plane, the one under the pointer and any in trouble. Where they fit. */
  private names(pane: Pane, selected: string | null, hot: ReadonlySet<string>): void {
    const { c, f } = pane, used = [{ x: 0, y: 6, w: 66 }, ...(pane === this.sky ? [{ x: f.w - 44, y: 10, w: 44 }] : [])]; /* the pane's title, and the button to fold it */ c.font = '600 11px "Barlow Semi Condensed"'; c.textAlign = 'left';
    const rank = (p: Plane) => (p.id === this.hover ? 0 : p.id === selected ? 1 : hot.has(p.id) ? 2 : pane === this.sky ? 3 : 9);
    for (const { p, x, y } of pane.spots.filter((s) => rank(s.p) < 9).sort((a, b) => rank(a.p) - rank(b.p) || a.x - b.x)) {
      const w = c.measureText(p.id).width + 6, u = clamp(x - w / 2, 1, f.w - w - 1);
      const at = [y - 25, y + 11, y - 40, y + 26], clear = (t: number, of: typeof used) => t > 0 && t < f.h - 15 && !of.some((q) => Math.abs(q.y - t) < 15 && u < q.x + q.w && q.x < u + w);
      const v = (pane === this.sky ? at.find((t) => clear(t, [...used, ...this.marks])) : undefined) ?? at.find((t) => clear(t, used)); if (v === undefined) continue;
      used.push({ x: u, y: v, w }); c.fillStyle = '#162322d9'; c.fillRect(u, v, w, 14); c.fillStyle = hot.has(p.id) ? C.bad : C.paint; c.fillText(p.id, u + 3, v + 11);
    }
  }
}
