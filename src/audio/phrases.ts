// What is said on the radio, cut into the recorded pieces it is played from (tools/voices.mjs records them).
// A plane's callsign is one take, and so is every whole phrase; only gates and taxiways are put in between.
import { CODE } from '../sim/airport.ts';
import { CONNECTORS, EDGES, FLOWS, NODES, STANDS, called } from '../sim/network.ts';
import { MINUTES } from '../sim/requests.ts';
import { EXTRAS, FLIGHTS, UNLISTED_IDS } from '../sim/traffic.ts';

const HUB = CODE !== 'ksan';
export type Side = 'tower' | 'pilot' | 'ground';
export const TOWER = 'af_heart', ASSISTANT = 'af_sarah';
/** Kokoro voices for the pilots. */
export const PILOTS = ['am_michael', 'am_fenrir', 'af_bella', 'am_liam', 'am_eric', 'af_nova'] as const;
const BRITISH = 'bm_george';
export const BANKS: readonly { voice: string; side: Side }[] = [{ voice: TOWER, side: 'tower' }, ...[...PILOTS, BRITISH].map((voice) => ({ voice, side: 'pilot' as const })), ...(CODE === 'katl' ? [{ voice: ASSISTANT, side: 'ground' as const }] : [])];
/** Always the same voice for the same flight. */
export const pilotOf = (id: string): string => (/^(BAW|VIR)/.test(id) ? BRITISH : PILOTS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PILOTS.length]!);
export const CALLSIGNS: readonly string[] = [...new Set([...FLIGHTS.map((f) => f.id), ...EXTRAS.map((f) => f.id), ...Object.values(UNLISTED_IDS).flat()])];
const HEAVY = new Set(FLIGHTS.filter((f) => (HUB ? /^(a33\d|a35.|b77.|b78.|b76[34])$/ : /^(a332|a359|b772|b788|b789|b763)$/).test(f.type)).map((f) => f.id));
const SUPER = new Set(FLIGHTS.filter((f) => f.type === 'a388').map((f) => f.id));

const AIRLINE: Record<string, string> = { SWA: 'Southwest', ASA: 'Alaska', SKW: 'SkyWest', UAL: 'United', AAL: 'American', DAL: 'Delta', JBU: 'JetBlue', FFT: 'Frontier Flight', HAL: 'Hawaiian', BAW: 'Speedbird', DLH: 'Lufthansa', JAL: 'Japan Air', WJA: 'WestJet', ACA: 'Air Canada', FDX: 'FedEx', MXY: 'Moxy', EJA: 'ExecJet', SCX: 'Sun Country',
  ANA: 'All Nippon', CMP: 'Copa', AVA: 'Avianca', KAL: 'Korean Air', KLM: 'K L M', CCA: 'Air China', EVA: 'Eva', AMX: 'Aeromexico', FJI: 'Fiji', AFR: 'Air France', APZ: 'Air Premia', TZP: 'Zippy', TAP: 'Air Portugal', SAS: 'Scandinavian', VIR: 'Virgin', ENY: 'Envoy', JIA: 'Blue Streak', QTR: 'Qatari', RPA: 'Brickyard', CAL: 'Dynasty', AIC: 'Air India', EIN: 'Shamrock', QFA: 'Qantas', SWR: 'Swiss', THY: 'Turkish', HVN: 'Vietnam Airlines', SIA: 'Singapore', SJX: 'Starwalker', UAE: 'Emirates', PAL: 'Philippine', ANZ: 'New Zealand', FBU: 'French Bee', CPA: 'Cathay', CES: 'China Eastern', ELY: 'El Al', POE: 'Porter' };
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const LETTER: Record<string, string> = { A: 'alpha', B: 'bravo', C: 'charlie', D: 'delta', E: 'echo', F: 'foxtrot', G: 'golf', H: 'hotel', J: 'juliett', K: 'kilo', L: 'lima', M: 'mike', N: 'november', P: 'papa', Q: 'quebec', R: 'romeo', S: 'sierra', T: 'tango', V: 'victor', W: 'whiskey', X: 'x-ray', Y: 'yankee', Z: 'zulu' };
const pair = (n: number): string => (n < 20 ? ONES[n]! : TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : ''));
/** Numbers in groups of two, as airlines say them: 3465 is "thirty-four sixty-five", 209 "two oh nine". */
export function grouped(n: string): string {
  if (n.length < 3) return pair(Number(n));
  const front = Number(n.slice(0, -2)), back = n.slice(-2);
  if (back === '00') return front % 10 || front < 10 ? `${pair(front)} hundred` : `${pair(front / 10)} thousand`;
  return `${pair(front)} ${back[0] === '0' ? `oh ${ONES[Number(back[1])]}` : pair(Number(back))}`;
}
export const callsign = (id: string): string => `${AIRLINE[id.slice(0, 3)] ?? id.slice(0, 3)} ${grouped(id.slice(3))}${HEAVY.has(id) || id.startsWith('FDX') ? ' heavy' : SUPER.has(id) ? ' super' : ''}`;
const place = (n: string): string => { const lane = /^(\d)([A-Z])$/.exec(n); if (lane) return `${ONES[Number(lane[1])]} ${LETTER[lane[2]!]}`; const [, l, d] = /^([A-Z]?)(\d*)$/.exec(n) ?? []; return [l && LETTER[l], d && grouped(d)].filter(Boolean).join(' '); };

