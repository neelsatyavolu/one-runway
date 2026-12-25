// Title, pause and end-of-shift screens.
import type { Game } from '../game.ts';
import { HOUR, type OpenShift, SCENARIOS, SKY, type Scenario, TRAFFIC, openShift } from '../sim/scenario.ts';
import { AIRPORT, AIRPORTS, CODE, type Code, KEPT } from '../sim/airport.ts';
import { LINES } from '../sim/network.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode } from '../view.ts';
import { type Settings, best, help as helpNow, moves, settings } from '../store.ts';
import { HELP, type Help } from '../sim/assistant.ts';
import { HELPS } from './helps.ts';
import type { About } from '../saved.ts';
import { h } from './dom.ts';
import { career, grade, lamps, wanting } from './rank.ts';
import { INK, code } from './ribbon.ts';

const box = () => document.getElementById('screen')!;
export const clearScreen = (): void => box().replaceChildren();
const clock = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;

const ago = (at: number): string => { const m = Math.round((Date.now() - at) / 60000), d = Math.round(m / 1440); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : d === 1 ? 'yesterday' : `${d} days ago`; };

const credits = `Not affiliated with, or endorsed by, any airline, airport or the FAA. Names and liveries belong to their owners. Not for real-world navigation.`;

/** Another airport is another page: its ground and flights are loaded afresh. */
function move(to: Code): void { if (to === CODE) return; try { localStorage.setItem(KEPT, to); } catch { /* the address says it as well */ } location.assign(`?airport=${to.slice(1)}`); }
export function title(settings: Settings, change: (s: Partial<Settings>) => void, start: (s: Scenario) => void, saved: { about: About; go: () => void } | null, showCredits: () => void, slow = false): void {
  const panel = h('div.settings', { hidden: true }, ...settingRows(settings, change));
  const own = h('div.settings', { hidden: true }, ...ownRows(settings.open, (open) => { change({ open }); settings = { ...settings, open }; }), ...(saved ? [h('p.fine', {}, 'A new open shift takes the place of the one you saved.')] : []), h('button.cmd.main', { type: 'button', onclick: () => start(openShift(settings.open)) }, 'Start'));
  const fresh = !saved && !SCENARIOS.some((s) => best(s.id)), row = (s: Scenario) => h(fresh && s.id === 'first-light' ? 'button.shift.begin' : 'button.shift', { type: 'button', onclick: s.id === 'open-shift' ? () => { own.hidden = !own.hidden; if (!own.hidden) own.scrollIntoView({ block: 'nearest' }); } : () => start(s) }, h('b', {}, s.name), h('span', {}, s.minutes < 100 ? `${s.line}. ${s.minutes}\u00a0min or more` : s.line), h('span.best.code', {}, fresh && s.id === 'first-light' ? 'Start here' : s.id !== 'open-shift' && best(s.id) ? String(best(s.id)) : '', s.id !== 'open-shift' && best(s.id) ? lamps(best(s.id), s.target) : null));
  const order = (s: Scenario) => (s.id === 'first-light' ? 0 : s.id === 'open-shift' ? 1 : 2); // the endless one straight after the lesson
  box().replaceChildren(h('div.title', {},
    h('div', {}, h('h1', {}, 'Hold', h('br'), 'Short'),
      h('p.lead', {}, `${AIRPORT.line} ${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} a plane, tell it what to do, and keep the ${LINES.length > 1 ? 'runways' : 'runway'} clear.`),
      ...(slow ? [h('p.fine.slow', {}, 'Your browser is drawing without your graphics card, so you get the airport as a flat map. For 3D, turn on graphics (hardware) acceleration in the browser’s settings and restart it.')] : []),
      h('p.fine', {}, credits, ' ', h('button.link', { type: 'button', onclick: showCredits }, 'Credits and licences'))),
    h('div.shifts', {}, h('div.places', { role: 'group', 'aria-label': 'Airport' }, ...AIRPORTS.map((a) => h('button', { type: 'button', 'aria-pressed': String(a.code === CODE), onclick: () => move(a.code) }, h('b', {}, a.city), h('span', {}, a.field)))), h('h2', {}, 'Choose a shift'), ...(moves() ? [h('p.fine.career', {}, career(moves()))] : []),
      ...(saved ? [h('button.shift.begin', { type: 'button', onclick: saved.go }, h('b', {}, 'Continue'), h('span', {}, `Your open shift at ${clock(saved.about.clock)}, saved ${ago(saved.about.at)}`), h('span.best.code', {}, String(Math.round(saved.about.score))))] : []),
      ...[...SCENARIOS].sort((a, b) => order(a) - order(b)).flatMap((s) => (s.id === 'open-shift' ? [row(s), own] : [row(s)])),
      h('button.shift', { type: 'button', onclick: () => { panel.hidden = !panel.hidden; } }, h('b', {}, 'Settings')), panel)));
}
/** What an open shift is made of. The best score belongs to the traffic, so it changes with it. */
function ownRows(now: OpenShift, change: (o: OpenShift) => void): HTMLElement[] {
  let o = now; const top = h('span.code', {}), show = () => { const n = best(openShift(o).slot!); top.textContent = n ? String(n) : 'none yet'; };
  const pick = <K extends keyof OpenShift>(name: string, key: K, all: Record<OpenShift[K], { name: string }>) => h('label', {}, name, h('select', { onchange: (e: Event) => { o = { ...o, [key]: (e.target as HTMLSelectElement).value }; change(o); show(); } }, ...(Object.keys(all) as OpenShift[K][]).map((k) => h('option', { value: k, selected: k === o[key] }, all[k].name))));
  show(); return [pick('Traffic', 'traffic', TRAFFIC), pick('Sky', 'sky', SKY), pick('Time of day', 'hour', HOUR), h('label', {}, 'Your best with this traffic', top), h('p.fine', {}, 'As scheduled flies a real day, with a few made-up flights where it goes quiet. It never ends by itself: play through the day, the night and the next morning. It is saved as you go, so you can stop and continue another day.')];
}
function settingRows(s: Settings, change: (s: Partial<Settings>) => void): HTMLElement[] {
  const slider = (name: string, key: 'volume' | 'voice' | 'music') => h('label', {}, name, h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(s[key]), oninput: (e: Event) => change({ [key]: Number((e.target as HTMLInputElement).value) }) }));
  const quality = h('select', { onchange: (e: Event) => change({ quality: (e.target as HTMLSelectElement).value as Settings['quality'] }) }, ...(['auto', 'high', 'medium', 'low'] as const).map((q) => h('option', { value: q, selected: q === s.quality }, q[0]!.toUpperCase() + q.slice(1))));
  const frames = h('select', { onchange: (e: Event) => change({ free: (e.target as HTMLSelectElement).value === 'free' }) }, h('option', { value: 'cool', selected: !s.free }, 'Up to 60 a second'), h('option', { value: 'free', selected: s.free }, 'As many as the screen shows'));
  const help = h('select', { onchange: (e: Event) => change({ help: { ...settings().help, [CODE]: (e.target as HTMLSelectElement).value as Help } }) }, ...HELP.map((l) => h('option', { value: l, selected: l === helpNow() }, HELPS[l].name)));
  return [slider('Sound', 'volume'), slider('Radio voices', 'voice'), slider('Music', 'music'), h('label', {}, 'Graphics', quality), h('p.fine', {}, 'A new choice for graphics shows in full the next time you open the game.'), h('label', {}, 'Frames', frames), h('p.fine', {}, 'More than 60 looks a little smoother on a fast screen, and makes the computer warmer.'), h('label', {}, 'Assistant', help), h('p.fine', {}, 'The assistant sends planes to their gates and to the runway, and can bring in the landings too. Crossings and takeoffs stay yours.')];
}

