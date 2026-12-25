// What the picture needs to know about the airport it draws: outlines, where its pictures lie, and the places to look from.
import { CODE } from '../sim/airport.ts';
import type { P2 } from '../sim/geom.ts';

export const SFO = CODE === 'ksfo', ATL = CODE === 'katl';
/** Built from a survey (tools/flightline): its buildings, paint, signs and paving come as they really are. San Diego's are drawn by hand. */
export const SURVEYED = SFO || ATL;
interface Field { pavement: P2[][]; holes?: P2[][] }
export interface Shape { name: string; kind: string; p: [number, number][]; h?: string | null; top?: number }
const files = await {
  ksan: () => Promise.all([import('../../data/ksan/airfield.json', { with: { type: 'json' } }), import('../../data/ksan/terminals.json', { with: { type: 'json' } })]),
  ksfo: () => Promise.all([import('../../data/ksfo/airfield.json', { with: { type: 'json' } }), import('../../data/ksfo/terminals.json', { with: { type: 'json' } })]),
  katl: () => Promise.all([import('../../data/katl/airfield.json', { with: { type: 'json' } }), import('../../data/katl/terminals.json', { with: { type: 'json' } })]),
}[CODE]();
export const AIRFIELD = files[0].default as unknown as Field;
export const SHAPES = files[1].default as unknown as Shape[];
export const TERMINALS = SHAPES.filter((s) => s.kind === 'terminal');
/** Every outline of the paving, the grass inside it included: fill them by the even-odd rule. */
export const RINGS: readonly P2[][] = [...AIRFIELD.pavement, ...(AIRFIELD.holes ?? [])];

/** Folder of the ground's pictures and the town, under public/. */
export const WORLD = { ksan: 'world', ksfo: 'world-sfo', katl: 'world-atl' }[CODE];
type Rect = readonly [number, number, number, number];
type Pictures = Readonly<Record<'near' | 'mid' | 'far' | 'field', Rect>>;
/** x, z, width, height of each picture; as in tools/areas.py. */
export const PICTURES: Pictures = ({
  ksan: { near: [-1130, -1280, 5120, 2560], mid: [-6760, -6144, 16384, 12288], far: [-29290, -30720, 61440, 61440], field: [-260, -640, 3360, 1320] },
  ksfo: { near: [-700, -1480, 5120, 3840], mid: [-6392, -5744, 16384, 12288], far: [-28920, -30320, 61440, 61440], field: [-340, -1120, 4060, 3040] },
  katl: { near: [-1100, -1000, 5120, 3840], mid: [-6692, -5144, 16384, 12288], far: [-29220, -29720, 61440, 61440], field: [-940, -640, 4160, 3040] },
} satisfies Record<typeof CODE, Pictures>)[CODE];
/** The tower: its foot, and the eyes of whoever sits in the cab. */
export const TOWER = { ksan: { x: 1497, y: 47, z: -358 }, ksfo: { x: 1411.5, y: 65.2, z: 866 }, katl: { x: 1604, y: 97, z: 862 } }[CODE];
/** The middle of the field. */
export const MIDDLE: P2 = ({ ksan: [1400, 0], ksfo: [1700, 450], katl: [1500, 420] } satisfies Record<typeof CODE, P2>)[CODE];
export const LATITUDE = { ksan: 32.7338, ksfo: 37.6188, katl: 33.637 }[CODE];
