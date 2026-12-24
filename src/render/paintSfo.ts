// Every line painted on San Francisco's airfield, where it really lies: one mesh, of which only the tiles in view are drawn.
import { BufferAttribute, BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { type PaintMesh, type PaintTile, REACH } from './paintFile.ts';
import { RUBBER } from './land.ts';
import { SFO_RUBBER } from './landSfo.ts';
import { inside } from './scatter.ts';
import { patch } from './shared.ts';

const CLOSE = 760; // how far off outlines and small marks still show
const BRIDGE = 9000; // corners out of view worth drawing to save starting a new run

export function fetchPaint(url: string): Promise<PaintMesh> {
  return new Promise((done, fail) => {
    const w = new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (m: MessageEvent<PaintMesh | string>) => { w.terminate(); if (typeof m.data === 'string') fail(new Error(m.data)); else done(m.data); };
    w.onerror = (e) => { w.terminate(); fail(new Error(e.message)); }; w.postMessage(new URL(url, location.href).href);
  });
}

function material(): Material {
  const m = patch(new MeshStandardMaterial({ transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, depthWrite: false }), {
    key: 'field-paint', pars: `varying vec3 vPaint;\n${RUBBER}`, vertexPars: 'varying vec3 vPaint;',
    vertex: `{ int k = int(position.y + .5); transformed.y = .02 + .002 * position.y;
      vPaint = k == 0 ? vec3(.03, .03, .032) : k == 1 ? vec3(.5, .045, .03) : k == 2 ? vec3(.74, .74, .71) : k == 3 ? vec3(.74, .47, .03) : vec3(.05, .12, .5); }`,
    color: `diffuseColor.rgb = vPaint; float worn = texture2D(uNoise, vWorld.xz / 1.7).r * .6 + texture2D(uNoise, vWorld.xz / 13.).b * .5, close = shown(.4); ${SFO_RUBBER}
      diffuseColor.a *= mix(.88, smoothstep(.12, .42, worn) * .95, close) * (1. - .62 * soot); diffuseColor.rgb *= .84 + .24 * worn;`,
  }), before = m.onBeforeCompile;
  m.onBeforeCompile = function (this: Material, shader, renderer) { before.call(this as MeshStandardMaterial, shader, renderer); shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);'); };
  return m;
}

export class FieldPaint {
  readonly mesh: Mesh; private readonly tiles: PaintTile[]; private last = '';
  constructor(p: PaintMesh) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p.corners, 3)); g.setIndex(new BufferAttribute(p.index, 1));
    this.tiles = p.tiles; this.mesh = new Mesh(g, [material()]); this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.frustumCulled = false;
  }
  /** Chooses what is drawn; pixels is how many a metre spans at one metre's distance. */
  update(planes: readonly number[][], eye: { x: number; y: number; z: number }, pixels: number): void {
    const near = CLOSE * Math.min(2, pixels / 1000), runs: [number, number][] = [];
    const level = this.tiles.map((t) => (!inside(planes, t.x, 0, t.z, REACH) ? null : Math.hypot(t.x - eye.x, eye.y, t.z - eye.z) < near ? 'close' : 'afar'));
    for (const want of ['close', 'afar'] as const) {
      let run: [number, number] | null = null;
      for (const [i, t] of this.tiles.entries()) {
        if (level[i] && level[i] !== want) { run = null; continue; } // drawn at the other level: never twice
        if (level[i] !== want || !t[want][1]) continue;
        const [from, n] = t[want]; if (run && from - run[0] - run[1] < BRIDGE) run[1] = from + n - run[0]; else runs.push(run = [from, n]);
      }
    }
    const key = runs.join(); if (key === this.last) return; this.last = key;
    const g = this.mesh.geometry; g.clearGroups(); for (const [from, n] of runs) g.addGroup(from, n, 0); this.mesh.visible = runs.length > 0;
  }
}
