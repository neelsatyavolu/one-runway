// San Francisco's terminals, hangars, garages, tower and people mover, as the Flightline model has them.
import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, Sphere, type Texture, Vector3 } from 'three';
import { ask, unpacked } from './early.ts';
import type { StructureTile } from './structuresFile.ts';
import { joined } from './parcels.ts';
import { type Cast, swept } from './scatter.ts';
import type { Fit } from './shadowFit.ts';
import { onSheet, plainLook, roofLook, wallLook } from './structuresLook.ts';

/** Metres across the parts of each run at the least: a run is left out once its parts are thinner than about a pixel. */
const ACROSS = [Infinity, 1.4, 0.5, 0.14];

/** Metres that count as one in the shapes for further off (tools/flightline/far.ts), and how many of them to a pixel. */
const FAR_CELL = 2, FAR_FROM = 0.8, FAR_STEP = 1 / 8;
/** One mesh of many tiles, of which any may be left out. */
interface Together { mesh: Mesh; parts: ReadonlyMap<number, readonly [number, number]>; last: string }

/** The broad parts, and a way to ask for all of them once the airport is open. */
export interface Blocks { tiles: StructureTile[]; whole: (url: string) => Promise<StructureTile[]>; distant: (url: string) => Promise<StructureTile[]> }
export async function fetchStructures(url: string): Promise<Blocks> {
  const w = new Worker(new URL('./structures.worker.ts', import.meta.url), { type: 'module' });
  return { tiles: await ask<StructureTile[]>(w, url), whole: (more) => ask<StructureTile[]>(w, more).finally(() => { w.terminate(); }), distant: (more) => unpacked<StructureTile[]>(new Worker(new URL('./structures.worker.ts', import.meta.url), { type: 'module' }), more) };
}
function shape(t: StructureTile): BufferGeometry {
  const g = new BufferGeometry(), position = new BufferAttribute(t.position, 4), low = new Vector3(...(t.low as [number, number, number])), high = new Vector3(...(t.high as [number, number, number])), mid = low.clone().add(high).multiplyScalar(0.5);
  g.setAttribute('position', position); g.setAttribute('made', position); g.setAttribute('normal', new BufferAttribute(t.normal, 4, true)); g.setIndex(new BufferAttribute(t.index, 1));
  if (t.uv) g.setAttribute('uv', new BufferAttribute(t.uv, 2, t.group === 2));
  g.boundingSphere = new Sphere(mid.clone().divideScalar(t.step), mid.distanceTo(high) / t.step); return g;
}
const endsOf = (runs: readonly number[]): number[] => { let n = 0; return runs.map((r) => (n += r)); };

/** All tiles of a kind as one, around the middle of the airport. */
function together(all: readonly StructureTile[], group: number, look: Material): Together {
  const list = all.map((t, i) => [t, i] as const).filter(([t]) => t.group === group && !t.tower), sum = (f: (t: StructureTile) => number) => list.reduce((n, [t]) => n + f(t), 0), corners = sum((t) => t.position.length / 4);
  const x = Math.round(sum((t) => t.x) / list.length), z = Math.round(sum((t) => t.z) / list.length), position = new Int16Array(corners * 4), normal = new Int8Array(corners * 4), uv = group ? new Int16Array(corners * 2) : null, index = new Uint32Array(sum((t) => t.index.length)), parts = new Map<number, [number, number]>(); let c = 0, n = 0;
  for (const [t, i] of list) {
    const k = t.step / FAR_STEP, dx = (t.x - x) / FAR_STEP, dz = (t.z - z) / FAR_STEP, p = t.position;
    for (let v = 0; v < p.length; v += 4) { const o = c * 4 + v; position[o] = Math.round(p[v]! * k + dx); position[o + 1] = Math.round(p[v + 1]! * k); position[o + 2] = Math.round(p[v + 2]! * k + dz); position[o + 3] = p[v + 3]!; }
    normal.set(t.normal, c * 4); if (uv && t.uv) uv.set(t.uv, c * 2); for (let v = 0; v < t.index.length; v++) index[n + v] = t.index[v]! + c;
    parts.set(i, [n, n + t.index.length]); c += p.length / 4; n += t.index.length;
  }
  const g = new BufferGeometry(), at = new BufferAttribute(position, 4); g.setAttribute('position', at); g.setAttribute('made', at); g.setAttribute('normal', new BufferAttribute(normal, 4, true)); if (uv) g.setAttribute('uv', new BufferAttribute(uv, 2, group === 2)); g.setIndex(new BufferAttribute(index, 1));
  const mesh = new Mesh(g, [look]); mesh.scale.setScalar(FAR_STEP); mesh.position.set(x, 0, z); mesh.updateMatrix(); mesh.matrixWorld.copy(mesh.matrix); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; return { mesh, parts, last: '' };
}