export function paused(settings: Settings, change: (s: Partial<Settings>) => void, resume: () => void, restart: () => void, leave: () => void, putAway: (() => void) | null): void {
  const keys: [string, string][] = matchMedia('(pointer: coarse) and (hover: none)').matches ? [['Drag', 'Move over the airport'], ['Two fingers', 'Slide to turn and tilt, pinch to zoom'], ['Tap', 'Choose a plane'], ['Double tap', 'Fly there'], ['In the tower', 'Drag to look around, pinch to zoom']] : [['Drag', 'Move over the airport'], ['Two fingers', 'Slide to turn and tilt, pinch to zoom'], ['Right-drag', 'Turn and tilt, with a mouse'], ['Wheel', 'Zoom to the pointer'], ['Double-click', 'Fly there'], ['In the tower', 'Drag to look around, wheel to zoom'], ['W A S D', 'Move. Q E turn, R F zoom, Shift is faster'], ['O T Y U G M C', CODE === 'ksfo' ? 'Airport, tower, terminals 1 and 3, runway, map, follow. I is International' : 'Airport, tower, terminals 1 and 2, runway, map, follow'], ['Shift 1 to 3', 'Your own views'], ['N', 'Next plane waiting on you'], ['Tab', 'Next plane'], ['F6', 'Step into the buttons, Escape to leave'], ['1 to 9', 'Commands, as shown on the card'], ['B', 'Minimaps'], ['L', 'Runway strip'], ['H', 'Hide tags'], [', and .', 'Slower, faster'], ['Space', 'Pause'], ['Esc', 'Close or deselect']];
  const b = h('button.cmd.main', { type: 'button', onclick: resume }, 'Resume');
  box().replaceChildren(h('div.paused', {}, h('div.sheet', { role: 'dialog', 'aria-label': 'Paused' }, h('h2', {}, 'Paused'), h('p.kept', {}, putAway ? 'Your shift is saved. Close the page if you like, and continue it another day.' : 'Nothing moves until you are back.'),
    h('ul.moments', {}, ...keys.map(([k, t]) => h('li', {}, h('span.code', {}, k), t))),
    h('div.settings', {}, ...settingRows(settings, change)), h('div.row', { style: 'margin-top:16px' }, b, putAway ? h('button.cmd', { type: 'button', onclick: putAway }, 'Save and leave') : null, h('button.cmd', { type: 'button', onclick: restart }, 'Restart shift'), h('button.cmd', { type: 'button', onclick: leave }, 'End shift')))));
  b.focus({ preventScroll: true });
}

