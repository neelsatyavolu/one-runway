// A plain map of the airport. It is the fallback when WebGL is missing, and was the first playable version.
import type { Box } from '../ui/layout.ts';
import { type P2, clamp } from '../sim/geom.ts';
import { EDGES, LINES, offLine, STANDS } from '../sim/network.ts';
import { MIDDLE, RINGS, SURVEYED, TOWER } from './site.ts';
import type { Plane } from '../sim/plane.ts';
import type { CameraMode, Spot, Shown, View } from '../view.ts';

const C = { ground: '#4c5c4a', water: '#35586a', apron: '#67716f', line: '#d8b04a', runway: '#3a4244', paint: '#eef2ea', plane: '#ffffff', in: '#8ccbe8', out: '#f2b84b' };

export class MapView implements View {
  readonly mode: CameraMode = 'overhead';
  readonly ear = { ...TOWER, rx: 1, rz: 0, inside: true }; // on the map one still sits in the tower
  private readonly canvas = document.createElement('canvas');
  private readonly c = this.canvas.getContext('2d')!;
  private readonly shape = new Path2D();
  private readonly lines = new Path2D();
  private scale = 0.4; private cx = MIDDLE[0] + (SURVEYED ? 0 : 30); private cz = MIDDLE[1] + (SURVEYED ? 0 : 60);
  private routes: { on: readonly P2[] | null; others: readonly (readonly P2[])[] } = { on: null, others: [] };
  private spots = new Map<string, Spot>();

