// San Francisco's terminals, hangars, garages, tower and people mover, as the Flightline model has them.
import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, Sphere, type Texture, Vector3 } from 'three';
import { ask } from './early.ts';
import type { StructureTile } from './structuresFile.ts';
import { type Cast, swept } from './scatter.ts';
import type { Fit } from './shadowFit.ts';
import { onSheet, plainLook, roofLook, wallLook } from './structuresLook.ts';

/** Metres across the parts of each run at the least: a run is left out once its parts are thinner than about a pixel. */
const ACROSS = [Infinity, 1.4, 0.5, 0.14];

/** The broad parts, and a way to ask for all of them once the airport is open. */
export interface Blocks { tiles: StructureTile[]; whole: (url: string) => Promise<StructureTile[]> }
export async function fetchStructures(url: string): Promise<Blocks> {
  const w = new Worker(new URL('./structures.worker.ts', import.meta.url), { type: 'module' });
  return { tiles: await ask<StructureTile[]>(w, url), whole: (more) => ask<StructureTile[]>(w, more).finally(() => { w.terminate(); }) };
}
function shape(t: StructureTile): BufferGeometry {
  const g = new BufferGeometry(), position = new BufferAttribute(t.position, 4), low = new Vector3(...(t.low as [number, number, number])), high = new Vector3(...(t.high as [number, number, number])), mid = low.clone().add(high).multiplyScalar(0.5);
  g.setAttribute('position', position); g.setAttribute('made', position); g.setAttribute('normal', new BufferAttribute(t.normal, 4, true)); g.setIndex(new BufferAttribute(t.index, 1));
  if (t.uv) g.setAttribute('uv', new BufferAttribute(t.uv, 2, t.group === 2));
  g.boundingSphere = new Sphere(mid.clone().divideScalar(t.step), mid.distanceTo(high) / t.step); return g;
}
const endsOf = (runs: readonly number[]): number[] => { let n = 0; return runs.map((r) => (n += r)); };

export class Structures {
  readonly group = new Group(); readonly tower = new Group();
  private readonly tiles: { mesh: Mesh; ends: number[]; low: Vector3; high: Vector3; mid: Vector3 }[];
  /** The roofs' pictures, all on one sheet; a sharper one can take its place. */
  readonly sheet: { value: Texture };
  constructor(tiles: readonly StructureTile[], roofs: Texture) {
    const roof = roofLook(roofs), looks: Material[] = [plainLook(), wallLook(), roof];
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
  /** Puts tile `i`, now with its thin parts too, in the place of the one drawn so far. */
  refine(i: number, t: StructureTile): Mesh {
    const now = this.tiles[i]!; now.mesh.geometry.dispose(); now.mesh.geometry = shape(t); now.ends = endsOf(t.runs); now.mesh.geometry.setDrawRange(0, 0); return now.mesh;
  }
  /** Leaves out what is too thin to see from here. `pixels`: how many a metre spans at one metre's distance. */
  update(eye: Vector3, pixels: number, planes: readonly number[][], cast: Cast): void {
    for (const t of this.tiles) {
      const tall = t.high.y - Math.max(0, t.low.y); t.mesh.castShadow = swept(planes, t.mid.x, t.mid.y, t.mid.z, t.mid.distanceTo(t.high), cast.x * tall, cast.z * tall); // else its shadow falls where nobody looks

      const dx = Math.max(t.low.x - eye.x, 0, eye.x - t.high.x), dy = Math.max(eye.y - t.high.y, 0), dz = Math.max(t.low.z - eye.z, 0, eye.z - t.high.z), seen = Math.hypot(dx, dy, dz) / pixels;
      let run = 0; while (run < 3 && ACROSS[run + 1]! > seen * 0.8) run++;
      t.mesh.geometry.setDrawRange(0, t.ends[run]!); t.mesh.visible = t.ends[run]! > 0;
    }
  }
}
