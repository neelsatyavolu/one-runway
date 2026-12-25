// Draws the planes: model, livery, wheels, lights, and where each one stands on screen.
import { whole } from '../patient.ts';
import { BufferGeometry, Color, CylinderGeometry, Group, Mesh, NoColorSpace, type Scene, SRGBColorSpace, type Texture, Vector3, DataTexture } from 'three';
import type { Plane } from '../sim/plane.ts';
import { Reversers, metal, vanes } from './reversers.ts';
import { type Cast, swept } from './scatter.ts';
import { STORED } from './stored.ts';
import type { World } from '../sim/world.ts';
import { type SkinPlace, loadModel } from './modelFile.ts';
import { Surfaces, measure, paint as flaps, wanted } from './wings.ts';
import type { Pourer } from './pour.ts';
import { type PlaneMaterial, planeMaterial } from './planeMaterial.ts';

export type V3 = [number, number, number];
export interface LampPlaces { navL: V3; navR: V3; tail: V3; beacon: V3[]; landing: V3[]; taxi: V3[]; engines: V3[] }
interface Livery { registration?: unknown; freighter?: SkinPlace }
interface Model { low: Map<string, BufferGeometry>; high: Map<string, BufferGeometry> | null; asked: boolean }
/** A plane's group, whose places are worked out only while it moves. */
class Standing extends Group {
  /** Frames since it last moved. */
  still = 0; private readonly was = [0, 0, 0, 0, 0, 0];
  moved(busy: boolean): void { const { x, y, z } = this.position, r = this.rotation, w = this.was; if (busy || x !== w[0] || y !== w[1] || z !== w[2] || r.x !== w[3] || r.y !== w[4] || r.z !== w[5]) { w[0] = x; w[1] = y; w[2] = z; w[3] = r.x; w[4] = r.y; w[5] = r.z; this.still = 0; } else this.still++; }
  override updateMatrixWorld(force?: boolean): void { if (this.still < 3 || force) super.updateMatrixWorld(force); }
}
export interface Craft { group: Standing; mesh: Mesh; paint: PlaneMaterial; type: string; airline: string; level: string; places: LampPlaces | undefined; engines: boolean; seen: number; detail: boolean; /** Made when first seen at work: most planes stand at a gate, or are too far off. */ surfaces?: Surfaces | null; reversers?: Reversers }

const white = new DataTexture(new Uint8Array([225, 228, 230, 255]), 1, 1); white.colorSpace = SRGBColorSpace; white.needsUpdate = true;
/** Full-size liveries kept at once, and on a small computer. */
const KEPT = 12, FEW = 4;
const DETAILED = new Set(['b737', 'b738', 'b38m', 'b739', 'b39m', 'e75l']);

export class Fleet {
  readonly crafts = new Map<string, Craft>();
  private readonly models = new Map<string, Promise<Model>>();
  private readonly ready = new Map<string, Model>();
  private readonly liveries = new Map<string, Texture>();
  private readonly asked = new Set<string>();
  private readonly details = new Map<string, { normal: Texture; orm: Texture }>();
  private index: Record<string, Record<string, Livery>> = {};
  private lights: Record<string, LampPlaces> = {};
  private readonly scene: Scene; private readonly anisotropy: number;
  private readonly base = import.meta.env.BASE_URL;

  private readonly pour: Pourer; private readonly fine: boolean;
  /** When each full-size livery was last on screen. Each takes 22 MB, so only so many are kept. */
  private readonly used = new Map<string, number>(); private now = 0;
  constructor(scene: Scene, anisotropy: number, pour: Pourer, fine: boolean) { this.scene = scene; this.anisotropy = anisotropy; this.pour = pour; this.fine = fine; }
  private settle(): void {
    this.pour.step();
    if (this.used.size <= (this.fine ? KEPT : FEW)) return;
    const [key, at] = [...this.used].reduce((a, b) => (b[1] < a[1] ? b : a)); if (this.now - at < 600) return;
    this.liveries.get(key)?.dispose(); this.liveries.delete(key); this.used.delete(key); this.asked.delete(key);
  }

