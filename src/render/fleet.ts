// Draws the planes: model, livery, wheels, lights, and where each one stands on screen.
import { BufferGeometry, Color, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, type Scene, SRGBColorSpace, Texture, Vector3, DataTexture } from 'three';
import type { Plane } from '../sim/plane.ts';
import { Reversers } from './reversers.ts';
import { STORED } from './stored.ts';
import type { World } from '../sim/world.ts';
import { type SkinPlace, loadModel } from './modelFile.ts';
import { Surfaces, measure } from './wings.ts';
import { type PlaneMaterial, planeMaterial } from './planeMaterial.ts';

export type V3 = [number, number, number];
export interface LampPlaces { navL: V3; navR: V3; tail: V3; beacon: V3[]; landing: V3[]; taxi: V3[]; engines: V3[] }
interface Livery { registration?: unknown; freighter?: SkinPlace }
interface Model { low: Map<string, BufferGeometry>; high: Map<string, BufferGeometry> | null; asked: boolean }
export interface Craft { group: Group; mesh: Mesh; paint: PlaneMaterial; type: string; airline: string; level: string; places: LampPlaces | undefined; engines: boolean; seen: number; detail: boolean; surfaces: Surfaces | null; reversers: Reversers }

const white = new DataTexture(new Uint8Array([225, 228, 230, 255]), 1, 1); white.colorSpace = SRGBColorSpace; white.needsUpdate = true;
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

  constructor(scene: Scene, anisotropy: number) { this.scene = scene; this.anisotropy = anisotropy; }

  async load(types: readonly string[], progress: (done: number) => void): Promise<void> {
    const json = async <T>(u: string) => (await fetch(this.base + u)).json() as Promise<T>;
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
  private async texture(url: string, colour: boolean): Promise<Texture> {
    const image = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new Texture(image);
    t.flipY = false; t.colorSpace = colour ? SRGBColorSpace : NoColorSpace; t.anisotropy = this.anisotropy; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.needsUpdate = true;
    t.onUpdate = () => image.close();
    return t;
  }
  /** The livery at this size, or the best one loaded so far. */
  private livery(type: string, airline: string, large: boolean): Texture {
    const key = `${type}/${airline}`, big = this.liveries.get(key), small = this.liveries.get(`${key}.small`);
    const want = large ? key : `${key}.small`;
    if (!(large ? big : small ?? big) && !this.asked.has(want)) {
      this.asked.add(want);
      void this.texture(`${this.base}liveries/${want}.webp`, true).then((t) => this.liveries.set(want, t), (e: unknown) => console.warn('livery', want, e));
    }
    return (large ? big ?? small : small ?? big) ?? white;
  }
  private detail(type: string): { normal: Texture; orm: Texture } | undefined {
    if (!DETAILED.has(type)) return undefined;
    const d = this.details.get(type);
    if (d || this.asked.has(`d:${type}`)) return d;
    this.asked.add(`d:${type}`);
    void Promise.all(['normal', 'orm'].map((k) => this.texture(`${this.base}models/detail/${type}.${k}.webp`, false))).then(([normal, orm]) => this.details.set(type, { normal: normal!, orm: orm! }), () => {});
    return undefined;
  }

  private make(p: Plane, m: Model): Craft {
    const g = m.low.get('mid') ?? [...m.low.values()][0]!;
    const paint = planeMaterial({ livery: this.livery(p.type.id, p.airline, false), skin: this.skin(p, g), freighter: !!this.index[p.type.id]?.[p.airline]?.freighter });
    const mesh = new Mesh(g, paint.material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.rotation.y = -Math.PI / 2; mesh.userData.plane = p.id;
    const group = new Group(); group.rotation.order = 'YZX'; group.add(mesh); this.scene.add(group);
    const wing = measure(m.low.values().next().value!, p.type.span), surfaces = wing && new Surfaces(wing); if (surfaces) group.add(surfaces.mesh);
    const reversers = new Reversers(m.low.values().next().value!, this.lights[p.type.id]?.engines ?? [], p.type.span); mesh.add(reversers.group);
    return { group, mesh, paint, type: p.type.id, airline: p.airline, level: '', places: this.lights[p.type.id], engines: false, seen: 0, detail: false, surfaces, reversers };
  }
  private skin(p: Plane, g: BufferGeometry): SkinPlace | null { return this.index[p.type.id]?.[p.airline]?.freighter ?? (g.userData.skin as SkinPlace | null); }

  /** Is there anything to draw for this type yet? */
  has(type: string): boolean { return this.ready.has(type); }

  update(world: World, rest: number, camera: Vector3, pixels: number, tick: number, quality: number): void {
    for (const p of [...world.planes, ...STORED]) {
      const m = this.ready.get(p.type.id);
      if (!m) { void this.model(p.type.id); continue; }
      let c = this.crafts.get(p.id);
      if (c && (c.type !== p.type.id || c.airline !== p.airline)) { this.drop(p.id, c); c = undefined; } // same callsign, new shift
      if (!c) { c = this.make(p, m); this.crafts.set(p.id, c); }
      c.seen = tick;
      const g = c.group, ahead = rest * p.v * Math.cos(p.climb), gone = p.phase === 'push' ? -1 : 1;
      g.position.set(p.x + Math.cos(p.h) * ahead * gone, p.alt + rest * p.v * Math.sin(p.climb), p.z + Math.sin(p.h) * ahead * gone);
      g.rotation.y = -p.h; g.rotation.z = 0; g.rotation.x = p.roll;
      // pitch about the main wheels, not the nose
      if (Math.abs(p.pitch) > 1e-4) {
        const w = p.type.wheelbase, up = Math.sin(p.pitch) * w, back = (1 - Math.cos(p.pitch)) * w;
        g.rotation.z = p.pitch; g.position.y += up; g.position.x -= Math.cos(p.h) * back; g.position.z -= Math.sin(p.h) * back;
      }
      c.engines = !(p.phase === 'gate' || p.phase === 'parked' && world.time - p.since > 20 || p.phase === 'push' && world.time - p.since < 15);
      c.paint.state.set(p.born % 61, p.gear, c.engines ? 1 : 0, 1);
      const away = g.position.distanceTo(camera), size = (p.type.length / away) * pixels;
      this.dress(c, p, m, size * quality);
      c.surfaces?.update(p, Math.max(0, Math.min(1, world.time - this.time)), size > 60);
      c.reversers.update(p, Math.max(0, Math.min(1, world.time - this.time)), size > 60);
    }
    this.time = world.time;
    for (const [id, c] of this.crafts) if (c.seen !== tick) this.drop(id, c);
  }
  private time = 0;
  private drop(id: string, c: Craft): void { this.scene.remove(c.group); c.surfaces?.dispose(); c.reversers.dispose(); c.paint.material.dispose(); this.crafts.delete(id); }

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
