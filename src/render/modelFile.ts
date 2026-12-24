// Reads the aircraft model files written by viewer/models/aircraft/mesh.py: gzipped
// levels of detail with positions, normals, a zone per vertex (what it is made of) and
// two numbers per vertex (its place in the livery texture, or a part parameter).
import { stamped } from '../stamp.ts';
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
export interface SkinPlace { left: readonly [number, number, number, number]; right: readonly [number, number, number, number] }

const MAGIC = 'FLAM';

interface Level { name: string; vertices: number; indices: number; offset: number }
interface Header { scale: number; livScale: number; levels: Level[] }

export interface ModelLevel {
  position: Float32Array; // metres, 3 per vertex
  normal: Int8Array; // 3 per vertex, normalised
  zone: Uint8Array; // unnormalised byte, exact even when read as a float in the shader
  liv: Float32Array; // 2 per vertex
  index: Uint16Array | Uint32Array;
}

const padded = (bytes: number) => Math.ceil(bytes / 4) * 4;

function readLevel(body: DataView, buffer: ArrayBuffer, start: number, header: Header, level: Level): ModelLevel {
  const n = level.vertices;
  let at = start + level.offset;
  const rawPosition = new Int16Array(buffer, at, n * 4);
  at += n * 8;
  const rawNormal = new Int8Array(buffer, at, n * 4);
  at += n * 4;
  const rawLiv = new Int16Array(buffer, at, n * 2);
  at += n * 4;
  const wide = n > 65535;
  const index = wide ? new Uint32Array(buffer, at, level.indices) : new Uint16Array(buffer, at, level.indices);
  if (at + padded(level.indices * (wide ? 4 : 2)) > body.byteLength) throw new Error(`level ${level.name} is cut short`);
  const position = new Float32Array(n * 3);
  const normal = new Int8Array(n * 3);
  const zone = new Uint8Array(n);
  const liv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = rawPosition[i * 4 + k]! * header.scale;
      normal[i * 3 + k] = rawNormal[i * 4 + k]!;
    }
    zone[i] = rawNormal[i * 4 + 3]! & 0xff;
    liv[i * 2] = rawLiv[i * 2]! / header.livScale;
    liv[i * 2 + 1] = rawLiv[i * 2 + 1]! / header.livScale;
  }
  // A view here would pin all packed vertices of every level in the file.
  return { position, normal, zone, liv: paneCoordinates(position, zone, liv, index), index: index.slice() };
}

const GLASS = 7;
/** A cabin pane is at most this long; longer glass is a strip seen through holes in the skin. */
const PANE_MAX_M = 1.2;
/**
 * Cabin window liv, rewritten so the material can draw each pane as glass in a lighter frame:
 * x = PANE_BASE + PANE_STEP * shade + the vertex's offset from the pane's centre along the
 * aircraft (in half lengths), y = its offset up (in half heights). x stays above 0.5, which is
 * how the material tells cabin windows from the flight deck; shade (0..3) gives some panes a
 * blind half down. Panes are the connected pieces of cabin glass; a long strip keeps its liv.
 */
export const PANE_BASE = 8;
export const PANE_STEP = 4;

export function paneCoordinates(position: Float32Array, zone: ArrayLike<number>, liv: Float32Array,
  index: ArrayLike<number>): Float32Array {
  const n = zone.length;
  const cabin = (i: number) => zone[i] === GLASS && liv[i * 2]! > 0.5;
  const parent = new Int32Array(n).map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  let any = false;
  for (let t = 0; t + 2 < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!];
    if (!cabin(a) || !cabin(b) || !cabin(c)) continue;
    any = true;
    parent[root(b)] = root(a);
    parent[root(c)] = root(a);
  }
  if (!any) return liv;
  // per pane: bounds along z and y
  const box = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    if (!cabin(i)) continue;
    const r = root(i), y = position[i * 3 + 1]!, z = position[i * 3 + 2]!;
    const b = box.get(r);
    if (!b) box.set(r, [z, z, y, y]);
    else { b[0] = Math.min(b[0]!, z); b[1] = Math.max(b[1]!, z); b[2] = Math.min(b[2]!, y); b[3] = Math.max(b[3]!, y); }
  }
  const out = liv.slice();
  for (let i = 0; i < n; i++) {
    if (!cabin(i)) continue;
    const r = root(i);
    const [z0, z1, y0, y1] = box.get(r)!;
    if (z1 - z0 > PANE_MAX_M || z1 - z0 < 1e-3 || y1 - y0 < 1e-3) continue;
    const z = position[i * 3 + 2]!, y = position[i * 3 + 1]!;
    // shade from the pane's place, so both sides and every level agree
    const shade = Math.floor(Math.abs(Math.sin((z0 + z1) * 12.9898) * 43758.5453) % 1 * 7) % 4;
    out[i * 2] = PANE_BASE + PANE_STEP * shade + (2 * z - z0 - z1) / (z1 - z0);
    out[i * 2 + 1] = (2 * y - y0 - y1) / (y1 - y0);
  }
  return out;
}