/** Some private windows keep nothing. */
export function notKept(): void { const p = document.querySelector('.paused .kept'); if (p) p.textContent = 'This browser would not save the shift, so it ends when you close the page.'; }

export function results(game: Game, record: boolean, on: () => void, again: () => void, leave: () => void, replay: ((at: number) => void) | null): void {
  const w = game.world, s = w.stats, crash = w.over === 'crash';
  const moved = s.landed + s.departed, hour = (moved / Math.max(1, w.time - w.opened)) * 3600;
  const fig = (name: string, value: string, big = false) => h('div', { className: big ? 'big' : '' }, h('dt', {}, name), h('dd.code', {}, value));
  const endless = !Number.isFinite(w.scenario.minutes), headline = crash ? 'Two planes met' : w.over === 'relieved' ? 'Three close calls' : endless ? 'Shift over' : w.score >= w.scenario.target * 1.3 ? 'A clean, busy shift' : w.score >= w.scenario.target ? 'Good shift' : 'Shift over';
  const text = crash ? `${w.crash!.planes.join(' and ')} touched. ${w.events.at(-1)!.at > 0 ? `It happened at ${clock(w.clock)}.` : ''}` : `${w.over === 'relieved' ? `The third close call ended it after ${Math.round((w.time - w.opened) / 60)} min. ` : ''}${w.scenario.name}, ${clock(w.scenario.start)} to ${clock(w.clock)}. ${endless && w.over === 'done' ? '' : w.score >= w.scenario.target ? (w.over === 'relieved' ? 'Still a good shift.' : '') : `${w.scenario.target} points makes a good shift.`}`, more = wanting(w.score, w.scenario.target);
  const notable = w.events.filter((e) => e.points <= -50 || e.kind === 'gap' || e.kind === 'request' && e.points > 0).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 12).sort((a, b) => a.at - b.at);
  const first = h('button.cmd.main', { type: 'button', onclick: on }, 'Keep playing');
  box().replaceChildren(h('div.results', {}, h('div.sheet', { role: 'dialog', 'aria-label': 'Shift results' }, h('h2', {}, headline), h('p', {}, text),
    h('p.graded', {}, ...(crash || endless ? [] : [lamps(w.score, w.scenario.target), h('span', {}, more === null ? 'All three lamps. ' : `${more} more points ${grade(w.score, w.scenario.target) ? 'light the next lamp' : 'light the first lamp'}. `)]), career(moves())),
    h('dl.figures', {}, fig(record ? 'Score, your best' : 'Score', String(Math.round(w.score)), true), fig('Landed', String(s.landed)), fig('Departed', String(s.departed)), fig('Per hour', hour.toFixed(0)), fig('Go-arounds', String(s.goarounds)), fig('Conflicts', String(s.conflicts)), fig('Lost to waiting', String(-w.events.reduce((n, e) => n + (e.kind === 'late' ? e.points : 0), 0))), fig('Requests met', w.requests.asked ? `${w.requests.met} of ${w.requests.asked}` : 'None'), fig('Clean run', String(w.requests.longest)), fig('Tightest gap', Number.isFinite(s.bestGap) ? `${Math.round(s.bestGap)} s` : 'none')),
    h('div.long', { tabIndex: 0, 'aria-label': 'The whole shift on the runway' }, unrolled(w, replay)),
    replay ? h('p.tip', {}, `Red marks cost points, green ones earned a bonus. ${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} the strip, or a moment below, to watch it again.`) : null,
    h('ul.moments', {}, ...notable.map((e) => h('li', {}, h('span.code', {}, clock(w.scenario.start + e.at - w.opened)), replay ? h('button', { type: 'button', title: 'Watch it again', onclick: () => replay(e.at - 12) }, e.text) : e.text, h('span.code', { className: e.points < 0 ? 'code minus' : 'code plus' }, e.points > 0 ? `+${e.points}` : String(e.points))))),
    h('div.row', {}, first, h('button.cmd', { type: 'button', onclick: again }, 'Start over'), replay ? h('button.cmd', { type: 'button', onclick: () => replay(w.opened) }, 'Watch the shift') : null, h('button.cmd', { type: 'button', onclick: leave }, 'Back to shifts')))));
  first.focus({ preventScroll: true });
}

