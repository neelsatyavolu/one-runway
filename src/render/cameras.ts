// Where the player looks from. Every view is the same camera standing somewhere else, so the same
// drag, turn and zoom work in all of them. The arithmetic is in rig.ts.
import type { Box } from '../ui/layout.ts';
import { type PerspectiveCamera, Plane as Flat, Ray, Raycaster, Vector2, Vector3 } from 'three';
import { clamp, wrap } from '../sim/geom.ts';
import { RUNWAY, direction } from '../sim/network.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode } from '../view.ts';
import { type Block, type Orbit, type Point, between, eyeOf, floorAt, held, lookOf, slide, turn, zoomAt } from './rig.ts';

/** The cab of the real tower: north of the runway, 40 m up. */
const TOWER = { x: 1497, y: 47, z: -358 };
const SOUTH = Math.PI / 2;
const GROUND = new Flat(new Vector3(0, 1, 0), 0);
const MOVE = 0.9; // seconds between views

function start(mode: CameraMode, end: '27' | '09'): Orbit {
  switch (mode) {
    case 't1': if (innerWidth < innerHeight) return { x: 1235, y: 5, z: 272, far: 150, yaw: SOUTH + 0.42, tilt: 0.34, fov: 36 }; return { x: 1235, y: 5, z: 268, far: 168, yaw: SOUTH + 0.42, tilt: 0.17, fov: 45 };
    case 't2': if (innerWidth < innerHeight) return { x: 262, y: 4, z: 330, far: 230, yaw: SOUTH + 0.38, tilt: 0.36, fov: 36 }; return { x: 262, y: 4, z: 318, far: 250, yaw: SOUTH + 0.38, tilt: 0.24, fov: 45 };
    case 'runway': { const d = direction(end), t = RUNWAY.thresholds[end]; return { x: t - d * 40, y: 2, z: 6, far: 430, yaw: Math.atan2(-130, -d * 400), tilt: 0.075, fov: 36 }; }
    case 'overhead': return { x: 1330, y: 0, z: 70, far: 2480, yaw: -SOUTH, tilt: 1.02, fov: 40 };
    // a tall screen looks down from higher up: from the cab, half of it would be the dirt below
    default: if (innerWidth < innerHeight) return { x: 1420, y: 0, z: 178, far: 520, yaw: SOUTH, tilt: 0.36, fov: 36 }; else { // from the cab, a little along the field, so that the runway has some depth and the terminal stands beside the list
      const tilt = 0.112, far = TOWER.y / Math.sin(tilt), yaw = SOUTH + 0.27, flat = Math.cos(tilt) * far; return { x: TOWER.x + Math.cos(yaw) * flat, y: 0, z: TOWER.z + Math.sin(yaw) * flat, far, yaw, tilt, fov: 29 }; }
  }
}
type Held = 'left' | 'right' | 'ahead' | 'back' | 'turnLeft' | 'turnRight' | 'in' | 'out';
const KEYS: Readonly<Record<string, Held>> = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyQ: 'turnLeft', KeyE: 'turnRight', KeyR: 'in', KeyF: 'out' };

/** Tall narrow screens need a wider lens to see the same width of airfield. */
const lensOf = (fov: number): number => (innerWidth < innerHeight ? Math.min(95, fov * 1.5) : fov);

