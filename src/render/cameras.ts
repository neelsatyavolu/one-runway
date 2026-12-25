// Where the player looks from. Every view is the same camera standing somewhere else, so the same
// drag, turn and zoom work in all of them. The arithmetic is in rig.ts.
import type { Box } from '../ui/layout.ts';
import type { Plane } from '../sim/plane.ts';
import { type PerspectiveCamera, Plane as Flat, Ray, Raycaster, Vector2, Vector3 } from 'three';
import { clamp, wrap } from '../sim/geom.ts';
import { RUNWAY, type RunwayEnd, direction, lineOf, offLine } from '../sim/network.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode } from '../view.ts';
import { type Block, type Orbit, type Point, between, eyeOf, floorAt, grounded, held, lookOf, slide, standing, turn, zoomAt } from './rig.ts';
import { ATL, MIDDLE, SFO, TOWER } from './site.ts';
import { isSwipe } from './swipe.ts';

const SOUTH = Math.PI / 2;
const GROUND = new Flat(new Vector3(0, 1, 0), 0);
/** Seconds between views: longer for a longer way. */
const moveTime = (metres: number): number => clamp(0.9 + Math.log2(1 + metres / 400) * 0.36, 0.9, 2.6);
/** Starts and stops with no jolt at either end. */
const glideIn = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);

