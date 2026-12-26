import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource-variable/martian-mono/wdth.css';
import './ui/style.css';
import { Game } from './game.ts';
import { CODE } from './sim/airport.ts';
import { Autopilot } from './sim/autopilot.ts';
import { STEP, type World } from './sim/world.ts';
import { MapView } from './render/map2d.ts';
import { SCENARIOS, type Scenario, scenarioOf } from './sim/scenario.ts';
import * as store from './store.ts';
import * as saved from './saved.ts';
import { choose, settling } from './ui/choose.ts';
import { taxiwayAt } from './ui/point.ts';
import { Hud } from './ui/hud.ts';
import { placeFor } from './ui/viewbar.ts';
import * as screens from './ui/screens.ts';
import type { View } from './view.ts';
import { Sound } from './audio/sound.ts';
import { Replay } from './replay.ts';
import { Beat } from './beat.ts';
import { Coach } from './ui/coach.ts';
import { LESSONS } from './ui/lessons.ts';
import { CREDITS } from './ui/credits.ts';
import { fitNow } from './sim/forecast.ts';
import { hasCard, isLight } from './render/card.ts';
import { Airport } from './render/scene.ts';

const stage = document.getElementById('stage')!;
const query = new URLSearchParams(location.search);
let view: View; // not there yet while the airport loads
let game: Game, hud: Hud, playing: Scenario, ended = false, best = false, coach: Coach | null = null, replay: Replay | null = null;
const sound = new Sound();
const change = (s: Partial<store.Settings>) => { const now = store.change(s); sound.set(now.volume, now.voice, now.music); if (s.help && game) game.assistant.help = store.help(); if (s.quality && view instanceof Airport) view.setQuality(now.quality); beat.free = now.free; return now; };
const beat = new Beat();
{ const s = store.settings(); sound.set(s.volume, s.voice, s.music); beat.free = s.free; }
for (const e of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'keydown', 'keyup', 'touchmove', 'resize', 'focus']) addEventListener(e, () => beat.wake(performance.now()), { passive: true, capture: true });
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.wake());
const soundSoon = () => setTimeout(() => { sound.open(); sound.fetch(); }, 1500); // while the title is up

const helped = (s: Scenario, demo: boolean): Scenario => ({ ...s, assist: s.assist || demo });
const DEMO_SEED = 7;
function begin(scenario: Scenario, demo = false, from?: World): void {
  playing = scenario; // as chosen, before the settings are applied
  const seed = Number(query.get('seed')) || (demo ? DEMO_SEED : scenario.id === 'open-shift' ? Math.floor(Math.random() * 1e6) : scenario.seed);
  if (from) from.scenario = { ...from.scenario, assist: false };
  game = new Game(helped(scenario, demo), demo, seed, from, store.help()); savedAt = performance.now();
  ended = false; reach(true); document.body.classList.remove('ended');
  hud = new Hud(game, view, { pause, sound: () => sound.toggle(), muted: sound.muted });
  view.setRoutes(null, []);
  game.onReply = (r) => sound.click(r.ok);
  coach = null; replay = null; document.body.classList.remove('replaying');
  if (view instanceof Airport) view.cameras.idle = demo;
  if (demo) return;
  view.setCamera('field');
  screens.clearScreen();
  if (scenario.id in LESSONS && (!query.has('test') || query.has('teach'))) coach = new Coach(game, view, () => { coach = null; });
}
/** Every so often, and whenever the player stops, the open shift is put away as it stands. */
const SAVE_EVERY = 60_000;
let savedAt = 0;
const save = (): Promise<boolean> => { savedAt = performance.now(); return game && !game.demo && !ended ? saved.keep(game.world) : Promise.resolve(false); };
/** Goes on with the saved shift: the very same moment, or the same hour and score when the airport has been redrawn since. */
async function goOn(a: saved.About): Promise<void> {
  const w = await saved.wake(a);
  if (w) { begin(a.scenario, false, w); return; }
  begin({ ...a.scenario, start: a.clock }); Object.assign(game.world, { score: a.score, stats: { ...game.world.stats, ...a.stats } });
}
/** Behind the title: gates just after sunset. */
const TITLE_VIEW = CODE === 'katl' ? { x: 720, y: 5, z: 640, far: 330, yaw: -0.75, tilt: 0.24, fov: 42 } : { x: 1490, y: 5, z: 232, far: 190, yaw: 2.74, tilt: 0.25, fov: 42 };
function title(): void {
  behind(); menu();
}
const evening = (): Scenario => ({ ...SCENARIOS[1]!, start: 18.4 * 3600, minutes: 1e6 });
function behind(): void { begin(evening(), true); view.recall?.(TITLE_VIEW); }
/** The menu can be read, and a shift chosen, before the airport is there. */
let wanted: (() => void | Promise<void>) | null = null, progress: [number, string] = [0, 'Opening the tower'];
function menu(): void {
  const soon = (go: () => void | Promise<void>) => { if (view) { void go(); return; } wanted = go; screens.clearScreen(); screens.loading(...progress); }, kept = saved.about();
  screens.title(store.settings(), change, (s) => soon(() => begin(s)), kept && { about: kept, go: () => soon(() => goOn(kept)) }, () => screens.sheet('Credits and licences', CREDITS, () => (view ? title() : menu())), noCard);
}
/** While a sheet is up, the keyboard stays out of the controls behind it. */
function reach(on: boolean): void { for (const id of ['hud', 'labels']) { const e = document.getElementById(id); if (e) e.inert = !on; } }
function pause(): void {
  if (game.demo || ended) return;
  game.paused = !game.paused; reach(!game.paused);
  if (!game.paused) { screens.clearScreen(); return; }
  sound.hush();
  screens.paused(store.settings(), change, pause, () => begin(playing), Number.isFinite(game.world.scenario.minutes) ? title : () => { game.paused = false; game.world.over = 'done'; finish(); }, saved.keeps(game.world) ? () => { void save().then((ok) => { if (ok) title(); else screens.notKept(); }); } : null);
  if (saved.keeps(game.world)) void save().then((ok) => { if (!ok) screens.notKept(); });
}
function finish(): void {
  if (game.world.over === 'done' && game.world.scenario.id === 'open-shift') void saved.forget();
  ended = true; reach(false); document.body.classList.add('ended');
  best = !game.world.scenario.extended && store.record(game.world.scenario.slot ?? game.world.scenario.id, game.world.score);
  results(best);
}
/** Plays on from where the shift ended. */
function keepOn(): void { game.world.keepOn(); game.paused = false; ended = false; reach(true); document.body.classList.remove('ended'); screens.clearScreen(); }
const results = (record: boolean) => screens.results(game, record, keepOn, () => begin(playing), title, game.tape.to > game.tape.from + 5 ? watch : null);
function watch(at: number): void {
  const r = replay = new Replay(game, game.tape, at);
  document.body.classList.add('replaying'); view.setRoutes(null, []);
  const near = game.world.events.filter((e) => e.planes.length && Math.abs(e.at - at - 12) < 30).sort((a, b) => Math.abs(a.at - at - 12) - Math.abs(b.at - at - 12))[0];
  view.setCamera('tower');
  screens.replayBar(r, game.world, near ? near.planes[0]! : null, (m, id) => view.setCamera(m, id), () => { replay = null; document.body.classList.remove('replaying'); results(best); });
}