/** The room for it on the results sheet, so a normal shift shows whole. */
const strip = () => Math.min(856, window.innerWidth - (window.innerWidth < 720 ? 64 : 96));
/** The whole shift's ribbon, one long strip of asphalt. */
function unrolled(w: World, replay: ((at: number) => void) | null): HTMLCanvasElement {
  const canvas = h('canvas'), span = Math.max(60, w.time - w.opened), px = Math.max(strip() / span, 0.09), from = w.opened, width = Math.min(12000, span * px), lanes = LINES.length > 1 ? LINES.map((l) => l.id) : [], deep = lanes.length ? lanes.length * 19 : 56, height = deep + 36, d = 2;
  canvas.width = width * d; canvas.height = height * d; canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
  const c = canvas.getContext('2d')!; c.scale(d, d);
  c.fillStyle = INK.asphalt; c.fillRect(0, 18, width, deep);
  c.fillStyle = '#eef2ea2e'; for (let x = 0; x < width; x += 26) for (const y of lanes.length ? lanes.map((_, i) => 27 + i * 19) : [45]) c.fillRect(x, y, 14, 2);
  c.font = code(12, 500); c.fillStyle = INK.soft;
  const step = [120, 300, 600, 1200].find((n) => n * px > 56) ?? 1800;
  for (let t = Math.ceil(w.scenario.start / step) * step - w.scenario.start; t * px < width - 40; t += step) c.fillText(clock(w.scenario.start + t), t * px, 12);
  for (const u of w.uses) { c.fillStyle = u.kind === 'land' ? INK.arrival : u.kind === 'depart' ? INK.departure : INK.soft; c.fillRect((u.from - from) * px, lanes.length ? 20 + lanes.indexOf(u.line) * 19 : u.kind === 'land' ? 23 : 48, Math.max(3, ((u.to ?? w.time) - u.from) * px), lanes.length ? 16 : 21); }
  for (const e of w.events) if (e.points < 0 || e.kind === 'gap') { c.fillStyle = e.points < 0 ? INK.conflict : INK.clear; c.beginPath(); const x = (e.at - from) * px; c.moveTo(x, deep + 20); c.lineTo(x - 5, deep + 31); c.lineTo(x + 5, deep + 31); c.fill(); }
  if (replay) { canvas.style.cursor = 'pointer'; canvas.title = 'Click to watch that moment again'; canvas.onclick = (e) => replay(from + Math.max(0, e.offsetX / px - 12)); }
  return canvas;
}