/** San Francisco: looking east over the terminals to the runways' crossing and the bay the arrivals come in over. */
function startSfo(mode: CameraMode, end: RunwayEnd): Orbit {
  const tall = innerWidth < innerHeight;
  switch (mode) {
    case 'field': return tall ? { x: 1560, y: 0, z: 520, far: 2900, yaw: -0.42, tilt: 0.5, fov: 42 } : { x: 1720, y: 0, z: 470, far: 2350, yaw: -0.42, tilt: 0.33, fov: 42 };
    case 't1': return { x: 1500, y: 4, z: 1230, far: tall ? 420 : 330, yaw: 2.5, tilt: 0.3, fov: 42 };
    case 't2': return { x: 1080, y: 4, z: 640, far: tall ? 460 : 380, yaw: 1.25, tilt: 0.3, fov: 42 };
    case 'intl': return { x: 1000, y: 6, z: 1120, far: tall ? 620 : 470, yaw: -0.5, tilt: 0.34, fov: 42 };
    case 'runway': { const l = lineOf(end), d = direction(end), [x, z] = offLine(l, l.thresholds[end]! - d * 40, 6); return { x, y: 2, z, far: 430, yaw: wrap(Math.atan2(l.u[1] * d, l.u[0] * d) - 0.31), tilt: 0.075, fov: 36 }; }
    case 'overhead': return { x: 1750, y: 0, z: 480, far: 3700, yaw: -SOUTH, tilt: 1.1, fov: 40 };
    default: return standing(TOWER, -0.62, tall ? 0.16 : 0.09, 40);
  }
}
/** Atlanta: from over the piers, looking north to the two runways, with the way in beyond them. */
function startAtl(mode: CameraMode, end: RunwayEnd): Orbit {
  const tall = innerWidth < innerHeight;
  switch (mode) {
    case 'field': return tall ? { x: 1000, y: 0, z: 420, far: 2500, yaw: -0.55, tilt: 0.52, fov: 42 } : { x: 1420, y: 0, z: 380, far: 2250, yaw: -0.62, tilt: 0.33, fov: 42 };
    case 't1': return { x: 60, y: 4, z: 760, far: tall ? 520 : 400, yaw: -0.75, tilt: 0.3, fov: 42 };
    case 't2': return { x: 700, y: 4, z: 620, far: tall ? 540 : 430, yaw: -1.15, tilt: 0.28, fov: 42 };
    case 'intl': return { x: 1330, y: 6, z: 820, far: tall ? 560 : 440, yaw: -2.2, tilt: 0.3, fov: 42 };
    // from beside the numbers: planes come in over the chevrons, and those in line for the other runway stand behind
    case 'runway': { const d = direction(end), l = lineOf(end), [x, z] = offLine(l, l.thresholds[end]! - d * 17, tall ? 0 : 60), yaw = tall ? -0.12 : 0.62; return { x, y: 2, z, far: tall ? 300 : 330, yaw: d < 0 ? yaw : wrap(Math.PI - yaw), tilt: 0.16, fov: 42 }; }
    case 'overhead': return { x: 1330, y: 0, z: 480, far: 3300, yaw: -SOUTH, tilt: 1.1, fov: 40 };
    default: return standing(TOWER, tall ? -1.8 : -2.05, tall ? 0.09 : 0.12, 40);
  }
}
function start(mode: CameraMode, end: RunwayEnd): Orbit {
  if (ATL) return startAtl(mode, end); if (SFO) return startSfo(mode, end);
  switch (mode) {
    // the whole job in one picture: both terminals in front, the runway behind them, and the last miles of the way in
    case 'field': { // from beyond the arrival side's far end: both terminals, the whole runway and the planes coming in over it
      const tall = innerWidth < innerHeight, o = tall ? { x: 1000, y: 0, z: 150, far: 2165, yaw: -0.168, tilt: 0.419, fov: 42 } : { x: 1500, y: 0, z: 170, far: 2512, yaw: -0.139, tilt: 0.217, fov: 42 }; return end === '27' ? o : { ...o, x: RUNWAY.length - o.x, yaw: wrap(Math.PI - o.yaw) }; }
    case 't1': if (innerWidth < innerHeight) return { x: 1235, y: 5, z: 272, far: 150, yaw: SOUTH + 0.42, tilt: 0.34, fov: 36 }; return { x: 1235, y: 5, z: 268, far: 168, yaw: SOUTH + 0.42, tilt: 0.17, fov: 45 };
    case 't2': if (innerWidth < innerHeight) return { x: 262, y: 4, z: 330, far: 230, yaw: SOUTH + 0.38, tilt: 0.36, fov: 36 }; return { x: 262, y: 4, z: 318, far: 250, yaw: SOUTH + 0.38, tilt: 0.24, fov: 45 };
    case 'runway': { const d = direction(end), t = RUNWAY.thresholds[end]!; return { x: t - d * 40, y: 2, z: 6, far: 430, yaw: Math.atan2(-130, -d * 400), tilt: 0.075, fov: 36 }; }
    case 'overhead': return { x: 1330, y: 0, z: 70, far: 2480, yaw: -SOUTH, tilt: 1.02, fov: 40 };
    // a little along the field, so that the runway has some depth and the terminal stands beside the list
    default: return standing(TOWER, SOUTH + 0.27, innerWidth < innerHeight ? 0.16 : 0.112, 29);
  }
}
type Held = 'left' | 'right' | 'ahead' | 'back' | 'turnLeft' | 'turnRight' | 'in' | 'out';
const KEYS: Readonly<Record<string, Held>> = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyQ: 'turnLeft', KeyE: 'turnRight', KeyR: 'in', KeyF: 'out' };

/** Close enough that the rest of the way would not move a pixel. */
const there = (a: Orbit, b: Orbit): boolean => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z), Math.abs(a.far - b.far)) < b.far * 1e-6 && Math.max(Math.abs(wrap(a.yaw - b.yaw)), Math.abs(a.tilt - b.tilt), Math.abs(a.fov - b.fov) / 57) < 1e-6;
const inTower = (o: Orbit): boolean => { const e = eyeOf(o); return Math.hypot(e.x - TOWER.x, e.y - TOWER.y, e.z - TOWER.z) < 1; };
/** Tall narrow screens need a wider lens to see the same width of airfield. */
const lensOf = (fov: number): number => (innerWidth < innerHeight ? Math.min(95, fov * 1.5) : fov);