  async load(types: readonly string[], progress: (done: number) => void): Promise<void> {
    const json = async <T>(u: string) => (await whole(this.base + u)).json() as Promise<T>;
    [this.index, this.lights] = await Promise.all([json<typeof this.index>('liveries/index.json'), json<typeof this.lights>('models/lights.json')]);
    let n = 0;
    await Promise.all(types.map(async (t) => { await this.model(t); progress(++n / types.length); }));
  }
  private model(type: string): Promise<Model> {
    let m = this.models.get(type);
    if (!m) {
      m = loadModel(`${this.base}models/${type}.flam`).then((low) => { const made: Model = { low, high: null, asked: false }; this.ready.set(type, made); return made; });
      this.models.set(type, m);
    }
    return m;
  }
  /** The livery at this size, or the best one loaded so far. */
  private livery(type: string, airline: string, large: boolean): Texture {
    const key = `${type}/${airline}`, big = this.liveries.get(key), small = this.liveries.get(`${key}.small`);
    const want = large ? key : `${key}.small`;
    if (!(large ? big : small) && !this.asked.has(want)) {
      this.asked.add(want);
      void this.pour.load(`${this.base}liveries/${want}.webp`, SRGBColorSpace, this.anisotropy).then((t) => { this.liveries.set(want, t); if (large) this.used.set(want, this.now); }, (e: unknown) => console.warn('livery', want, e));
    }
    if (big && (large || !small)) this.used.set(key, this.now); // on screen, if only standing in for the small one
    return (large ? big ?? small : small ?? big) ?? white;
  }
  private detail(type: string): { normal: Texture; orm: Texture } | undefined {
    if (!this.fine || !DETAILED.has(type)) return undefined;
    const d = this.details.get(type);
    if (d || this.asked.has(`d:${type}`)) return d;
    this.asked.add(`d:${type}`);
    void Promise.all(['normal', 'orm'].map((k) => this.pour.load(`${this.base}models/detail/${type}.${k}.webp`, NoColorSpace, this.anisotropy))).then(([normal, orm]) => this.details.set(type, { normal: normal!, orm: orm! }), () => {});
    return undefined;
  }

