// Which airport this page is about, and its data. One is loaded at a time: changing airports reloads the page.
export type Code = 'ksan' | 'ksfo';
interface Env { location?: { search: string }; process?: { env?: Record<string, string | undefined> } }
const env = globalThis as Env;
const asked = new URLSearchParams(env.location?.search ?? '').get('airport') ?? env.process?.env?.AIRPORT ?? '';
export const CODE: Code = /^k?sfo$/i.test(asked) ? 'ksfo' : 'ksan';

export const [network, timetable] = (CODE === 'ksfo'
  ? await Promise.all([import('../../data/ksfo/network.json', { with: { type: 'json' } }), import('../../data/ksfo/timetable.json', { with: { type: 'json' } })])
  : await Promise.all([import('../../data/ksan/network.json', { with: { type: 'json' } }), import('../../data/ksan/timetable.json', { with: { type: 'json' } })])
).map((m) => m.default as unknown) as [unknown, { flights: unknown; gates: unknown }];