export class Cameras {
  mode: CameraMode = 'tower';
  readonly focus = new Vector3(MIDDLE[0], 0, MIDDLE[1]);
  /** Where the camera is going, and where it is. */
  private goal: Orbit = start('tower', RUNWAY.high); private now: Orbit = this.goal;
  private from: Orbit | null = null; private moved = 1; private fresh = false;
  private time = 0.9; private rise = 0; private swing: number | null = null;
  /** How fast the view was going when it left, so that a moving camera does not stop dead first. */
  private speed = { x: 0, z: 0 }; private drift0 = { x: 0, z: 0 };
  /** The followed plane's heading, a little late: the plane turns first and the camera comes round after it. */
  private trail: number | null = null;
  private plane: string | null = null;
  /** Where the player was before following a plane, to go back to. */
  private back: { mode: CameraMode; goal: Orbit; end: RunwayEnd } | null = null;
  private lift = 0; private blocks: readonly Block[] = [];
  private readonly keys = new Set<Held>(); private quick = false;
  private readonly fingers = new Map<number, [number, number]>();
  private readonly camera: PerspectiveCamera; private readonly dom: HTMLElement;
  private readonly ray = new Raycaster(); private readonly hit = new Vector3();
  private end: RunwayEnd = RUNWAY.high;
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Drifts slowly by itself, behind the title. */
  idle = false; private drift = 0;