const WAYS = [...new Set([...EDGES.map((e) => e.via), ...Object.keys(CONNECTORS), ...Object.keys(NODES).map((k) => k.slice(2))].map(called))].filter((n) => (HUB ? /^([A-Z]\d{0,2}|\d[A-Z]?)$/.test(n) : /^[A-Z]\d{0,2}$/.test(n) && LETTER[n[0]!] && n[0] !== 'G' && n[0] !== 'K'));
const GATES = Object.keys(STANDS);
const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'], SIDE: Record<string, string> = { L: ' left', R: ' right' };
/** Runways as they are read out: two eight left; one right, without its zero, when there is a side to say. */
const ENDS: Readonly<Record<string, string>> = Object.fromEntries([...new Set(Object.values(FLOWS).flatMap((f) => [...f.arrive, ...f.depart]))].map((e) => [e, `${(SIDE[e[2]!] ? e.slice(0, 2).replace(/^0/, '') : e).split('').map((d) => DIGIT[Number(d)]).join(' ')}${SIDE[e[2]!] ?? ''}`]));
const END = new RegExp(`\\b(${Object.keys(ENDS).join('|')})\\b`, 'g');
const PHRASES: Record<Side, readonly string[]> = {
  ground: ['2', '3', '4', '5', '6', 'many'].map((n) => `${n} waiting to cross #`),
  tower: ['runway #, cleared to land', 'runway #, cleared for takeoff', 'runway #, cleared immediate takeoff', 'runway #, line up and wait', 'runway # at', 'cross runway #', 'taxi via', 'taxi to', 'taxi', 'via', 'exit at', 'reduce to final approach speed', 'resume normal speed', 'keep your speed up', 'extend your downwind', 'turn base now', 'vectors for spacing', 'make s-turns for spacing', 'turn in, direct to final', 'go around', 'expedite off the runway', 'hold position, cancel takeoff', 'cancel takeoff, line up and wait', 'hold position', 'continue', 'roger'],
  pilot: ['inbound runway #', 'runway #', 'cleared to land #', 'cleared for takeoff #', 'line up and wait #', 'rolling #', 'crossing #', 'pushing back', 'ready to taxi', 'going around', 'holding short', 'still ready at', 'still ready', 'ready', 'short final, confirm cleared to land', 'clear at', 'taxi to', 'taking', 'via', 'unable', 'too fast', 'unable immediate, we need a moment', 'unable, traffic is taking off', 'unable, traffic is in the way at', 'traffic is in', 'slowing', 'normal speed', 'keeping it up', 'extending', 'turning base', 'vectors for spacing', 'making s-turns', 'direct to final', 'expediting', 'holding position', 'holding', 'continuing', 'lining up and waiting', 'we have a sick passenger, request priority', 'minimum fuel', ...Object.values(MINUTES).map((n) => `our departure slot closes in ${n} minutes`), 'passengers with tight connections, request the short way in', 'thanks for the help', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `${n} mile final`)],
};
const filled = (side: Side): string[] => PHRASES[side].flatMap((p) => (p.includes('#') ? Object.keys(ENDS).map((e) => p.replace('#', e)) : [p]));
const said = (phrase: string): string => phrase.replace(END, (e) => ENDS[e]!).replace(/^\d+/, (n) => pair(Number(n)));
/** Everything one side has to have recorded: key to words. Keys ending in "." fall at the end, others lead on. */
export function bank(side: Side): Map<string, string> {
  const out = new Map<string, string>();
  const both = (key: string, words: string) => { out.set(key, / (at|via|to|short)$|^(via|taking)$/.test(words) ? words : `${words},`); out.set(`${key}.`, `${words}.`); };
  for (const p of filled(side)) both(p, said(p));
  if (side === 'ground') return out;
  for (const w of WAYS) both(w, place(w));
  for (const g of GATES) both(`gate ${g}`, `gate ${place(g)}`);
  return out;
}
const ORDER: Record<Side, readonly string[]> = { tower: filled('tower').sort((a, b) => b.length - a.length), pilot: filled('pilot').sort((a, b) => b.length - a.length), ground: filled('ground') };

export interface Piece { key: string; /** A callsign, from that flight's own file: first word of the tower, first or last of the pilot. */ flight?: string }
/** A line as the pieces to play one after another; null when something in it was never recorded. */
export function pieces(text: string, side: Side, plane: string): Piece[] | null {
  const out: Piece[] = []; let rest = text.replace(/\?/g, '').replace(/ready to cross$/, 'ready').trim();
  if (plane && rest.startsWith(plane)) { out.push({ key: side === 'tower' ? 'tower' : 'first', flight: plane }); rest = rest.slice(plane.length); }
  const last = !!plane && rest.endsWith(plane); if (last) rest = rest.slice(0, -plane.length);
  rest = rest.replace(/[A-Z]{3}\d+/g, 'traffic').replace(/^[,\s]+/, '').replace(/[,\s]+$/, '');
  while (rest) {
    const low = rest.toLowerCase(), p = ORDER[side].find((q) => low.startsWith(q.toLowerCase()) && !/^\w/.test(rest.slice(q.length)));
    const key = p ?? /^gate [A-Z]?\d+\b/i.exec(rest)?.[0].replace('Gate', 'gate') ?? /^([A-Z]\d{0,2}|\d[A-Z]?)\b/.exec(rest)?.[0]; if (!key) return null;
    rest = rest.slice(key.length).replace(/^[,\s]+/, ''); out.push({ key: rest || last ? key : `${key}.` });
  }
  if (last) out.push({ key: 'last', flight: plane });
  return out;
}
