// Where the player looks from. The tower is the real one's place: north of the runway, 40 m up.
import { type PerspectiveCamera, Vector3 } from 'three';
import { clamp } from '../sim/geom.ts';
import { RUNWAY, direction } from '../sim/network.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode } from '../view.ts';

const TOWER = new Vector3(1497, 47, -358);
interface Orbit { x: number; y: number; z: number; far: number; yaw: number; tilt: number }

export class Cameras {
  mode: CameraMode = 'tower';
  readonly focus = new Vector3(1400, 0, 0);
  private yaw = Math.PI / 2; private tilt = -0.145; private fov = 38;
  private over: Orbit = { x: 1430, y: 0, z: 60, far: 2300, yaw: -Math.PI / 2, tilt: 1.02 };
  private chase: Orbit = { x: 0, y: 0, z: 0, far: 95, yaw: 2.5, tilt: 0.2 };
  private plane: string | null = null;
  private readonly from = new Vector3(); private readonly fromLook = new Vector3(); private moving = 1;
  private readonly eye = new Vector3(); private readonly look = new Vector3();
  private readonly camera: PerspectiveCamera;
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Drifts slowly by itself, behind the title. */
  idle = false;

  constructor(camera: PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera;
    const held = new Map<number, [number, number]>();
    dom.addEventListener('pointerdown', (e) => { held.set(e.pointerId, [e.clientX, e.clientY]); });
    addEventListener('pointermove', (e) => {
      const was = held.get(e.pointerId); if (!was) return;
      const dx = e.clientX - was[0], dy = e.clientY - was[1];
      if (held.size === 2) { const o = [...held].find(([id]) => id !== e.pointerId)![1]; const a = Math.hypot(was[0] - o[0], was[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); this.zoom((a - b) * 4); }
      else this.drag(dx, dy, e.buttons === 2 || e.shiftKey);
      held.set(e.pointerId, [e.clientX, e.clientY]);
    });
    const drop = (e: PointerEvent) => held.delete(e.pointerId);
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaMode ? e.deltaY * 30 : e.deltaY); }, { passive: false });
  }
  private drag(dx: number, dy: number, alt: boolean): void {
    if (this.mode === 'tower') { const k = (this.fov / 52) * 0.0024; this.yaw -= dx * k; this.tilt = clamp(this.tilt + dy * k, -0.75, 0.35); return; }
    const o = this.mode === 'follow' ? this.chase : this.over;
    if (this.mode === 'follow' || alt) { o.yaw += dx * 0.005; o.tilt = clamp(o.tilt + dy * 0.004, 0.03, 1.5); return; }
    if (this.mode === 'approach') return;
    // the ground moves with the pointer: right and forward as seen on screen
    const k = (o.far * 0.75) / innerHeight, c = Math.cos(o.yaw), n = Math.sin(o.yaw), forward = dy / Math.max(0.35, Math.sin(o.tilt));
    o.x = clamp(o.x + (n * dx + c * forward) * k, -7000, 10000);
    o.z = clamp(o.z + (-c * dx + n * forward) * k, -5000, 5000);
  }
  private zoom(by: number): void {
    const f = Math.exp(by * 0.0012);
    if (this.mode === 'tower') this.fov = clamp(this.fov * f, 7, 68);
    else if (this.mode === 'follow') this.chase.far = clamp(this.chase.far * f, 32, 900);
    else if (this.mode === 'overhead') this.over.far = clamp(this.over.far * f, 150, 14000);
  }
  set(mode: CameraMode, plane: string | null): void {
    if (mode === this.mode && plane === this.plane) return;
    if (mode === 'follow' && !plane) return;
    this.from.copy(this.eye); this.fromLook.copy(this.look); this.moving = this.calm ? 1 : 0;
    if (mode === 'tower' && this.mode === 'tower') { this.yaw = Math.PI / 2; this.tilt = -0.145; this.fov = 38; }
    this.mode = mode; this.plane = plane;
  }
  follow(id: string | null): void { if (this.mode === 'follow' && id && id !== this.plane) this.set('follow', id); }

  private place(o: Orbit): void {
    const c = Math.cos(o.tilt);
    this.look.set(o.x, o.y, o.z);
    this.eye.set(o.x - Math.cos(o.yaw) * c * o.far, o.y + Math.sin(o.tilt) * o.far, o.z - Math.sin(o.yaw) * c * o.far);
  }
  update(world: World, dt: number, height: (x: number, z: number) => number): void {
    let fov = 45;
    if (this.mode === 'follow') {
      const p = this.plane && world.plane(this.plane);
      if (!p) { this.set('tower', null); }
      else {
        if (this.idle) this.chase.yaw += dt * 0.03;
        const back = p.type.length * 0.4, o = this.chase;
        o.x = p.x - Math.cos(p.h) * back; o.y = p.alt + 4; o.z = p.z - Math.sin(p.h) * back;
        this.place({ ...o, yaw: p.h + o.yaw });
      }
    }
    if (this.mode === 'overhead') { this.place(this.over); fov = 40; }
    if (this.mode === 'approach') {
      const d = direction(world.end), t = RUNWAY.thresholds[world.end];
      this.eye.set(t + d * 420, 34, 150); this.look.set(t - d * 1800, 90, -40); fov = 30;
    }
    if (this.mode === 'tower') {
      if (this.idle) this.yaw = Math.PI / 2 + Math.sin(performance.now() / 26000) * 0.5;
      this.eye.copy(TOWER); fov = this.fov;
      this.look.set(TOWER.x + Math.cos(this.yaw) * Math.cos(this.tilt) * 600, TOWER.y + Math.sin(this.tilt) * 600, TOWER.z + Math.sin(this.yaw) * Math.cos(this.tilt) * 600);
    }
    const c = this.camera;
    if (this.moving < 1) {
      this.moving = Math.min(1, this.moving + dt / 0.9);
      const t = this.moving * this.moving * (3 - 2 * this.moving);
      c.position.lerpVectors(this.from, this.eye, t); this.fromLook.lerp(this.look, Math.min(1, t * 0.35 + 0.02)); c.lookAt(this.moving < 1 ? this.fromLook : this.look);
    } else { c.position.copy(this.eye); c.lookAt(this.look); this.fromLook.copy(this.look); }
    c.position.y = Math.max(c.position.y, Math.max(0, height(c.position.x, c.position.z)) + 1.8);
    // tall narrow screens need a wider lens to see the same width of airfield
    const want = innerWidth < innerHeight ? Math.min(95, fov * 1.5) : fov;
    if (Math.abs(c.fov - want) > 0.01) { c.fov = want; }
    c.near = this.mode === 'follow' ? 2 : 6; c.updateProjectionMatrix();
    // what the shadows should cover
    if (this.mode === 'follow') this.focus.set(this.chase.x, 0, this.chase.z);
    else if (this.mode === 'overhead') this.focus.set(this.over.x, 0, this.over.z);
    else if (this.mode === 'approach') this.focus.set(RUNWAY.thresholds[world.end], 0, 0);
    else { const reach = Math.min(1100, 47 / Math.max(0.04, -Math.tan(this.tilt))); this.focus.set(TOWER.x + Math.cos(this.yaw) * reach, 0, TOWER.z + Math.sin(this.yaw) * reach); }
  }
  /** Half the width of ground the shadow map covers. */
  get reach(): number { return this.mode === 'follow' ? Math.min(700, this.chase.far * 1.6 + 60) : this.mode === 'overhead' ? clamp(this.over.far * 0.8, 200, 1900) : this.mode === 'tower' ? 1100 * clamp(this.fov / 45, 0.35, 1) : 900; }
}