export function sheet(name: string, body: string, close: () => void): void {
  const b = h('button.cmd.main', { type: 'button', onclick: close }, 'Close');
  box().append(h('div.paused', {}, h('div.sheet', { role: 'dialog', 'aria-label': name }, h('h2', {}, name), h('pre', {}, body), h('div.row', {}, b))));
  b.focus({ preventScroll: true });
}
export function loading(done: number, what: string): void {
  let e = document.querySelector<HTMLElement>('.loading');
  if (!e) { e = h('div.loading', {}, h('span'), h('i')); box().append(e); }
  e.firstChild!.textContent = what; e.style.setProperty('--done', `${Math.round(done * 100)}%`);
}

interface Playing { at: number; speed: number; paused: boolean; readonly done: boolean }
let line: { clock: HTMLElement; start: number; play: HTMLButtonElement } | null = null;
/** Controls under a replayed moment. */
export function replayBar(r: Playing, w: World, plane: string | null, camera: (m: CameraMode, id: string | null) => void, back: () => void): void {
  const time = h('span.clock.code'), play = h('button.cmd', { type: 'button', onclick: () => { r.paused = !r.paused; } }, 'Pause');
  const b = (name: string, act: () => void) => h('button.cmd', { type: 'button', onclick: act }, name);
  const quick = b('Half speed', () => { r.speed = r.speed === 1 ? 0.5 : 1; quick.setAttribute('aria-pressed', String(r.speed !== 1)); });
  box().replaceChildren(h('div.replay', { role: 'toolbar', 'aria-label': 'Replay' }, time, play, b('Back 10 s', () => { r.at -= 10; }), b('On 10 s', () => { r.at += 10; }), quick, h('span.grow'),
    b('Tower', () => camera('tower', null)), b('Map', () => camera('overhead', null)), plane ? b(`Follow ${plane}`, () => camera('follow', plane)) : null, h('button.cmd.main', { type: 'button', onclick: back }, 'Back to results')));
  line = { clock: time, start: w.scenario.start - w.opened, play };
}
export function replayTick(r: Playing): void {
  if (!line) return; const s = Math.floor(line.start + r.at) % 86400;
  line.clock.textContent = `${clock(s)}:${String(s % 60).padStart(2, '0')}`; line.play.textContent = r.paused ? 'Play' : 'Pause';
}