  constructor(camera: PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera; this.dom = dom;
    addEventListener('pointermove', (e) => this.pointer(e));
    const drop = (e: PointerEvent) => { this.fingers.delete(e.pointerId); if (!this.fingers.size) dom.style.cursor = ''; };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop); addEventListener('blur', () => { this.fingers.clear(); this.keys.clear(); });
    this.listen(dom);
  }
  /** Drags and the wheel over this element move the view: the picture itself, and the name tags that lie on it. */
  listen(on: HTMLElement): void {
    on.addEventListener('pointerdown', (e) => { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); if (this.fingers.size === 1) { this.first = [e.clientX, e.clientY]; this.dragging = false; } else this.dragging = true; });
    on.addEventListener('contextmenu', (e) => e.preventDefault());
    on.addEventListener('wheel', (e) => {
      e.preventDefault(); if (this.idle) return;
      // a pinch on a trackpad arrives as a wheel with ctrl held, in much smaller steps
      const by = clamp(e.deltaMode ? e.deltaY * 30 : e.deltaY, -160, 160) * (e.ctrlKey ? 0.01 : 0.0016);
      // two fingers sliding on a trackpad turn the view, as they do on a touch screen; a mouse wheel zooms
      if (!e.ctrlKey && isSwipe(e)) { if (this.mode === 'tower') this.look(clamp(-e.deltaX, -90, 90), clamp(-e.deltaY, -90, 90)); else this.turn(clamp(-e.deltaX, -90, 90) * 0.0034, clamp(-e.deltaY, -90, 90) * 0.0028); return; }
      this.zoom(Math.exp(by), e.clientX, e.clientY);
    }, { passive: false });
  }
  setBlocks(blocks: readonly Block[]): void { this.blocks = blocks; }
  get distance(): number { return this.now.far; }
  /** True when standing in the tower's cab, which then hides its own walls and quiets the engines. */
  get inCab(): boolean { const p = this.camera.position; return Math.hypot(p.x - TOWER.x, p.z - TOWER.z) < 13 && p.y > TOWER.y - 13 && p.y < TOWER.y + 13; }

  /** The ground under a point of the screen; far off or in the sky, a point straight ahead instead. */
  private ground(x: number, y: number): Point | null {
    this.ray.setFromCamera(new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    const ray: Ray = this.ray.ray; GROUND.constant = -this.now.y;
    const p = ray.intersectPlane(GROUND, this.hit);
    return p && p.distanceTo(this.camera.position) < this.now.far * 5 + 60 ? { x: p.x, y: 0, z: p.z } : null;
  }
  private pointer(e: PointerEvent): void {
    const was = this.fingers.get(e.pointerId); if (!was || this.idle) return;
    const at: [number, number] = [e.clientX, e.clientY], dx = at[0] - was[0], dy = at[1] - was[1];
    // a click with a shaky hand is not a drag
    if (!this.dragging && Math.hypot(at[0] - this.first[0], at[1] - this.first[1]) < 5) return;
    this.dragging = true;
    if (this.fingers.size === 2) this.pair(e.pointerId, was, at);
    else if (this.mode === 'tower') { this.look(dx, dy); this.dom.style.cursor = 'grabbing'; }
    else if (this.fingers.size === 1) {
      if (e.buttons === 2 || e.shiftKey || e.ctrlKey || e.altKey) { this.turn(dx * 0.0052, dy * 0.0042); this.dom.style.cursor = 'move'; }
      else { this.pan(was, at); this.dom.style.cursor = 'grabbing'; }
    }
    this.fingers.set(e.pointerId, at);
  }
  private first: [number, number] = [0, 0]; private dragging = false;
  /** Two fingers: slide both to turn round and tilt, spread to zoom, twist to turn. */
  private pair(id: number, was: [number, number], at: [number, number]): void {
    const other = [...this.fingers].find(([k]) => k !== id)![1];
    const a = [was[0] - other[0], was[1] - other[1]] as const, b = [at[0] - other[0], at[1] - other[1]] as const;
    const la = Math.hypot(...a), lb = Math.hypot(...b); if (la < 8 || lb < 8) return;
    this.zoom(la / lb, (at[0] + other[0]) / 2, (at[1] + other[1]) / 2);
    if (this.mode === 'tower') { this.look((at[0] - was[0]) / 2, (at[1] - was[1]) / 2); return; }
    // each finger reports by itself, so each is half of the slide
    this.turn(wrap(Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])) + (at[0] - was[0]) * 0.0026, (at[1] - was[1]) * 0.0021);
  }
  /** Radians to a pixel, as seen through the lens. */
  private get fine(): number { return (2 * Math.tan((lensOf(this.goal.fov) * Math.PI) / 360)) / innerHeight; }
  /** From the tower the player only looks about, and the picture stays under the pointer. */
  private look(dx: number, dy: number): void { this.face(this.goal.yaw - (dx * this.fine) / Math.max(0.35, Math.cos(this.goal.tilt)), this.goal.tilt - dy * this.fine); }
  private face(yaw: number, tilt: number, fov = this.goal.fov): void { this.goal = standing(TOWER, yaw, tilt, fov); }
  private free(): void {
    if (this.mode === 'follow') this.goal = this.now = grounded(this.now);
    this.mode = 'free'; this.plane = this.back = null; this.from = null;
  }
  /** Stops following and flies back to the view from before. */
  release(): void {
    if (this.mode !== 'follow') return;
    const b = this.back; if (!b) { this.free(); return; }
    this.leave(); this.keys.clear(); this.mode = b.mode; this.plane = this.back = null;
    // the runway may have been turned round meanwhile
    this.goal = b.end !== this.end && (b.mode === 'runway' || b.mode === 'field') ? start(b.mode, this.end) : b.goal;
  }
  get following(): string | null { return this.mode === 'follow' ? this.plane : null; }
  private pan(was: [number, number], at: [number, number]): void {
    const o = this.goal, a = this.ground(...was), b = this.ground(...at), most = o.far * 0.09 + 3;
    // the ground stays under the pointer; near the horizon that would race, so it is held back
    if (a && b) { const L = Math.hypot(a.x - b.x, a.z - b.z), k = L > most ? most / L : 1; this.free(); this.goal = held({ ...this.goal, x: this.goal.x + (a.x - b.x) * k, z: this.goal.z + (a.z - b.z) * k }); return; }
    const k = (o.far * 0.9) / innerHeight; this.free();
    this.goal = slide(this.goal, -(at[0] - was[0]) * k, clamp((at[1] - was[1]) * k * 2.2, -most, most));
  }
  private turn(yaw: number, tilt: number): void { if (this.mode !== 'follow') this.free(); this.goal = turn(this.goal, yaw, tilt); }
  private zoom(by: number, x: number, y: number): void {
    if (this.mode === 'follow') { this.goal = zoomAt(this.goal, by, null); return; }
    // binoculars: what is under the pointer stays there
    if (this.mode === 'tower') { const a = this.fine; this.face(this.goal.yaw, this.goal.tilt, this.goal.fov * by); const k = a - this.fine; this.look(-(x - innerWidth / 2) * k / this.fine, -(y - innerHeight / 2) * k / this.fine); return; }
    const at = this.ground(x, y); this.free(); this.goal = zoomAt(this.goal, by, at);
  }
  /** Flies to the ground under a point of the screen. */
  goTo(x: number, y: number): void {
    if (this.mode === 'tower') { this.leave(); this.look(innerWidth / 2 - x, innerHeight / 2 - y); this.face(this.goal.yaw, this.goal.tilt, Math.min(this.goal.fov, Math.max(12, this.goal.fov * 0.5))); return; }
    const at = this.ground(x, y); if (!at) return;
    this.free(); this.leave(); this.goal = held({ ...this.goal, x: at.x, y: 2, z: at.z, far: Math.min(this.goal.far * 0.45, 190), tilt: clamp(this.goal.tilt, 0.14, 0.42) });
  }
  /** Goes to a place on the ground without leaving the height the player chose. */
  show(p: { x: number; z: number }): void {
    if (this.mode === 'tower') { const dx = p.x - TOWER.x, dz = p.z - TOWER.z; this.leave(); this.face(Math.atan2(dz, dx), Math.atan2(TOWER.y, Math.hypot(dx, dz))); return; } // from the tower, heads turn
    this.free(); this.leave(); this.goal = held({ ...this.goal, x: p.x, z: p.z, y: 2, far: clamp(this.goal.far, 120, 700) });
  }
  /** Backs away until all of these ground points are in sight, inside the part of the screen no panel covers. */
  frame(points: readonly (readonly [number, number])[], free: Box): void {
    if (!points.length) return; const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), a = this.goal;
    const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, c = Math.cos(a.yaw), n = Math.sin(a.yaw);
    const wide = Math.max(...points.map(([px, pz]) => Math.abs(-n * (px - x) + c * (pz - z)))), deep = Math.max(...points.map(([px, pz]) => Math.abs(c * (px - x) + n * (pz - z))));
    this.free(); this.leave(); const tilt = clamp(a.tilt, 0.6, 1.1), half = Math.tan((lensOf(a.fov) * Math.PI) / 360), part = Math.max(0.3, free.w / innerWidth), tall = Math.max(0.3, free.h / innerHeight);
    const far = Math.max(160, (wide / (half * (innerWidth / innerHeight) * part)) * 1.2 + deep * 0.6, ((deep * Math.sin(tilt)) / (half * tall)) * 1.5), metres = (2 * half * far) / innerHeight;
    // the middle of the free space is not the middle of the screen
    const right = free.x + free.w / 2 - innerWidth / 2, down = free.y + free.h / 2 - innerHeight * (innerWidth <= 560 ? 0.35 : 0.5);
    this.goal = slide(held({ ...a, x, z, y: 2, tilt, far }), -right * metres, (down * metres) / Math.sin(tilt));
  }
  /** Moves while a key is down. True if the key was one of ours. */
  key(code: string, down: boolean, fast: boolean): boolean {
    const k = KEYS[code]; if (!k) return false;
    this.quick = fast; if (down) this.keys.add(k); else this.keys.delete(k);
    return true;
  }
  private steer(dt: number): void {
    if (!this.keys.size) return;
    const on = (k: Held) => (this.keys.has(k) ? 1 : 0), rate = dt * (this.quick ? 2.2 : 1);
    const right = on('right') - on('left'), ahead = on('ahead') - on('back'), spin = on('turnRight') - on('turnLeft'), near = on('out') - on('in');
    if (this.mode === 'tower') { const k = this.fine * innerHeight * 0.9 * rate; if (right || ahead || spin) this.face(this.goal.yaw + (right + spin) * k, this.goal.tilt - ahead * k * 0.6); if (near) this.zoom(Math.exp(near * 1.3 * rate), innerWidth / 2, innerHeight / 2); return; }
    if (right || ahead) { this.free(); this.goal = slide(this.goal, right * (this.goal.far * 0.7 + 14) * rate, ahead * (this.goal.far * 0.7 + 14) * rate); }
    if (spin) this.turn(spin * 1.3 * rate, 0);
    if (near) { const by = Math.exp(near * 1.3 * rate); if (this.mode !== 'follow') this.free(); this.goal = zoomAt(this.goal, by, null); }
  }
  private leave(): void {
    this.from = this.now; this.moved = this.calm ? 1 : 0; this.time = 0; this.swing = null;
    const s = Math.hypot(this.speed.x, this.speed.z), k = s > 120 ? 120 / s : 1; this.drift0 = { x: this.speed.x * k, z: this.speed.z * k };
  }
  /** How far from its plane the camera ends up, and through which lens. */
  get destination(): number { return this.goal.far; }
  get destinationLens(): number { return lensOf(this.goal.fov); }
  /** The id of the plane the camera is still on its way to. */
  get bound(): string | null { return this.mode === 'follow' && this.from && this.moved < 1 ? this.plane : null; }

  /** The view it is on its way to, beside the plane it will follow, put on another camera. */
  ahead(p: Plane, on: PerspectiveCamera): void {
    const back = p.type.length * 0.4, o = { ...this.goal, x: p.x - Math.cos(p.h) * back, y: p.alt + 4, z: p.z - Math.sin(p.h) * back, yaw: this.goal.yaw + (this.trail ?? p.h) }, eye = eyeOf(o), look = lookOf(o);
    on.position.set(eye.x, Math.max(eye.y, 1.7), eye.z); on.lookAt(look.x, look.y, look.z); on.aspect = this.camera.aspect; on.fov = lensOf(o.fov); on.updateProjectionMatrix(); on.updateMatrixWorld();
  }
  set(mode: CameraMode, plane: string | null): void {
    if (mode === 'free' || (mode === 'follow' && !plane)) return;
    if (mode === 'follow' && this.mode === 'follow' && plane === this.plane) return;
    this.leave(); this.keys.clear();
    if (mode !== 'follow') this.back = null; else if (this.mode !== 'follow') this.back = { mode: this.mode, goal: this.goal, end: this.end };
    if (mode === 'follow') { if (this.mode !== 'follow') this.goal = { x: 0, y: 0, z: 0, far: 95, yaw: 2.5, tilt: 0.2, fov: 45 }; this.fresh = true; } else this.goal = start(mode, this.end);
    this.mode = mode; this.plane = mode === 'follow' ? plane : null; this.trail = null;
  }
  /** The view as it stands, to keep; and back to one that was kept. */
  get kept(): Orbit { return this.now; }
  recall(o: Orbit): void { this.free(); this.leave(); this.goal = held(o); }

  /** The goal in the world: beside a followed plane, or where it is. */
  private aim(world: World, dt: number): Orbit {
    if (this.mode !== 'follow') return this.goal;
    const p = this.plane && world.plane(this.plane);
    if (!p) { this.release(); return this.goal; } // it has flown away
    // at a gate the terminal is in front of the plane: look from the ramp, behind it
    if (this.fresh) { this.fresh = false; if (['gate', 'parked', 'push'].includes(p.phase) && Math.abs(wrap(this.goal.yaw)) > Math.PI / 2) this.goal = { ...this.goal, yaw: 0.62, tilt: 0.26 }; }
    const back = p.type.length * 0.4;
    this.trail = this.trail === null ? p.h : wrap(this.trail + wrap(p.h - this.trail) * (1 - Math.exp(-dt * 1.6)));
    return { ...this.goal, x: p.x - Math.cos(p.h) * back, y: p.alt + 4, z: p.z - Math.sin(p.h) * back, yaw: this.goal.yaw + this.trail };
  }
  update(world: World, dt: number, height: (x: number, z: number) => number): void {
    if (world.end !== this.end) { this.end = world.end; if (this.mode === 'runway' || this.mode === 'field') { this.leave(); this.goal = start(this.mode, this.end); } }
    this.steer(Math.min(dt, 0.1));
    let aim = this.aim(world, dt); const was = this.now;
    if (this.mode === 'free') { const up = Math.max(0, height(aim.x, aim.z)) + 2 - aim.y; this.goal = aim = { ...aim, y: aim.y + up * (Math.abs(up) < 1e-3 ? 1 : Math.min(1, dt * 3)) }; }
    if (this.idle) { this.drift += dt; aim = { ...aim, yaw: aim.yaw + (this.mode === 'follow' ? this.drift * 0.03 : Math.sin(this.drift / 20) * 0.1) }; }
    if (this.from && this.moved < 1) {
      const from = this.from;
      if (!this.time) { // the first frame: how far it is, and so how long to take and how high to go on the way
        const way = Math.hypot(aim.x - from.x, aim.z - from.z), far = Math.max(from.far, aim.far);
        this.time = moveTime(way); this.rise = clamp(Math.log(1 + way / (far * 3)), 0, 1.7);
      }
      this.moved = Math.min(1, this.moved + dt / this.time);
      const t = glideIn(this.moved), gone = this.moved * this.time, slip = 0.3 * (1 - Math.exp(-gone / 0.3));
      const at = between({ ...from, x: from.x + this.drift0.x * slip, z: from.z + this.drift0.z * slip }, aim, t);
      // round the same side all the way, even if the plane turns meanwhile
      const turn = wrap(aim.yaw - from.yaw); this.swing = this.swing === null ? turn : this.swing + wrap(turn - this.swing);
      this.now = { ...at, yaw: from.yaw + this.swing * t, far: at.far * Math.exp(this.rise * Math.sin(Math.PI * t) ** 2) };
      if (this.mode === 'tower' && inTower(from)) this.now = standing(TOWER, this.now.yaw, at.tilt, at.fov); // only the head turns
      if (this.moved >= 1) this.from = null;
    } else {
      const glide = this.calm ? 1 : 1 - Math.exp(-dt * 16), n = there(this.now, aim) ? aim : between(this.now, aim, glide);
      this.now = this.mode === 'follow' ? { ...n, x: aim.x, y: aim.y, z: aim.z } : this.mode === 'tower' ? standing(TOWER, n.yaw, n.tilt, n.fov) : n;
    }
    if (dt > 0.001) this.speed = { x: (this.now.x - was.x) / dt, z: (this.now.z - was.z) / dt };
    this.place(dt, height);
    this.lens();
    this.focus.set(this.now.x, 0, this.now.z);
  }
  private place(dt: number, height: (x: number, z: number) => number): void {
    const eye = eyeOf(this.now), look = lookOf(this.now), c = this.camera;
    const ground = Math.max(0, height(eye.x, eye.z)), need = Math.max(0, floorAt(this.blocks, eye.x, eye.z, ground, 4) - eye.y);
    this.lift += (need - this.lift) * (this.calm || Math.abs(need - this.lift) < 1e-4 || need > this.lift + 60 ? 1 : 1 - Math.exp(-dt * (need > this.lift ? 22 : 5)));
    this.lift = Math.max(this.lift, floorAt(this.blocks, eye.x, eye.z, ground, 0.6) - 1.2 - eye.y); // it climbs smoothly beside a wall, but never through one
    c.position.set(eye.x, Math.max(eye.y + this.lift, ground + 1.7), eye.z);
    c.lookAt(look.x, look.y + this.lift * 0.35, look.z);
  }
  private lens(): void {
    const c = this.camera; c.fov = lensOf(this.now.fov);
    c.near = clamp(this.now.far * 0.02, 0.5, 6); c.updateProjectionMatrix();
  }
  /** Half the width of ground the shadow map covers. */
  get reach(): number { return clamp(this.now.far * 1.25 + this.camera.position.y * 8, 110, 1900); }
}
