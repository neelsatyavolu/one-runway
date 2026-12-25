// Which airport this page is about, and its data. One is loaded at a time: changing airports reloads the page.
export type Code = 'ksan' | 'ksfo' | 'katl';
interface Env { location?: { search: string }; localStorage?: { getItem(key: string): string | null }; process?: { env?: Record<string, string | undefined> } }
const env = globalThis as Env;
/** Where the choice is kept; index.html reads it too. */
export const KEPT = 'one-runway:airport';
const last = (): string | null => { try { return env.localStorage?.getItem(KEPT) ?? null; } catch { return null; } };
const asked = new URLSearchParams(env.location?.search ?? '').get('airport') ?? env.process?.env?.AIRPORT ?? (env.location ? last() : null) ?? '';
export const CODE: Code = /^k?sfo$/i.test(asked) ? 'ksfo' : /^k?atl$/i.test(asked) ? 'katl' : 'ksan';

const DATA: Readonly<Record<Code, () => Promise<readonly { default: unknown }[]>>> = {
  ksan: () => Promise.all([import('../../data/ksan/network.json', { with: { type: 'json' } }), import('../../data/ksan/timetable.json', { with: { type: 'json' } }), import('../../data/ksan/extras.json', { with: { type: 'json' } }), import('../../data/ksan/arrivals.json', { with: { type: 'json' } })]),
  ksfo: () => Promise.all([import('../../data/ksfo/network.json', { with: { type: 'json' } }), import('../../data/ksfo/timetable.json', { with: { type: 'json' } }), import('../../data/ksfo/extras.json', { with: { type: 'json' } }), import('../../data/ksfo/arrivals.json', { with: { type: 'json' } })]),
  katl: () => Promise.all([import('../../data/katl/network.json', { with: { type: 'json' } }), import('../../data/katl/timetable.json', { with: { type: 'json' } }), import('../../data/katl/extras.json', { with: { type: 'json' } }), import('../../data/katl/arrivals.json', { with: { type: 'json' } })]),
};
/** The airport, its real flights, made-up ones for quiet spells (tools/extra_flights.py), and the ways in (tools/build_arrivals.py). */
export const [network, timetable, extras, arrivals] = (await DATA[CODE]()).map((m) => m.default) as [unknown, { flights: unknown; gates: unknown }, { flights: unknown }, { ways: unknown; cities: unknown }];

export interface Airport { code: Code; city: string; name: string; field: string; line: string }
export const AIRPORTS: readonly Airport[] = [
  { code: 'ksan', city: 'San Diego', name: 'San Diego International Airport', field: 'One runway', line: 'San Diego has one runway and a plane every ninety seconds.' },
  { code: 'ksfo', city: 'San Francisco', name: 'San Francisco International Airport', field: 'Four runways', line: 'San Francisco has four runways, and they cross. Arrivals come in over the bay in pairs, departures go between them.' },
  { code: 'katl', city: 'Atlanta', name: 'Hartsfield-Jackson Atlanta International Airport', field: 'Busiest of all', line: 'Atlanta is the busiest airport in the world, and its north side is yours: one runway for landings, one for takeoffs, and an assistant on the ground.' },
];
export const AIRPORT = AIRPORTS.find((a) => a.code === CODE)!;