const FUSELAGE = 0;
/** A fuselage vertex facing this squarely sideways (of 127) is on a flat side view. */
const SIDEWAYS = 0.85 * 127;
/** Fewer side vertices than this is no side view; a vertex further than SIDE_MISFIT (texture
 * units) from the line is on another part of the layout; fewer than SIDE_SHARE on it is no view. */
const SIDE_LEAST = 12;
const SIDE_MISFIT = 0.004;
const SIDE_SHARE = 0.6;
/** Candidate points for the lines tried, and how far apart (metres) two must be to set one. */
const SIDE_TRIES = 24;
const SIDE_SPAN_M = 0.5;

/** Least squares y = a + b x through the chosen points. */
function fitted(xs: number[], ys: number[], chosen: number[]): [number, number] | null {
  const n = chosen.length;
  const mx = chosen.reduce((s, i) => s + xs[i]!, 0) / n, my = chosen.reduce((s, i) => s + ys[i]!, 0) / n;
  let sxx = 0, sxy = 0;
  for (const i of chosen) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); }
  if (sxx < 1e-6) return null;
  const b = sxy / sxx;
  return [my - b * mx, b];
}

/**
 * The straight line y = a + b x that most of the points lie on, or null. Lines through pairs of
 * spread out points are tried and the one most points lie on is refitted to them: some
 * sideways vertices (folds, wrapped edges) belong to other parts of the layout.
 */
function line(xs: number[], ys: number[]): [number, number] | null {
  const n = xs.length;
  const step = Math.max(1, Math.floor(n / SIDE_TRIES));
  let best: number[] = [];
  for (let i = 0; i < n; i += step) {
    for (let j = i + step; j < n; j += step) {
      if (Math.abs(xs[j]! - xs[i]!) < SIDE_SPAN_M) continue;
      const b = (ys[j]! - ys[i]!) / (xs[j]! - xs[i]!), a = ys[i]! - b * xs[i]!;
      const on: number[] = [];
      for (let k = 0; k < n; k++) if (Math.abs(a + b * xs[k]! - ys[k]!) < SIDE_MISFIT) on.push(k);
      if (on.length > best.length) best = on;
    }
  }
  return best.length >= n * SIDE_SHARE ? fitted(xs, ys, best) : null;
}

/**
 * Where the livery's two fuselage side views lie, found from the model's own fuselage: the
 * texture coordinates (u0, v0, u1, v1) of the model points (z, y) = (0, 0) and (1, 1) on the
 * left (x < 0) and the right side, as livery/SkinPlace. The views are flat projections, so
 * every sideways facing fuselage vertex lies on one straight line in z and one in y. Null for
 * a model whose fuselage is not mapped that way.
 */
export function skinOf(level: ModelLevel): SkinPlace | null {
  const sides = [-1, 1].map((side) => {
    const z: number[] = [], y: number[] = [], u: number[] = [], v: number[] = [];
    for (let i = 0; i < level.zone.length; i++) {
      if (level.zone[i] !== FUSELAGE || level.normal[i * 3]! * side < SIDEWAYS) continue;
      z.push(level.position[i * 3 + 2]!); y.push(level.position[i * 3 + 1]!);
      u.push(level.liv[i * 2]!); v.push(level.liv[i * 2 + 1]!);
    }
    if (z.length < SIDE_LEAST) return null;
    const along = line(z, u), up = line(y, v);
    return along && up ? [along[0], up[0], along[0] + along[1], up[0] + up[1]] as const : null;
  });
  const [left, right] = sides;
  return left && right ? { left, right } : null;
}

/** The levels of an unpacked model file, by name. */
export function parseModel(buffer: ArrayBuffer): Map<string, ModelLevel> {
  const body = new DataView(buffer);
  if (buffer.byteLength < 8 || new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== MAGIC) {
    throw new Error('not an aircraft model file');
  }
  const length = body.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length))) as Header;
  const start = 8 + length;
  return new Map(header.levels.map((level) => [level.name, readLevel(body, buffer, start, header, level)]));
}

/** Unpack a file that may already have been unpacked on the way (a host that decodes gzip). */
export async function unpack(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** Encloses all aircraft levels, including the full sweep of rotors and retractable gear. */
export const AIRCRAFT_BOUNDS = new Sphere(new Vector3(0, 5, 25), 90);

export function geometryOf(level: ModelLevel): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(level.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(level.normal, 3, true));
  geometry.setAttribute('_zone', new BufferAttribute(level.zone, 1));
  geometry.setAttribute('_liv', new BufferAttribute(level.liv, 2));
  geometry.setIndex(new BufferAttribute(level.index, 1));
  geometry.boundingSphere = AIRCRAFT_BOUNDS.clone();
  geometry.userData.skin = skinOf(level);
  return geometry;
}

export async function loadModel(url: string): Promise<Map<string, BufferGeometry>> {
  const reply = await fetch(stamped(url));
  if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
  const levels = parseModel(await unpack(await reply.arrayBuffer()));
  return new Map([...levels].map(([name, level]) => [name, geometryOf(level)]));
}

/** A geometry that draws the same vertex buffers, so each pool can hold its own instance data. */
export function sharing(source: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  geometry.boundingSphere = source.boundingSphere;
  return geometry;
}
