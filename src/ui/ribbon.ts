// The runway ribbon: the next minutes on the runway, drawn as a runway. "Now" is the threshold at the left.
import { fitNow, slots, type Fit } from '../sim/forecast.ts';
import { LINES, type RunwayEnd } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';

export const INK = { desk: '#162322', asphalt: '#2a3331', paint: '#eef2ea', soft: '#a9b8b2', arrival: '#8ccbe8', departure: '#f2b84b', clear: '#9ad29a', conflict: '#ff8a73' };
export const code = (px: number, weight = 600) => `${weight} ${px}px "Martian Mono Variable", monospace`;
export const words = (px: number, weight = 600) => `${weight} ${px}px "Barlow Semi Condensed", sans-serif`;
const AHEAD = 330; // seconds shown

/** The widest stretch of a block that the ones drawn after it leave free, so its label is never half covered. */
export function open(x0: number, x1: number, over: readonly (readonly [number, number])[]): [number, number] {
  let free: [number, number][] = [[x0, x1]];
  for (const [a, b] of over) free = free.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]]) as [number, number][]).filter(([p, q]) => q > p);
  return free.sort((m, n) => n[1] - n[0] - (m[1] - m[0]))[0] ?? [x0, x0];
}

export class Ribbon {
  readonly canvas = document.createElement('canvas'); folded = false;
  private hits: { id: string; x0: number; x1: number; y0: number; y1: number }[] = [];
  private readonly c = this.canvas.getContext('2d')!;
  private w = 0; private h = 0;