addEventListener('keydown', (e) => {
  // the music plays on the title and in the pause sheet too, where there may be no button for it
  if ((e.key === 'v' || e.key === 'V') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { const b = document.querySelector<HTMLButtonElement>('.sound'); if (b) b.click(); else sound.toggle(); return; }
  if (!game || game.demo || ended || e.metaKey || e.ctrlKey || e.altKey) return;
  // held down, Space would pause and at once press Resume
  if (e.key === ' ' && e.repeat) { e.preventDefault(); return; }
  // in the pause sheet, Space presses whatever has the focus
  if (e.key === ' ' && game.paused && (e.target as Element).closest?.('.paused')) return;
  if (hud.roam(e)) return;
  if (e.key === ' ') { e.preventDefault(); pause(); return; }
  if (game.paused) { if (e.key === 'Escape') pause(); return; }
  if (game.menu && e.key.startsWith('Arrow') && hud.key(e)) { e.preventDefault(); return; }
  if (view instanceof Airport && view.cameras.key(e.code, true, e.shiftKey)) { e.preventDefault(); return; }
  const mode = e.shiftKey ? null : placeFor(e.key);
  if (mode === 'follow' && !game.selected && view.following) { view.release?.(); return; }
  if (mode) { view.setCamera(mode, game.selected); return; }
  if (hud.key(e)) e.preventDefault();
});
addEventListener('keyup', (e) => { if (view instanceof Airport) view.cameras.key(e.code, false, e.shiftKey); });
stage.addEventListener('pointermove', (e) => {
  if (!game || game.demo || e.buttons || e.pointerType === 'touch') return;
  const way = taxiwayAt(game, view, e.clientX, e.clientY, false), id = way === null ? view.pick(e.clientX, e.clientY) : null; game.point(way); hud.tags.hover = id; stage.style.cursor = id || way !== null ? 'pointer' : '';
});
stage.addEventListener('pointerleave', () => { if (hud) hud.tags.hover = null; game?.point(null); });
let down: [number, number] = [0, 0], several = false, onStage = false; const touching = new Set<number>();
addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; touching.add(e.pointerId); several = touching.size > 1; onStage = stage.contains(e.target as Node); }, true);
for (const e of ['pointerup', 'pointercancel'] as const) addEventListener(e, (p) => { touching.delete(p.pointerId); });
// a drag that starts and ends on a name tag is a drag, not a choice
document.getElementById('labels')!.addEventListener('click', (e) => { if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) e.stopPropagation(); }, true);
stage.addEventListener('pointerup', (e) => {
  // the end of a drag, a pinch, a right-click or a press that began on a card is no choice
  if (!game || game.demo || e.button !== 0 || several || !onStage || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const way = settling() ? null : taxiwayAt(game, view, e.clientX, e.clientY, e.pointerType === 'touch'); if (way !== null) { game.by(way); return; }
  const id = view.pick(e.clientX, e.clientY); if (!id && settling()) return;
  if (id) choose(game, id); else if (game.menu) game.menu = null; else { game.select(null); view.release?.(); }
});
stage.addEventListener('dblclick', (e) => {
  if (!game || game.demo || (ended && !replay) || settling() || game.menu) return;
  const id = view.pick(e.clientX, e.clientY);
  if (!id) view.goTo(e.clientX, e.clientY); else if (replay) view.setCamera('follow', id);
});
addEventListener('resize', () => view?.resize());
document.addEventListener('visibilitychange', () => sound.seen(!document.hidden));
document.addEventListener('visibilitychange', () => { if (game && document.hidden && !game.paused && !game.demo && !ended && !query.has('test')) pause(); });

let last = performance.now(), heard = 0;
function frame(now: number): void {
  requestAnimationFrame(frame); // first, so one bad frame cannot stop the game
  const still = !replay && (game.paused || (ended && !!game.world.over)) && !!view.settled;
  if (!beat.due(now, view.brisk ?? Infinity, still)) return;
  const dt = Math.max(0, now - last) / 1000; last = now; // a frame can have begun before the clock was first read
  if (replay) { replay.tick(dt); view.draw(replay, dt); screens.replayTick(replay); }
  else { game.tick(dt); view.draw(game, dt); hud.draw(now); coach?.draw(); }
  heard += dt; if (heard > 0.025) { sound.update((replay ?? game).world, view.ear, heard, replay ? replay.paused || replay.done : game.paused || ended); heard = 0; } // some thirty times a second is often enough for ears
  if (game.world.over && !ended && !game.demo) finish();
  if (now - savedAt > SAVE_EVERY && !game.paused) void save();
}
let noCard = false;
/** The graphics card was taken away: the page begins again, and the shift goes on from the same moment. */
let going = false;
function startOver(): void {
  if (going) return; going = true; const live = game && !game.demo && !ended ? game.world : null;
  const seen = document.hidden ? new Promise<void>((yes) => document.addEventListener('visibilitychange', () => yes(), { once: true })) : Promise.resolve();
  void saved.aside(live, !!live && game.paused).then(() => seen).then(() => location.reload());
}
async function open(): Promise<void> {
  const asked = query.get('shift');
  const back = await saved.fromAside(), gentle = back && back.times > 1 ? 'low' : null; // lost twice running: ask less of it
  const q = gentle ?? query.get('quality') ?? store.settings().quality;
  noCard = !hasCard(); if (query.has('flat') || (q === 'auto' && noCard)) view = new MapView(stage);
  else {
    const tell = (done: number, what: string) => { progress = [done, what]; if (wanted || asked || back) screens.loading(done, what); };
    if (asked || back) tell(...progress); else menu();
    stage.style.opacity = '0'; const demo = asked || back ? null : Game.ahead(helped(evening(), true), DEMO_SEED);
    try { const coming = Airport.create(stage, q !== 'auto' ? (q as 'high') : isLight() || store.isSlow() ? 'low' : 'high', tell); setTimeout(() => sound.open(), 60); view = await coming; (view as Airport).setQuality(q as 'auto'); (view as Airport).onSlow = () => store.struggled(); (view as Airport).renderer.domElement.addEventListener('webglcontextlost', startOver); } catch (e) { console.warn('3D is not available, using the map', e); view = new MapView(stage); }
    if (!wanted) await demo; stage.style.opacity = '';
  }
  if (back) { begin(back.world.scenario, false, back.world); if (back.paused) pause(); } else if (asked) begin(scenarioOf(asked)); else if (wanted) await wanted(); else if (document.querySelector('.title, .sheet')) behind(); else title();
  try { sessionStorage.removeItem('again'); } catch { /* not allowed here */ } // index.html counts its tries there
  soundSoon();
  last = performance.now();
  requestAnimationFrame(frame);
}
void open();
// For screenshots and checks: ?test lets a script move time on, with or without the plain controller.
if (query.has('test')) Object.assign(window, { one: {
  fit(id: string) { const p = game.world.plane(id); return p ? fitNow(game.world, p) : null; },
  get game() { return game; }, get view() { return view; },
  skip(seconds: number, auto = true) {
    const pilot = new Autopilot(game.world);
    for (let i = 0; i < seconds / STEP && !game.world.over; i++) { game.world.step(); game.tape.take(game.world); if (auto) pilot.step(); }
  },
} });