  private make(p: Plane, m: Model): Craft {
    const g = m.low.get('mid') ?? [...m.low.values()][0]!;
    const paint = planeMaterial({ livery: this.livery(p.type.id, p.airline, false), skin: this.skin(p, g), freighter: !!this.index[p.type.id]?.[p.airline]?.freighter });
    const mesh = new Mesh(g, paint.material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.rotation.y = -Math.PI / 2; mesh.userData.plane = p.id;
    const group = new Standing(); group.rotation.order = 'YZX'; group.add(mesh); this.scene.add(group);
    return { group, mesh, paint, type: p.type.id, airline: p.airline, level: '', places: this.lights[p.type.id], engines: false, seen: 0, detail: false };
  }
  private skin(p: Plane, g: BufferGeometry): SkinPlace | null { return this.index[p.type.id]?.[p.airline]?.freighter ?? (g.userData.skin as SkinPlace | null); }

  /** Stands in one plane of each finish, and a scrap of each moving part, so that their shaders are ready before the first one is seen; call the answer to take them away. */
  warm(scene: Scene): () => void {
    const g = this.ready.values().next().value?.low.values().next().value; if (!g) return () => {};
    const made = [undefined, { normal: white, orm: white }].map((detail) => { const m = new Mesh(g, planeMaterial({ livery: white, skin: null, freighter: false, ...(detail ? { detail } : {}) }).material); m.receiveShadow = true; scene.add(m); return m; });
    const scrap = new CylinderGeometry(1, 1, 1, 6, 1, true); for (const of of [flaps, vanes, metal]) { const m = new Mesh(scrap, of); m.castShadow = m.receiveShadow = true; scene.add(m); made.push(m); }
    return () => { for (const m of made) scene.remove(m); scrap.dispose(); }; // the materials stay, and with them the shaders
  }
  /** Paint is still on its way. */
  get busy(): boolean { return this.pour.busy; }
  /** Is there anything to draw for this type yet? */
  has(type: string): boolean { return this.ready.has(type); }

  update(world: World, camera: Vector3, pixels: number, tick: number, quality: number, planes: readonly number[][], cast: Cast): void {
    this.now = tick; this.settle();
    for (const p of [...world.planes, ...STORED]) {
      const m = this.ready.get(p.type.id);
      if (!m) { void this.model(p.type.id); continue; }
      let c = this.crafts.get(p.id);
      if (c && (c.type !== p.type.id || c.airline !== p.airline)) { this.drop(p.id, c); c = undefined; } // same callsign, new shift
      if (!c) { c = this.make(p, m); this.crafts.set(p.id, c); }
      c.seen = tick;
      const g = c.group; g.position.set(p.x, p.alt, p.z);
      g.rotation.y = -p.h; g.rotation.z = 0; g.rotation.x = p.roll;
      // pitch about the main wheels, not the nose; on the ground the nose dips as the brakes take hold, and lifts a little as the engines do
      const pitch = p.pitch + (p.alt < 0.1 && p.phase !== 'climb' ? Math.max(-0.007, Math.min(0.003, (p.pull ?? 0) * 0.004)) : 0);
      if (Math.abs(pitch) > 1e-4) {
        const w = p.type.wheelbase, up = Math.sin(pitch) * w, back = (1 - Math.cos(pitch)) * w;
        g.rotation.z = pitch; g.position.y += up; g.position.x -= Math.cos(p.h) * back; g.position.z -= Math.sin(p.h) * back;
      }
      c.engines = !(p.phase === 'gate' || p.phase === 'parked' && world.time - p.since > 20 || p.phase === 'push' && world.time - p.since < 15);
      c.paint.state.set(p.born % 61, p.gear, c.engines ? 1 : 0, 1);
      const away = g.position.distanceTo(camera), size = (p.type.length / away) * pixels;
      // a plane whose shadow falls where nobody looks throws none
      const tall = p.alt + p.type.length * 0.4; c.mesh.castShadow = swept(planes, g.position.x, g.position.y, g.position.z, p.type.length * 1.15, cast.x * tall, cast.z * tall); 
      this.dress(c, p, m, size * quality);
      if (size > 60) {
        if (c.surfaces === undefined) { const want = wanted(p); if (want.flap + want.spoiler > 0) { const wing = measure(m.low.values().next().value!, p.type.span); c.surfaces = wing && new Surfaces(wing); if (c.surfaces) g.add(c.surfaces.mesh); } }
        if (!c.reversers && p.phase === 'rollout') { c.reversers = new Reversers(m.low.values().next().value!, this.lights[p.type.id]?.engines ?? [], p.type.span); c.mesh.add(c.reversers.group); }
      }
      const passed = Math.max(0, Math.min(1, world.time - this.time)); if (c.surfaces) { c.surfaces.mesh.castShadow = c.mesh.castShadow; c.surfaces.update(p, passed, size > 60); }
      c.reversers?.update(p, passed, size > 60); g.moved(!!c.reversers?.group.visible);
    }
    this.time = world.time;
    for (const [id, c] of this.crafts) if (c.seen !== tick) this.drop(id, c);
  }
  private time = 0;
  private drop(id: string, c: Craft): void { this.scene.remove(c.group); c.surfaces?.dispose(); c.reversers?.dispose(); c.paint.material.dispose(); this.crafts.delete(id); }

  private dress(c: Craft, p: Plane, m: Model, size: number): void {
    if (size > 260 && !m.asked) { m.asked = true; void loadModel(`${this.base}models/${p.type.id}.hi.flam`).then((h) => { m.high = h; }, () => {}); }
    const levels = [...m.low.keys()], close = size > 240 && m.high;
    // the file lists its levels from fine to coarse
    const level = close ? 'hi' : size > 110 || levels.length < 2 ? levels[0]! : size > 40 || levels.length < 3 ? levels[1]! : levels[2]!;
    if (level !== c.level) {
      const g = close ? [...m.high!.values()][0]! : m.low.get(level)!;
      c.level = level; c.mesh.geometry = g;
    }
    const detail = close ? this.detail(p.type.id) : undefined;
    if (detail && !c.detail) {
      c.detail = true; c.paint.material.dispose();
      c.paint = planeMaterial({ livery: c.paint.livery.value, skin: this.skin(p, m.low.values().next().value!), freighter: false, detail });
      c.mesh.material = c.paint.material;
    }
    c.paint.livery.value = this.livery(p.type.id, p.airline, size > 230);
  }
  dispose(): void { for (const [id, c] of this.crafts) this.drop(id, c); }
}
export const TINT = new Color();
