// The cargo apron north of the tower: rows of containers, loaders and road trailers beside the freighters.
import { type BufferGeometry, Color, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from 'three';
import type { P2 } from '../sim/geom.ts';
import { clearOfWings } from './clear.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';
import { vehicleMaterial } from './vehicles/fleet.ts';
import { bagTractor, cart, container, powerUnit, pushTug } from './vehicles/ramp.ts';

/** Along the freighters' own heading, so everything lines up with them. */
const TURN = 2.81, C = Math.cos(TURN), S = Math.sin(TURN), STEEL: RGB = [0.24, 0.25, 0.26], WHITE: RGB = [0.62, 0.62, 0.6], TYRE: RGB = [0.02, 0.02, 0.022];
const at = ([x, z]: P2, u: number, v: number): P2 => [x + u * C - v * S, z + u * S + v * C];

function many(g: BufferGeometry, places: readonly P2[], tints: readonly number[], turn = TURN): InstancedMesh {
  const m = new InstancedMesh(g, vehicleMaterial(), places.length), o = new Object3D(), c = new Color();
  places.forEach(([x, z], i) => { o.position.set(x, 0, z); o.rotation.y = -turn + (i % 5 === 3 ? 0.03 : 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHex(tints[(i * 7) % tints.length]!)); });
  m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m;
}
/** Rows of containers with a few taken out. */
const rows = (from: P2, along: number, deep: number): P2[] => Array.from({ length: along * deep }, (_, i) => i).filter((i) => (i * 13) % 7 !== 2).map((i) => at(from, (i % along) * 3.7, Math.floor(i / along) * 3.1)).filter((p) => clearOfWings(...p, 2));
export const CONTAINERS: readonly P2[] = [...rows([1712, -566], 8, 3), ...rows([1742, -546], 9, 2)];
const UNITS: readonly P2[] = [[1655, -538], [1574, -597], [1640, -590]];
/** Road trailers backed up in a line. */
const TRAILERS = Array.from({ length: 11 }, (_, i) => i).filter((i) => i !== 4 && i !== 8).map((i) => at([1530, -585], 0, -i * 4.1));

function trailer(b: Builder, [x, z]: P2, paint: RGB): void {
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, colour: RGB) => { const [px, pz] = at([x, z], u, v); b.box(px, y, pz, w, h, d, colour, TURN); };
  box(0, 1.2, 0, 13.6, 2.75, 2.5, paint); box(0, 1.02, 0, 13.4, 0.18, 2.4, STEEL); for (let k = -6; k <= 6; k++) for (const s of [-1, 1]) box(k * 1.05, 1.25, s * 1.26, 0.06, 2.65, 0.04, [paint[0] * 0.86, paint[1] * 0.86, paint[2] * 0.86]);
  for (const u of [-5, -3.7]) for (const s of [-1, 1]) box(u, 0, s * 0.95, 1, 1, 0.5, TYRE); for (const s of [-1, 1]) box(3.9, 0, s * 0.8, 0.14, 1.05, 0.14, STEEL);
  box(-6.82, 1.3, 0, 0.05, 2.5, 0.05, STEEL); box(-6.84, 0.6, 0, 0.08, 0.14, 2.3, [0.5, 0.05, 0.04]);
}
/** The yard behind the east ramp where carts, containers and tugs are kept when no plane needs them. */
export function storage(free: (x: number, z: number) => boolean): Group {
  const line = (z: number, pitch: number, gaps: number): P2[] => { const out: P2[] = []; for (let x = 1830; x < 1985; x += pitch) if ((Math.round(x * 7 + z) % 11 + 11) % 11 >= gaps && [-2, 2].every((d) => free(x + d, z - 2) && free(x + d, z + 2))) out.push([x, z]); return out; };
  const pale = [0xffffff, 0xd8dcdf, 0xeae6dc, 0xc4cad0], north = -Math.PI / 2;
  return new Group().add(many(container(), [...line(319, 3.4, 2), ...line(323.6, 3.4, 4)], pale, north), many(cart(0), [...line(336, 2.6, 3), ...line(341, 2.6, 5)], [0xffffff], north), many(cart(2), line(346, 2.6, 6), [0xffffff], north), many(bagTractor(), line(358, 3.2, 5), [0xffffff], north), many(pushTug(), line(366, 6.4, 5), [0xffffff], north));
}
export function cargo(): Group {
  const b = new Builder(); b.tag = 0; TRAILERS.forEach((p, i) => trailer(b, p, i % 4 === 2 ? [0.2, 0.09, 0.32] : i % 5 === 3 ? [0.42, 0.4, 0.36] : WHITE));
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { key: 'plain-worn', color: 'diffuseColor.rgb *= .85 + .28 * texture2D(uNoise, (vWorld.xz + vWorld.y) / 7.).b;' }));
  m.castShadow = m.receiveShadow = true;
  return new Group().add(m, many(container(), CONTAINERS, [0xffffff, 0xd8dcdf, 0xeae6dc, 0xc4cad0]), many(powerUnit(), UNITS, [0xffffff]));
}
