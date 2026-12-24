// San Francisco's terminals, hangars, garages, tower and people mover, as the Flightline model has them.
import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, Sphere, type Texture, Vector3 } from 'three';
import type { StructureTile } from './structuresFile.ts';
import { plainLook, roofLook, wallLook } from './structuresLook.ts';

/** Metres across the parts of each run at the least: a run is left out once its parts are thinner than about a pixel. */
const ACROSS = [Infinity, 1.4, 0.5, 0.14];

export function fetchStructures(url: string): Promise<StructureTile[]> {
  return new Promise((done, fail) => {
    const w = new Worker(new URL('./structures.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (m: MessageEvent<StructureTile[] | string>) => { w.terminate(); if (typeof m.data === 'string') fail(new Error(m.data)); else done(m.data); };
    w.onerror = (e) => { w.terminate(); fail(new Error(e.message)); }; w.postMessage(new URL(url, location.href).href);
  });
}

export class Structures {
  readonly group = new Group(); readonly tower = new Group();
  private readonly tiles: { mesh: Mesh; ends: number[]; low: Vector3; high: Vector3 }[];
  constructor(tiles: readonly StructureTile[], roofs: Texture) {
    const looks: Material[] = [plainLook(), wallLook(), roofLook(roofs)];
    this.tiles = tiles.map((t) => {
      const g = new BufferGeometry(), position = new BufferAttribute(t.position, 4), low = new Vector3(...(t.low as [number, number, number])), high = new Vector3(...(t.high as [number, number, number]));
      g.setAttribute('position', position); g.setAttribute('made', position); g.setAttribute('normal', new BufferAttribute(t.normal, 4, true)); g.setIndex(new BufferAttribute(t.index, 1));
      if (t.uv) g.setAttribute('uv', new BufferAttribute(t.uv, 2, t.group === 2));
      const mid = low.clone().add(high).multiplyScalar(0.5); g.boundingSphere = new Sphere(mid.clone().divideScalar(t.step), mid.distanceTo(high) / t.step);
      const mesh = new Mesh(g, looks[t.group]!); mesh.scale.setScalar(t.step); mesh.position.set(t.x, 0, t.z); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true;
      (t.tower ? this.tower : this.group).add(mesh); let n = 0; const at = new Vector3(t.x, 0, t.z);
      return { mesh, ends: t.runs.map((r) => (n += r)), low: low.add(at), high: high.add(at) };
    });
  }
  /** Leaves out what is too thin to see from here. `pixels`: how many a metre spans at one metre's distance. */
  update(eye: Vector3, pixels: number): void {
    for (const t of this.tiles) {
      const dx = Math.max(t.low.x - eye.x, 0, eye.x - t.high.x), dy = Math.max(eye.y - t.high.y, 0), dz = Math.max(t.low.z - eye.z, 0, eye.z - t.high.z), seen = Math.hypot(dx, dy, dz) / pixels;
      let run = 0; while (run < 3 && ACROSS[run + 1]! > seen * 0.8) run++;
      t.mesh.geometry.setDrawRange(0, t.ends[run]!);
    }
  }
}
