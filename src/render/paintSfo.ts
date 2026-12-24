// Every line painted on San Francisco's airfield, where it really lies: one mesh, of which only the tiles in view are drawn.
import { BufferAttribute, BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { type PaintMesh, type PaintTile, REACH } from './paintFile.ts';
import { unpacked } from './early.ts';
import { RUBBER } from './land.ts';
import { SFO_RUBBER } from './landSfo.ts';
import { inside } from './scatter.ts';
import { patch } from './shared.ts';
import { THIN, uPixels } from './thin.ts';

const CLOSE = 760; // how far off outlines and small marks still show
// pixels across that a white and a yellow line have at least, and how many metres more on each side do not make them fainter: taxi routes must be read from far off
const LEAST = [1.3, 1.5] as const, WIDER = [0.22, 0.3] as const;
const HEM = 0.16; // metres
const BRIDGE = 9000; // corners out of view worth drawing to save starting a new run

export function fetchPaint(url: string): Promise<PaintMesh> {
  const w = new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' });
  return unpacked<PaintMesh>(w, url);
}

function material(): Material {
  const m = patch(new MeshStandardMaterial({ transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, depthWrite: false }), {
    key: 'field-paint', pars: `centroid varying vec3 vPaint; centroid varying float vFaint;\n${RUBBER}`, vertexPars: `attribute vec4 grow; centroid varying vec3 vPaint; centroid varying float vFaint; ${THIN}`, uniforms: { uPixels },
    vertex: `vFaint = 1.; { int k = int(position.y + .5); transformed.y = k == 5 ? .018 : .02 + .002 * position.y;
      if (k > 0 && k < 5) { float half_ = grow.z / 40., add = wider(transformed, grow.xy, half_, k == 3 ? ${LEAST[1]} : ${LEAST[0]}); transformed.xz += grow.xy * .02 * add; vFaint = max(k == 3 ? .18 : .1, fainter(half_, add, k == 3 ? ${WIDER[1].toFixed(1)} : ${WIDER[0]})); }
      if (k == 0) transformed.xz -= grow.xy * .02 * ${HEM} * smoothstep(.05, .13, distance(cameraPosition, transformed) / uPixels); // a black hem draws in under its line before it is too thin to show evenly
      vPaint = k == 0 ? vec3(.03, .03, .032) : k == 1 ? vec3(.5, .045, .03) : k == 2 ? vec3(.8, .8, .77) : k == 3 ? vec3(.78, .46, .01) : k == 4 ? vec3(.05, .12, .5) : vec3(0.); }`,
    // a line thinner than a pixel is spread over it: made brighter, so it is still seen
    color: `diffuseColor.rgb = vPaint; float worn = texture2D(uNoise, vWorld.xz / 1.7).r * .6 + texture2D(uNoise, vWorld.xz / 13.).b * .5, close = shown(.4); ${SFO_RUBBER}
      diffuseColor.a *= mix(.95, smoothstep(.05, .34, worn) * .97, close) * (1. - .62 * soot); diffuseColor.rgb *= (.84 + .24 * worn) * (1. + .45 * (1. - shown(.55)) * step(.2, vPaint.r));
      if (vPaint.r + vPaint.b < .001) { diffuseColor.rgb = vec3(.128, .126, .122) * (.86 + .3 * worn); diffuseColor.a = .62; }
      diffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.); diffuseColor.a = clamp(diffuseColor.a * vFaint, 0., 1.);`,
  }), before = m.onBeforeCompile;
  m.onBeforeCompile = function (this: Material, shader, renderer) { before.call(this as MeshStandardMaterial, shader, renderer); shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);'); };
  return m;
}

export class FieldPaint {
  readonly mesh: Mesh; private tiles: PaintTile[] = []; private last = '';
  constructor(p: PaintMesh) {
    this.mesh = new Mesh(new BufferGeometry(), [material()]); this.use(p); this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.frustumCulled = false;
  }
  /** Draws these lines instead of those so far. */
  use(p: PaintMesh): void {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p.corners, 3)); g.setAttribute('grow', new BufferAttribute(p.out, 4)); g.setIndex(new BufferAttribute(p.index, 1));
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.tiles = p.tiles; this.last = '';
  }
  /** Chooses what is drawn; pixels is how many a metre spans at one metre's distance. */
  update(planes: readonly number[][], eye: { x: number; y: number; z: number }, pixels: number): void {
    const near = CLOSE * Math.min(2, pixels / 1000), runs: [number, number][] = [];
    const level = this.tiles.map((t) => (!inside(planes, t.x, 0, t.z, REACH) ? null : Math.hypot(t.x - eye.x, eye.y, t.z - eye.z) < near ? 'close' : 'afar'));
    for (const want of ['road', 'close', 'afar'] as const) {
      let run: [number, number] | null = null;
      for (const [i, t] of this.tiles.entries()) {
        if (want !== 'road' && level[i] && level[i] !== want) { run = null; continue; } // drawn at the other level: never twice
        if (!level[i] || (want !== 'road' && level[i] !== want) || !t[want][1]) continue;
        const [from, n] = t[want]; if (run && from - run[0] - run[1] < BRIDGE) run[1] = from + n - run[0]; else runs.push(run = [from, n]);
      }
    }
    const key = runs.join(); if (key === this.last) return; this.last = key;
    const g = this.mesh.geometry; g.clearGroups(); for (const [from, n] of runs) g.addGroup(from, n, 0); this.mesh.visible = runs.length > 0;
  }
}
