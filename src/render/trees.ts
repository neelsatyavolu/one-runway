// Trees where the aerial picture shows them: round crowns, and the palms that say San Diego.
import { BufferAttribute, type BufferGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, PlaneGeometry, Color } from 'three';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

function crown(): BufferGeometry {
  const b = new Builder(), g = new IcosahedronGeometry(1, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 9.7)); p.setXYZ(i, p.getX(i) * k, 1.55 + p.getY(i) * k * 0.85, p.getZ(i) * k); }
  (g as BufferGeometry).deleteAttribute('uv'); g.computeVertexNormals();
  b.tube(0, 0, 0, 0.12, 1, [0.12, 0.09, 0.06], 0.09, 5); b.add(g, [0.06, 0.09, 0.035]);
  return b.build();
}
function palm(): BufferGeometry {
  const b = new Builder(), leaf: RGB = [0.075, 0.115, 0.04];
  b.tube(0, 0, 0, 0.035, 2.6, [0.2, 0.16, 0.11], 0.022, 5);
  for (let i = 0; i < 9; i++) {
    const g = new PlaneGeometry(0.62, 0.15, 3, 1), p = g.getAttribute('position') as BufferAttribute;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k) + 0.31; p.setXYZ(k, x, 2.6 + 0.16 * Math.sin(x * 4) - x * x * 0.55, p.getY(k) * (1 - x)); }
    g.computeVertexNormals(); b.add(g, leaf, new Matrix4().makeRotationY((i / 9) * Math.PI * 2 + (i % 2) * 0.2));
  }
  return b.build();
}
export function trees(list: readonly number[], share: number): InstancedMesh[] {
  const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5, side: 2 }), { key: 'trees', color: 'diffuseColor.rgb *= .8 + .5 * texture2D(uNoise, vWorld.xz / 9. + vWorld.y / 5.).r;' });
  const o = new Object3D(), tint = new Color(), sets: [number, number, number][][] = [[], []];
  for (let i = 0; i < list.length; i += 3) { const k = (i / 3) % 100 / 100; if (k > share) continue; sets[Math.sin(i * 12.9) > 0.55 ? 1 : 0]!.push([list[i]!, list[i + 1]!, list[i + 2]!]); }
  return [crown(), palm()].map((g, kind) => {
    const set = sets[kind]!, m = new InstancedMesh(g, material, set.length);
    set.forEach(([x, y, z], i) => {
      const r = Math.abs(Math.sin(i * 78.2)) , size = kind ? 4.2 + r * 2.6 : 2.4 + r * 2.4;
      o.position.set(x, y - 0.2, z); o.rotation.y = i * 2.4; o.scale.set(size, size * (0.85 + 0.35 * Math.abs(Math.sin(i * 3.3))), size); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, tint.setRGB(0.8 + r * 0.6, 0.85 + r * 0.4, 0.75 + r * 0.4));
    });
    m.castShadow = true; m.computeBoundingSphere();
    return m;
  });
}