export class Cameras {
  mode: CameraMode = 'tower';
  readonly focus = new Vector3(1400, 0, 0);
  /** Where the camera is going, and where it is. */
  private goal: Orbit = start('tower', '27'); private now: Orbit = this.goal;
  private from: Orbit | null = null; private moved = 1; private fresh = false;
  private plane: string | null = null;
  private lift = 0; private blocks: readonly Block[] = [];
  private readonly keys = new Set<Held>(); private quick = false;
  private readonly fingers = new Map<number, [number, number]>();
  private readonly camera: PerspectiveCamera; private readonly dom: HTMLElement;
  private readonly ray = new Raycaster(); private readonly hit = new Vector3();
  private end: '27' | '09' = '27';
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
    on.addEventListener('pointerdown', (e) => { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); });
    on.addEventListener('contextmenu', (e) => e.preventDefault());
    on.addEventListener('wheel', (e) => {
      e.preventDefault(); if (this.idle) return;
      // a pinch on a trackpad arrives as a wheel with ctrl held, in much smaller steps
      const by = clamp(e.deltaMode ? e.deltaY * 30 : e.deltaY, -160, 160) * (e.ctrlKey ? 0.01 : 0.0016);
      this.zoom(Math.exp(by), e.clientX, e.clientY);
    }, { passive: false });
  }
  setBlocks(blocks: readonly Block[]): void { this.blocks = blocks; }
  get distance(): number { return this.now.far; }
  /** True when standing in the tower's cab, which then hides its own walls and quiets the engines. */
  get inCab(): boolean { const p = this.camera.position; return Math.hypot(p.x - TOWER.x, p.z - TOWER.z) < 13 && p.y > 34 && p.y < 60; }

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
    if (this.fingers.size === 2) this.pair(e.pointerId, was, at);
    else if (this.fingers.size === 1) {
      if (e.buttons === 2 || e.shiftKey || this.mode === 'follow') { this.turn(dx * 0.0052, dy * 0.0042); this.dom.style.cursor = 'move'; }
      else { this.pan(was, at); this.dom.style.cursor = 'grabbing'; }
    }
    this.fingers.set(e.pointerId, at);
  }
  /** Two fingers: spread to zoom, twist to turn, slide both up or down to tilt. */
  private pair(id: number, was: [number, number], at: [number, number]): void {
    const other = [...this.fingers].find(([k]) => k !== id)![1];
    const a = [was[0] - other[0], was[1] - other[1]] as const, b = [at[0] - other[0], at[1] - other[1]] as const;
    const la = Math.hypot(...a), lb = Math.hypot(...b); if (la < 8 || lb < 8) return;
    this.zoom(la / lb, (at[0] + other[0]) / 2, (at[1] + other[1]) / 2);
    this.turn(Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]), (at[1] - was[1]) * 0.0016);
  }
  private free(): void {
    if (this.mode === 'follow') { this.goal = this.now; }
    this.mode = 'free'; this.plane = null; this.from = null;
  }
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
    const at = this.ground(x, y); this.free(); this.goal = zoomAt(this.goal, by, at);
  }
  /** Flies to the ground under a point of the screen. */
  goTo(x: number, y: number): void {
    const at = this.ground(x, y); if (!at) return;
    this.free(); this.leave(); this.goal = held({ ...this.goal, x: at.x, y: 2, z: at.z, far: Math.min(this.goal.far * 0.45, 190), tilt: clamp(this.goal.tilt, 0.14, 0.42) });
  }
  /** Goes to a plane: over the ground without leaving the height the player chose, or alongside one that flies. */
  show(p: { id: string; x: number; z: number; alt: number }): void {
    if (p.alt > 20) { this.set('follow', p.id); return; }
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
    if (right || ahead) { this.free(); this.goal = slide(this.goal, right * (this.goal.far * 0.7 + 14) * rate, ahead * (this.goal.far * 0.7 + 14) * rate); }
    if (spin) this.turn(spin * 1.3 * rate, 0);
    if (near) { const by = Math.exp(near * 1.3 * rate); if (this.mode !== 'follow') this.free(); this.goal = zoomAt(this.goal, by, null); }
  }
  private leave(): void { this.from = this.now; this.moved = this.calm ? 1 : 0; }

  set(mode: CameraMode, plane: string | null): void {
    if (mode === 'free' || (mode === 'follow' && !plane)) return;
    if (mode === 'follow' && this.mode === 'follow' && plane === this.plane) return;
    this.leave(); this.keys.clear();
    if (mode === 'follow') { if (this.mode !== 'follow') this.goal = { x: 0, y: 0, z: 0, far: 95, yaw: 2.5, tilt: 0.2, fov: 45 }; this.fresh = true; } else this.goal = start(mode, this.end);
    this.mode = mode; this.plane = mode === 'follow' ? plane : null;
  }
  follow(id: string | null): void { if (this.mode === 'follow' && id && id !== this.plane) this.set('follow', id); }
  /** The view as it stands, to keep; and back to one that was kept. */
  get kept(): Orbit { return this.now; }
  recall(o: Orbit): void { this.free(); this.leave(); this.goal = held(o); }

  /** The goal in the world: beside a followed plane, or where it is. */
  private aim(world: World): Orbit {
    if (this.mode !== 'follow') return this.goal;
    const p = this.plane && world.plane(this.plane);
    if (!p) { this.goal = this.now; this.mode = 'free'; this.plane = null; return this.goal; }
    // at a gate the terminal is in front of the plane: look from the ramp, behind it
    if (this.fresh) { this.fresh = false; if (['gate', 'parked', 'push'].includes(p.phase) && Math.abs(wrap(this.goal.yaw)) > Math.PI / 2) this.goal = { ...this.goal, yaw: 0.62, tilt: 0.26 }; }
    const back = p.type.length * 0.4;
    return { ...this.goal, x: p.x - Math.cos(p.h) * back, y: p.alt + 4, z: p.z - Math.sin(p.h) * back, yaw: this.goal.yaw + p.h };
  }
  update(world: World, dt: number, height: (x: number, z: number) => number): void {
    if (world.end !== this.end) { this.end = world.end; if (this.mode === 'runway') { this.leave(); this.goal = start('runway', this.end); } }
    this.steer(Math.min(dt, 0.1));
    let aim = this.aim(world);
    if (this.mode === 'free') this.goal = aim = { ...aim, y: aim.y + (Math.max(0, height(aim.x, aim.z)) + 2 - aim.y) * Math.min(1, dt * 3) };
    if (this.idle) { this.drift += dt; aim = { ...aim, yaw: aim.yaw + (this.mode === 'follow' ? this.drift * 0.03 : Math.sin(this.drift / 20) * 0.1) }; }
    if (this.from && this.moved < 1) {
      this.moved = Math.min(1, this.moved + dt / MOVE);
      const t = this.moved * this.moved * (3 - 2 * this.moved);
      this.now = between(this.from, aim, t); if (this.moved >= 1) this.from = null;
    } else {
      const glide = this.calm ? 1 : 1 - Math.exp(-dt * 16), n = between(this.now, aim, glide);
      this.now = this.mode === 'follow' ? { ...n, x: aim.x, y: aim.y, z: aim.z } : n;
    }
    this.place(dt, height);
    this.lens();
    this.focus.set(this.now.x, 0, this.now.z);
  }
  private place(dt: number, height: (x: number, z: number) => number): void {
    const eye = eyeOf(this.now), look = lookOf(this.now), c = this.camera;
    const ground = Math.max(0, height(eye.x, eye.z)), need = Math.max(0, floorAt(this.blocks, eye.x, eye.z, ground, 4) - eye.y);
    this.lift += (need - this.lift) * (this.calm || need > this.lift + 60 ? 1 : 1 - Math.exp(-dt * (need > this.lift ? 22 : 5)));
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
