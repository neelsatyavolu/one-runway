// The city around the airport: every mapped building with its photographed roof, and a wall pattern by kind.
import { Mesh, MeshStandardMaterial, type Texture } from 'three';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

export interface Things { buildings: { p: number[]; h: number; y: number; c: [number, number, number]; k: number }[]; trees: number[]; piers: number[][] }

const lin = (v: number) => Math.pow(v / 255, 2.2);
const WALLS: readonly RGB[] = [[0.62, 0.58, 0.5], [0.52, 0.47, 0.4], [0.7, 0.68, 0.63], [0.45, 0.42, 0.38], [0.58, 0.5, 0.42], [0.36, 0.36, 0.37]];
const TOWERS: readonly RGB[] = [[0.16, 0.22, 0.27], [0.5, 0.48, 0.44], [0.3, 0.34, 0.37], [0.62, 0.6, 0.56], [0.2, 0.2, 0.22], [0.42, 0.3, 0.24]];

const COLOR = /* glsl */ `
  if (vSurf.x < -.5) {
    vec2 a = (vWorld.xz - vec2(-1130., -1280.)) / vec2(5120., 2560.), b = (vWorld.xz - vec2(-6760., -6144.)) / vec2(16384., 12288.);
    vec3 roof = all(greaterThan(a, vec2(0.))) && all(lessThan(a, vec2(1.))) ? texture2D(uNear, a).rgb : texture2D(uMid, b).rgb;
    diffuseColor.rgb = roof * 1.06;
  } else {
    float tall = smoothstep(30., 45., vColor.a * 200.);
    float floorH = mix(3.4, 3.7, tall), bay = mix(3.6, 1.8, tall);
    vec2 g = vec2(vSurf.x / bay, vSurf.y / floorH), f = fract(g), w = fwidth(g);
    float fade = 1. - smoothstep(.25, .8, max(w.x, w.y));
    float glassW = mix(.52, .84, tall), glassH = mix(.44, .66, tall);
    float pane = clamp((glassW * .5 - abs(f.x - .5)) / max(w.x, .001) + .5, 0., 1.) * clamp((glassH * .5 - abs(f.y - .55)) / max(w.y, .001) + .5, 0., 1.);
    pane = mix(glassW * glassH, pane, fade) * step(1.2, vSurf.y);
    vec2 id = floor(g); float r = hash12(id + 3.);
    vec3 glass = vec3(.035, .05, .06) * (.7 + .7 * r);
    diffuseColor.rgb *= .9 + .2 * texture2D(uNoise, vec2(vSurf.x, vSurf.y) / 29.).b;
    gPane = pane;
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, pane);
  }
`;
export function cityMesh(things: Things, near: Texture, mid: Texture): Mesh {
  const b = new Builder();
  things.buildings.forEach((t, i) => {
    if (Math.hypot(t.p[0]! - 1497, t.p[1]! + 358) < 40) return; // the control tower has its own model
    const pts: [number, number][] = []; for (let k = 0; k < t.p.length; k += 2) pts.push([t.p[k]!, t.p[k + 1]!]);
    const roof: RGB = [lin(t.c[0]), lin(t.c[1]), lin(t.c[2])], base = t.h > 34 ? TOWERS[(i * 7) % TOWERS.length]! : WALLS[(i * 5) % WALLS.length]!;
    const wall: RGB = t.h > 34 ? base : [base[0] * 0.6 + roof[0] * 0.3, base[1] * 0.6 + roof[1] * 0.3, base[2] * 0.6 + roof[2] * 0.3];
    b.tag = Math.min(1, t.h / 200);
    b.prism(pts, Math.min(t.y, 0) - 2.5, t.y + t.h, wall, roof, i % 97);
    // a plant room or a crown, so towers do not end in a bare slab
    if (t.h > 34) {
      const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cz = pts.reduce((n, p) => n + p[1], 0) / pts.length, s = i % 2 ? 0.55 : 0.75;
      b.prism(pts.map(([x, z]) => [cx + (x - cx) * s, cz + (z - cz) * s]), t.y + t.h, t.y + t.h + 5 + (i % 4), wall, roof, i % 97);
    }
  });
  const g = b.build();
  const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.8 }), {
    key: 'city', uniforms: { uNear: { value: near }, uMid: { value: mid } }, pars: 'uniform sampler2D uNear, uMid; float gPane = 0.;', color: COLOR,
    surface: 'roughnessFactor = mix(roughnessFactor, .12, gPane); metalnessFactor = gPane * .35;',
    emissive: `if (uDark > .01 && vSurf.x > -.5) { vec2 id = floor(vec2(vSurf.x / 3.6, vSurf.y / 3.5)); float r = hash12(id + floor(vWorld.xz / 60.) * 17.);
      float on = step(1. - .26 * uWindows, r); totalEmissiveRadiance += mix(vec3(1., .72, .42), vec3(.85, .92, 1.), step(.75, fract(r * 91.))) * on * gPane * uDark * (.35 + .7 * fract(r * 37.)); }`,
  });
  const mesh = new Mesh(g, material); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
