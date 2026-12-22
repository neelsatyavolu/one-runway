import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource-variable/martian-mono/wdth.css';
import './ui/style.css';
import { Game } from './game.ts';
import { Autopilot } from './sim/autopilot.ts';
import { STEP } from './sim/world.ts';
import { MapView } from './render/map2d.ts';
import { SCENARIOS, type Scenario, scenarioOf } from './sim/scenario.ts';
import * as store from './store.ts';
import { Hud } from './ui/hud.ts';
import * as screens from './ui/screens.ts';
import type { View } from './view.ts';

const stage = document.getElementById('stage')!;
const query = new URLSearchParams(location.search);
let view: View = new MapView(stage);
let game: Game, hud: Hud, ended = false;

function begin(scenario: Scenario, demo = false): void {
  const seed = Number(query.get('seed')) || (demo ? 7 : scenario.id === 'open-shift' ? Math.floor(Math.random() * 1e6) : scenario.seed);
  game = new Game({ ...scenario, assist: scenario.assist || store.settings().autoTaxi || demo }, demo, seed);
  ended = false;
  hud = new Hud(game, view, { pause, sound: () => false, camera: (m) => view.camera(m, game.selected) });
  if (!demo) screens.clearScreen();
}
function title(): void {
  begin({ ...SCENARIOS[1]!, minutes: 1e6 }, true);
  screens.title(store.settings(), store.change, (s) => begin(s), () => screens.sheet('Credits and licences', 'To be written', title));
}
function pause(): void {
  if (game.demo || ended) return;
  game.paused = !game.paused;
  if (!game.paused) { screens.clearScreen(); return; }
  screens.paused(store.settings(), store.change, pause, () => begin(game.world.scenario), title);
}
function finish(): void {
  ended = true;
  const record = store.record(game.world.scenario.id, game.world.score);
  screens.results(game, record, () => begin(game.world.scenario), title, null);
}

addEventListener('keydown', (e) => {
  if (game.demo || ended || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); pause(); return; }
  if (game.paused) { if (e.key === 'Escape') pause(); return; }
  const mode = ({ t: 'tower', m: 'overhead', f: 'approach', c: 'follow' } as const)[e.key.toLowerCase() as 't'];
  if (mode) { view.camera(mode, game.selected); return; }
  if (hud.key(e)) e.preventDefault();
});
let down: [number, number] = [0, 0];
stage.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
stage.addEventListener('pointerup', (e) => {
  if (game.demo || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const id = view.pick(e.clientX, e.clientY);
  if (id) game.select(id); else if (game.menu) game.menu = null; else game.select(null);
});
addEventListener('resize', () => view.resize());
document.addEventListener('visibilitychange', () => { if (document.hidden && !game.paused && !game.demo && !ended && !query.has('test')) pause(); });

let last = performance.now();
function frame(now: number): void {
  const dt = (now - last) / 1000; last = now;
  game.tick(dt);
  view.draw(game, dt);
  hud.draw(now);
  if (game.world.over && !ended && !game.demo) finish();
  requestAnimationFrame(frame);
}
const asked = query.get('shift');
if (asked) begin(scenarioOf(asked)); else title();
requestAnimationFrame(frame);
// For screenshots and checks: ?test lets a script move time on, with or without the plain controller.
if (query.has('test')) Object.assign(window, { one: {
  get game() { return game; }, get view() { return view; },
  skip(seconds: number, auto = true) {
    const pilot = new Autopilot(game.world);
    for (let i = 0; i < seconds / STEP && !game.world.over; i++) { game.world.step(); if (auto) pilot.step(); }
  },
} });