  constructor(stage: HTMLElement) {
    stage.replaceChildren(this.canvas);
    for (const poly of RINGS) { poly.forEach(([x, z], i) => (i ? this.shape.lineTo(x!, z!) : this.shape.moveTo(x!, z!))); this.shape.closePath(); }
    for (const e of EDGES) e.points.forEach(([x, z], i) => (i ? this.lines.lineTo(x, z) : this.lines.moveTo(x, z)));
    this.resize();
    let from: [number, number] | null = null;
    this.canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
    addEventListener('pointermove', (e) => { if (!from) return; this.cx -= (e.clientX - from[0]) / this.scale; this.cz -= (e.clientY - from[1]) / this.scale; from = [e.clientX, e.clientY]; });
    addEventListener('pointerup', () => { from = null; });
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.scale = clamp(this.scale * Math.exp(-e.deltaY * 0.0015), 0.03, 4); }, { passive: false });
  }
  resize(): void {
    const d = Math.min(2, devicePixelRatio);
    this.canvas.width = innerWidth * d; this.canvas.height = innerHeight * d;
    this.scale = Math.max(0.12, (innerWidth - (innerWidth > 860 ? 560 : 20)) / 3000);
  }
  setCamera(): void {}
  under(x: number, y: number): P2 { return [(x - innerWidth / 2) / this.scale + this.cx, (y - innerHeight / 2 + 40) / this.scale + this.cz]; }
  goTo(x: number, y: number): void { this.cx += (x - innerWidth / 2) / this.scale; this.cz += (y - innerHeight / 2 + 40) / this.scale; this.scale = Math.max(this.scale, 1); }
  frame(points: readonly P2[], free: Box): void {
    if (!points.length) return; const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    this.scale = clamp(Math.min(free.w / (x1 - x0 + 80), free.h / (z1 - z0 + 80)) * 0.9, 0.03, 4);
    this.cx = (x0 + x1) / 2 - (free.x + free.w / 2 - innerWidth / 2) / this.scale; this.cz = (z0 + z1) / 2 - (free.y + free.h / 2 - innerHeight / 2 + 40) / this.scale;
  }
  look(x: number, z: number): void { this.cx = x; this.cz = z; this.scale = Math.max(this.scale, 1); }
  show(id: string): void { const s = this.spots.get(id); if (s) this.goTo(s.x, s.y); }
  dispose(): void { this.canvas.remove(); }
  setRoutes(on: readonly P2[] | null, others: readonly (readonly P2[])[]): void { this.routes = { on, others }; }
  onScreen(points: readonly P2[]): [number, number][] { return points.map(([x, z]) => [(x - this.cx) * this.scale + innerWidth / 2, (z - this.cz) * this.scale + innerHeight / 2 - 40]); }
  spot(id: string): Spot | null { return this.spots.get(id) ?? null; }
  pick(x: number, y: number): string | null {
    let best: string | null = null, near = 26;
    for (const [id, s] of this.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < near) { near = d; best = id; } }
    return best;
  }

  draw(game: Shown): void {
    const { c, scale } = this, d = Math.min(2, devicePixelRatio);
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = C.ground; c.fillRect(0, 0, innerWidth, innerHeight);
    c.translate(innerWidth / 2, innerHeight / 2 - 40); c.scale(scale, scale); c.translate(-this.cx, -this.cz);
    c.fillStyle = C.apron; c.fill(this.shape, 'evenodd');
    c.lineCap = 'butt';
    for (const l of LINES) { c.strokeStyle = C.runway; c.lineWidth = l.width; c.beginPath(); c.moveTo(...offLine(l, 0, 0)); c.lineTo(...offLine(l, l.length, 0)); c.stroke(); }
    for (const l of LINES) { c.strokeStyle = C.paint; c.lineWidth = 1.5; c.setLineDash([36, 24]); c.beginPath(); c.moveTo(...offLine(l, 60, 0)); c.lineTo(...offLine(l, l.length - 60, 0)); c.stroke(); } c.setLineDash([]);
    c.strokeStyle = '#d8b04a88'; c.lineWidth = Math.max(0.8, 0.7 / scale); c.stroke(this.lines);
    c.fillStyle = C.paint; c.font = '500 13px "Martian Mono Variable"'; c.textAlign = 'center';
    if (scale > 0.5) for (const s of Object.values(STANDS)) c.fillText(s.id, s.stop[0] + Math.cos(s.heading) * 16, s.stop[1] + Math.sin(s.heading) * 16);
    for (const r of this.routes.others) this.route(r, '#f2b84b66', 5);
    if (this.routes.on) this.route(this.routes.on, C.out, 12);
    this.spots.clear();
    for (const p of game.seen.planes) this.plane(p, p.id === game.selected);
  }
  private route(points: readonly P2[], colour: string, width: number): void {
    const { c } = this; c.beginPath(); points.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
    c.strokeStyle = colour; c.lineWidth = Math.max(width, width / 3 / this.scale); c.lineJoin = c.lineCap = 'round'; c.stroke();
  }
  private plane(p: Plane, on: boolean): void {
    const { c } = this, grow = Math.max(1, 0.36 / this.scale), L = p.type.length * grow, S = p.type.span * grow, n = p.type.nose * grow;
    c.save(); c.translate(p.x, p.z); c.rotate(p.h);
    c.fillStyle = on ? C.out : C.plane; if (p.phase === 'gate' || p.phase === 'parked') c.globalAlpha = 0.6;
    c.beginPath(); c.ellipse(n - L / 2, 0, L / 2, L * 0.055, 0, 0, 7);
    c.moveTo(n - L * 0.36, 0); c.lineTo(n - L * 0.6, S / 2); c.lineTo(n - L * 0.66, S / 2); c.lineTo(n - L * 0.56, 0); c.lineTo(n - L * 0.66, -S / 2); c.lineTo(n - L * 0.6, -S / 2);
    c.moveTo(n - L * 0.86, 0); c.lineTo(n - L * 0.98, S * 0.18); c.lineTo(n - L, 0); c.lineTo(n - L * 0.98, -S * 0.18); c.fill(); c.restore();
    const x = (p.x - this.cx) * this.scale + innerWidth / 2, y = (p.z - this.cz) * this.scale + innerHeight / 2 - 40;
    this.spots.set(p.id, { x, y, on: x > 0 && x < innerWidth && y > 40 && y < innerHeight - 130, near: 1, size: p.type.length * Math.max(this.scale, 0.36) });
  }
}
