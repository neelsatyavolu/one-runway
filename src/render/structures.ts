// San Francisco's terminals, hangars, garages, tower and people mover, as the Flightline model has them.
import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, type OrthographicCamera, Sphere, type Texture, Vector3 } from 'three';
import { unpacked } from './early.ts';
import type { StructureTile } from './structuresFile.ts';
import { type Cast, swept } from './scatter.ts';
import { onSheet, plainLook, roofLook, wallLook } from './structuresLook.ts';

/** Metres across the parts of each run at the least: a run is left out once its parts are thinner than about a pixel. */
const ACROSS = [Infinity, 1.4, 0.5, 0.14], GRAINS = 2048;

export function fetchStructures(url: string): Promise<StructureTile[]> {
  const w = new Worker(new URL('./structures.worker.ts', import.meta.url), { type: 'module' });
  return unpacked<StructureTile[]>(w, url);
}

export class Structures {
  readonly group = new Group(); readonly tower = new Group();
  private readonly tiles: { mesh: Mesh; ends: number[]; low: Vector3; high: Vector3; mid: Vector3 }[];
  /** The roofs' pictures, all on one sheet; a sharper one can take its place. */
  readonly sheet: { value: Texture };
  constructor(tiles: readonly StructureTile[], roofs: Texture) {
    const roof = roofLook(roofs), looks: Material[] = [plainLook(), wallLook(), roof];
    this.sheet = { get value() { return roof.map!; }, set value(t) { onSheet(t); roof.map = t; } };
    this.tiles = tiles.map((t) => {
      const g = new BufferGeometry(), position = new BufferAttribute(t.position, 4), low = new Vector3(...(t.low as [number, number, number])), high = new Vector3(...(t.high as [number, number, number]));
      g.setAttribute('position', position); g.setAttribute('made', position); g.setAttribute('normal', new BufferAttribute(t.normal, 4, true)); g.setIndex(new BufferAttribute(t.index, 1));
      if (t.uv) g.setAttribute('uv', new BufferAttribute(t.uv, 2, t.group === 2));
      const mid = low.clone().add(high).multiplyScalar(0.5); g.boundingSphere = new Sphere(mid.clone().divideScalar(t.step), mid.distanceTo(high) / t.step);
      const mesh = new Mesh(g, looks[t.group]!); mesh.scale.setScalar(t.step); mesh.position.set(t.x, 0, t.z); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true;
      (t.tower ? this.tower : this.group).add(mesh); let n = 0; const at = new Vector3(t.x, 0, t.z), ends = t.runs.map((r) => (n += r));
      // a part narrower than the shadow map's grain leaves nothing there but specks
      let drawn = 0; mesh.onBeforeShadow = (_r, _o, _c, sun) => { const grain = ((sun as OrthographicCamera).right * 2) / GRAINS; drawn = g.drawRange.count; let run = 3; while (run > 1 && ACROSS[run - 1]! < grain) run--; g.setDrawRange(0, Math.min(drawn, ends[run]!)); };
      mesh.onAfterShadow = () => g.setDrawRange(0, drawn);
      return { mesh, ends, low: low.add(at), high: high.add(at), mid: mid.add(at) };
    });
  }
  /** Leaves out what is too thin to see from here. `pixels`: how many a metre spans at one metre's distance. */
  update(eye: Vector3, pixels: number, planes: readonly number[][], cast: Cast): void {
    for (const t of this.tiles) {
      const tall = t.high.y - Math.max(0, t.low.y); t.mesh.castShadow = swept(planes, t.mid.x, t.mid.y, t.mid.z, t.mid.distanceTo(t.high), cast.x * tall, cast.z * tall); // else its shadow falls where nobody looks

      const dx = Math.max(t.low.x - eye.x, 0, eye.x - t.high.x), dy = Math.max(eye.y - t.high.y, 0), dz = Math.max(t.low.z - eye.z, 0, eye.z - t.high.z), seen = Math.hypot(dx, dy, dz) / pixels;
      let run = 0; while (run < 3 && ACROSS[run + 1]! > seen * 0.8) run++;
      t.mesh.geometry.setDrawRange(0, t.ends[run]!);
    }
  }
}