  constructor(onPick: (id: string) => void) {
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', LINES.length > 1 ? 'The next five minutes on each runway' : 'Runway timeline for the next five minutes');
    this.canvas.addEventListener('click', (e) => {
      const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const hit = this.hits.find((k) => x >= k.x0 && x <= k.x1 && y >= k.y0 && y <= k.y1);
      if (hit) onPick(hit.id);
    });
  }
  private size(): void {
    const r = this.canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio);
    if (r.width === this.w && r.height === this.h) return;
    this.w = r.width; this.h = r.height;
    this.canvas.width = r.width * d; this.canvas.height = r.height * d;
    this.c.setTransform(d, 0, 0, d, 0, 0);
  }

  draw(world: World, selected: Plane | null, hot: ReadonlySet<string>): Fit | null {
    if (this.folded) return selected && !selected.takeoff ? fitNow(world, selected) : null; // the card still gives its advice
    this.size(); this.hits = [];
    const { c, w, h } = this, left = 74, at = (s: number) => left + (s / AHEAD) * (w - left - 12); c.clearRect(0, 0, w, h);
    c.font = words(12, 500); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = INK.soft; c.fillText('Now', left - 24, 10);
    for (let m = 1; m * 60 < AHEAD; m++) c.fillText(`${m} min`, at(m * 60), 10);
    if (LINES.length === 1) return this.lane(world, world.end, selected, hot, 20, h - 26, at);
    let mine: Fit | null = null; const ends = [...new Set([...world.flow.arrive, ...world.flow.depart])], room = (h - 24) / Math.max(LINES.length, ends.length);
    for (const [i, end] of ends.entries()) mine = this.lane(world, end, selected?.rwy === end ? selected : null, hot, 20 + i * room, room - 3, at) ?? mine;
    return mine;
  }
  /** One runway, from `top` down. */
  private lane(world: World, end: RunwayEnd, selected: Plane | null, hot: ReadonlySet<string>, top: number, bed: number, at: (s: number) => number): Fit | null {
    const { c, w } = this, left = 74, slim = bed < 36, edge = slim ? 2 : 6;
    c.fillStyle = INK.asphalt; c.fillRect(0, top, w, bed);
    // centreline dashes slide left with time
    c.fillStyle = '#eef2ea2e';
    const step = at(20) - at(0), slide = ((world.time % 20) / 20) * step;
    for (let x = left - slide; x < w; x += step) if (x > left - 4) c.fillRect(x, top + bed / 2 - 1.5, step * 0.55, 3);
    // threshold bars at now
    c.fillStyle = INK.paint;
    const bars = slim ? 4 : 6, pad = slim ? 3 : 5; for (let i = 0; i < bars; i++) c.fillRect(left - 24, top + pad + i * ((bed - pad * 2) / bars), 20, (bed - pad * 2) / bars - (slim ? 1.5 : 3));
    c.font = code(slim ? 14 : 20); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.translate(slim ? 24 : 26, top + bed / 2); c.fillText(end, 0, 1); c.restore();
    for (let m = 1; m * 60 < AHEAD; m++) { c.fillStyle = '#eef2ea30'; c.fillRect(at(m * 60) - 4, top, 1, bed); }

    const list = slots(world, end).filter((s) => s.from < AHEAD);
    let free = 0; const fit = selected && !selected.takeoff ? fitNow(world, selected) : null, drawn = fit?.quick ? fitNow(world, selected!, true) ?? fit : fit;
    const spans = list.map((s) => { const x0 = at(s.from); return [x0, Math.max(x0 + 18, Math.min(w, at(Math.min(s.to, AHEAD))))] as const; });
    for (const [i, s] of list.entries()) if (s.heavy) { // wake: a tail that fades, under every block
      const x1 = spans[i]![1];
      const g = c.createLinearGradient(x1, 0, x1 + (at(75) - at(0)), 0);
      g.addColorStop(0, '#eef2ea3d'); g.addColorStop(1, '#eef2ea00');
      c.fillStyle = g; c.fillRect(x1, top + (slim ? 6 : 14), at(75) - at(0), bed - (slim ? 12 : 28));
    }
    for (const [i, s] of list.entries()) {
      const [x0, x1] = spans[i]!;
      if (!s.over && s.from - free > 14 && at(s.from) - at(Math.max(free, drawn?.to ?? 0)) > 40) { // the gap's length, beside the outline of what is chosen and never under it
        c.font = code(12, 500); c.fillStyle = INK.soft; c.textAlign = 'center';
        c.fillText(`${Math.round(s.from - free)}s`, (at(Math.max(free, drawn?.to ?? 0)) + x0) / 2, slim ? top + bed / 2 + 1 : top + 10);
      }
      if (s.over) { c.fillStyle = '#a9b8b255'; c.fillRect(x0, top + 1, x1 - x0, bed - 2); free = Math.max(free, s.to); continue; } // someone passing over on another runway
      this.block(s.plane, s.kind, x0, x1, top + edge, bed - edge * 2, s.plane === selected?.id, hot.has(s.plane), open(x0, x1, spans.slice(i + 1)), s.waiting);
      free = Math.max(free, s.to);
    }
    if (drawn) {
      const x0 = at(0), x1 = at(drawn.to);
      c.setLineDash([5, 4]); c.lineWidth = 2; c.strokeStyle = drawn.ok ? INK.clear : INK.conflict;
      c.strokeRect(x0 + 1, top + edge / 2, x1 - x0 - 2, bed - edge); c.setLineDash([]);
      if (!drawn.ok) { c.save(); c.beginPath(); c.rect(x0, top + edge / 2, x1 - x0, bed - edge); c.clip(); c.strokeStyle = '#ff8a7366'; c.lineWidth = 2; for (let x = x0 - bed; x < x1; x += 9) { c.beginPath(); c.moveTo(x, top + bed); c.lineTo(x + bed, top); c.stroke(); } c.restore(); }
    }
    return fit;
  }

  private block(id: string, kind: 'land' | 'depart' | 'cross', x0: number, x1: number, y: number, h: number, on: boolean, bad: boolean, [from, to]: readonly [number, number], waiting = false): void {
    const { c } = this, land = kind === 'land', n = Math.min(6, h / 4), slim = h < 30;
    const width = Math.max(18, x1 - x0);
    c.beginPath();
    if (land) { c.moveTo(x0, y); c.lineTo(x0 + width, y); c.lineTo(x0 + width, y + h); c.lineTo(x0, y + h); c.lineTo(x0, y + h / 2 + n); c.lineTo(x0 + n, y + h / 2); c.lineTo(x0, y + h / 2 - n); }
    else { c.moveTo(x0, y); c.lineTo(x0 + width, y); c.lineTo(x0 + width, y + h / 2 - n); c.lineTo(x0 + width - n, y + h / 2); c.lineTo(x0 + width, y + h / 2 + n); c.lineTo(x0 + width, y + h); c.lineTo(x0, y + h); }
    c.closePath();
    c.fillStyle = kind === 'cross' ? INK.soft : land ? INK.arrival : INK.departure; c.globalAlpha = waiting ? 0.55 : 1; c.fill(); c.globalAlpha = 1;
    if (on || bad) { c.lineWidth = 2.5; c.strokeStyle = bad ? INK.conflict : INK.paint; c.stroke(); }
    c.save(); c.clip();
    c.fillStyle = INK.desk; c.textAlign = 'left'; c.font = code(12);
    const x = Math.max(from + (land && from === x0 ? 10 : 6), 78);
    const label = `${land ? '▼' : kind === 'cross' ? '↕' : '▲'}${id}`;
    // whole on one line, else airline over number, a little smaller if it must be; never cut off
    const room = to - x - 2, one = to - from > 78, need = c.measureText(one ? label : id.slice(3)).width, size = Math.min(12, (12 * room) / need);
    if (size < 9) { c.restore(); this.hits.push({ id, x0, x1: x0 + width, y0: y, y1: y + h }); return; }
    c.font = code(size); if (one) c.fillText(label, x, y + h / 2 + 1); else if (slim) c.fillText(id.slice(3), x, y + h / 2 + 1); else { c.fillText(id.slice(0, 3), x, y + h / 2 - 6); c.fillText(id.slice(3), x, y + h / 2 + 8); }
    c.restore();
    this.hits.push({ id, x0, x1: x0 + width, y0: y, y1: y + h });
  }
}