export class Structures {
  readonly group = new Group(); readonly tower = new Group();
  private far: Together[] = []; private readonly looks: Material[];
  private readonly tiles: { mesh: Mesh; ends: number[]; low: Vector3; high: Vector3; mid: Vector3 }[];
  /** The roofs' pictures, all on one sheet; a sharper one can take its place. */
  readonly sheet: { value: Texture };
  constructor(tiles: readonly StructureTile[], roofs: Texture) {
    const roof = roofLook(roofs), looks = this.looks = [plainLook(), wallLook(), roof];
    this.sheet = { get value() { return roof.map!; }, set value(t) { onSheet(t); roof.map = t; } };
    this.tiles = tiles.map((t) => {
      const low = new Vector3(...(t.low as [number, number, number])), high = new Vector3(...(t.high as [number, number, number])), mid = low.clone().add(high).multiplyScalar(0.5);
      const mesh = new Mesh(shape(t), looks[t.group]!); mesh.scale.setScalar(t.step); mesh.position.set(t.x, 0, t.z); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true;
      (t.tower ? this.tower : this.group).add(mesh); const at = new Vector3(t.x, 0, t.z), tile = { mesh, ends: endsOf(t.runs), low: low.add(at), high: high.add(at), mid: mid.add(at) };
      // a part narrower than the shadow map's grain leaves nothing there but specks
      let drawn = 0; mesh.onBeforeShadow = (_r, _o, _c, sun) => { const g = mesh.geometry, grain = (sun.userData as Fit).grain(tile.mid.x, tile.mid.y, tile.mid.z, tile.mid.distanceTo(tile.high)); drawn = g.drawRange.count; let run = 3; while (run > 1 && ACROSS[run - 1]! < grain) run--; g.setDrawRange(0, Math.min(drawn, tile.ends[run]!)); };
      mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, drawn);
      return tile;
    });
  }
  /** Takes the plainer shapes for further off. */
  distant(tiles: readonly StructureTile[]): Mesh[] { this.far = this.looks.map((l, group) => together(tiles, group, l)); const made = this.far.map((f) => f.mesh); this.group.add(...made); return made; }
  /** Puts tile `i`, now with its thin parts too, in the place of the one drawn so far. */
  refine(i: number, t: StructureTile): Mesh {
    const now = this.tiles[i]!; now.mesh.geometry.dispose(); now.mesh.geometry = shape(t); now.ends = endsOf(t.runs); now.mesh.geometry.setDrawRange(0, 0); return now.mesh;
  }
  /** Leaves out what is too thin to see from here. `pixels`: how many a metre spans at one metre's distance; `detail`: under 1 turns plain sooner. */
  update(eye: Vector3, pixels: number, detail: number, planes: readonly number[][], cast: Cast): void {
    const plain = this.far.map((): [number, number][] => []);
    for (const [i, t] of this.tiles.entries()) {
      const tall = t.high.y - Math.max(0, t.low.y); t.mesh.castShadow = swept(planes, t.mid.x, t.mid.y, t.mid.z, t.mid.distanceTo(t.high), cast.x * tall, cast.z * tall); // else its shadow falls where nobody looks

      const dx = Math.max(t.low.x - eye.x, 0, eye.x - t.high.x), dy = Math.max(eye.y - t.high.y, 0), dz = Math.max(t.low.z - eye.z, 0, eye.z - t.high.z), seen = Math.hypot(dx, dy, dz) / pixels;
      const f = seen * FAR_FROM > FAR_CELL * detail ? this.far.findIndex((k) => k.parts.has(i)) : -1;
      if (f >= 0) { t.mesh.visible = false; if (swept(planes, t.mid.x, t.mid.y, t.mid.z, t.mid.distanceTo(t.high), cast.x * tall, cast.z * tall)) plain[f]!.push([...this.far[f]!.parts.get(i)!]); continue; }
      let run = 0; while (run < 3 && ACROSS[run + 1]! > seen * 0.8 / detail) run++;
      t.mesh.geometry.setDrawRange(0, t.ends[run]!); t.mesh.visible = t.ends[run]! > 0;
    }
    for (const [k, f] of this.far.entries()) {
      const runs: [number, number][] = []; for (const [a, b] of plain[k]!) { const l = runs.at(-1); if (l && l[1] === a) l[1] = b; else runs.push([a, b]); }
      const few = joined(runs, 3), now = few.join(); if (now === f.last) continue; f.last = now; f.mesh.visible = few.length > 0; f.mesh.geometry.clearGroups(); for (const [a, b] of few) f.mesh.geometry.addGroup(a, b - a, 0);
    }
  }
}
