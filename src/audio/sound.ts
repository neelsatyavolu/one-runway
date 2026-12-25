// What the player hears: engines, tyres, the bay, the road and the wind from field recordings, the interface from plain tones,
// and the radio's recorded voices.
import { STORMY, Watch } from '../sim/storm.ts';
import { Engines, type Heard, type Sample, Samples } from './samples.ts';
import { Late } from './late.ts';
import { Music } from './music.ts';
import { type Bed, type Ear, places } from './places.ts';
import { Radio } from './radio.ts';
import { Glide, Tap } from './tap.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';

const VOICES = 6;
const BEDS: Record<Bed, { from: Sample; level: number; rate: number }> = { wind: { from: 'wind', level: 0.2, rate: 1 }, road: { from: 'road', level: 0.45, rate: 1 }, water: { from: 'water', level: 0.38, rate: 1 }, ramp: { from: 'idle', level: 0.34, rate: 1.3 }, field: { from: 'field', level: 0.14, rate: 1 }, night: { from: 'night', level: 0.12, rate: 1 }, rain: { from: 'rain', level: 0.42, rate: 1 } };
/** Gulls are about from first light until dusk. `clock` in seconds after midnight. */
export const awake = (clock: number): boolean => { const h = (clock / 3600) % 24; return h > 6.3 && h < 18.8; };
/** How far the night has come, for the crickets: 0 by day, 1 from an hour after dusk until first light. */
export const nightly = (clock: number): number => { const h = (clock / 3600 + 12) % 24; return Math.max(0, Math.min(1, h - 6.8, 18.3 - h)); };
/** A script is at the controls: the voice would come out of the computer's own speakers. */
const TESTED = !!globalThis.navigator?.webdriver || new URLSearchParams(globalThis.location?.search ?? '').has('test');

/** Samples a second. The recordings hold nothing above what this can carry, and the echo, most of the work, takes a quarter of the time it would at 48,000. */
const RATE = 32000;
/** Open ground and a long terminal: a roar comes back late, dull and spread out. */
function echo(c: AudioContext, to: AudioNode): AudioNode {
  const long = 1.8, rate = c.sampleRate, b = c.createBuffer(2, long * rate, rate), wet = c.createConvolver(), out = c.createGain();
  for (const ch of [0, 1]) { const d = b.getChannelData(ch); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; low += (Math.random() * 2 - 1 - low) * (1 - (1 - (0.28 * Math.exp(-t * 1.6) + 0.03)) ** (48000 / rate)); d[i] = t < 0.09 ? 0 : low * Math.exp(-t * 2.3) * Math.min(1, (long - t) / 0.4); } }
  wet.buffer = b; out.gain.value = 0.34; wet.connect(out).connect(to); return wet;
}
export class Sound {
  private ctx: AudioContext | null = null; private master!: GainNode; private glass!: BiquadFilterNode; private noise!: AudioBuffer;
  private engines: Engines[] = []; private samples: Samples | null = null; private room: AudioBufferSourceNode | null = null; private gulls = 6; private beds: Partial<Record<Bed, Tap>> = {}; private muffle!: Glide; private under!: Glide; private readonly spool = new Map<string, number>(); private readonly late = new Late();
  private engine!: GainNode;
  private beeps = 8; private volume = 0.6; private voice = 0.5; private tune = 0.5; muted = false;
  private world: World | null = null; private events = 0; private radio = 0; private readonly touched = new Set<string>(); private warned = 0;

  set(volume: number, voice: number, tune: number): void { this.volume = volume; this.voice = voice; this.tune = tune; this.music?.set(this.playing); if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : volume, this.ctx.currentTime, 0.05); this.talk?.set(this.muted ? 0 : voice * 1.1); this.doze(); }
  toggle(): boolean { this.muted = !this.muted; this.set(this.volume, this.voice, this.tune); return this.muted; }
  private get silent(): boolean { return this.muted || !this.volume; }
  /** With the sound off, nothing is worked out either. */
  private doze(): void {
    clearTimeout(this.dozing); if (this.silent) this.dozing = setTimeout(() => { if (this.silent) void this.ctx?.suspend(); }, 400); else if (!this.away && this.started && this.ctx?.state === 'suspended') void this.ctx.resume();
  }
  private dozing: ReturnType<typeof setTimeout> | undefined; private started = false;
  /** How loud the music is to be: silent when a script is playing, and not even loaded while the sound is off. */
  private get playing(): number { return TESTED || this.muted || !this.volume ? 0 : this.tune; }
  /** Stops whoever is talking. */
  hush(): void { this.talk?.hush(); }
  private quiet = false; private talk: Radio | null = null; private music: Music | null = null; private away = false;
  /** Nothing is heard from a tab that is out of sight. */
  seen(yes: boolean): void { if (!yes && this.ctx?.state === 'running') { this.away = true; void this.ctx.suspend(); } else if (yes && this.away) { this.away = false; if (!this.silent) void this.ctx?.resume(); } }
  /** Browsers only allow sound after a click or a key. */
  wake(): void { this.open(); this.fetch(); this.started = true; if (this.ctx?.state === 'suspended' && !this.silent) void this.ctx.resume(); }
  /** Opening the sound device takes a seventh of a second in which the page stands still, so it is done while the airport is still on its way. */
  open(): void {
    if (this.ctx) return;
    const C = globalThis.AudioContext; if (!C) return;
    const c = this.ctx = new C({ latencyHint: 'playback', sampleRate: RATE }); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    const squash = c.createDynamicsCompressor(); this.glass = c.createBiquadFilter(); this.glass.type = 'lowpass'; this.glass.frequency.value = 9000; this.muffle = new Glide(this.glass.frequency, 0.2, 0.01);
    this.engine = c.createGain(); this.under = new Glide(this.engine.gain, 0.3, 0.01); this.engine.connect(this.glass); this.engine.connect(echo(c, this.glass)); this.glass.connect(this.master); this.master.connect(squash).connect(c.destination);
    this.noise = c.createBuffer(1, 96000, 48000); const d = this.noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = b * 5 + w * 0.22; }
    this.talk = new Radio(c, this.noise, this.master); this.talk.set(this.muted ? 0 : this.voice * 1.1);
    this.music = new Music(c, this.master); this.music.set(this.playing);
  }
  /** The recordings come once the airport is there, so that they do not hold it up. */
  fetch(): void { if (this.ctx) this.samples ??= new Samples(this.ctx); }
  /** Starts each background as soon as its recording is in. */
  private lay(want: Record<Bed, number>): void {
    const c = this.ctx!;
    // the recordings have one channel: two copies, begun at different places and a hair apart in speed, stand left and right
    const get = (n: Sample, rate: number, level: number): Tap | null => {
      const g = new Tap(c, this.master); g.set(level, c.currentTime, 0.35);
      for (const side of [-1, 1]) { const p = c.createStereoPanner(); p.pan.value = side * 0.8; p.connect(g.gain); const q = this.samples!.loop(c, n, p); if (!q) { g.close(); return null; } q.playbackRate.value = rate * (1 + side * 0.006); if (n === 'room') this.room = q; }
      return g;
    };
    if (!this.room) get('room', 1, 0.11);
    for (const k of Object.keys(BEDS) as Bed[]) if (!this.beds[k] && (k !== 'night' && k !== 'rain' || want[k] > 0.02)) { const g = get(BEDS[k].from, BEDS[k].rate, 0); if (g) this.beds[k] = g; }
  }
  private place(world: World, ear: Ear, quiet: boolean): void {
    const t = this.ctx!.currentTime, humming = world.planes.reduce((n, p) => { if (p.phase !== 'gate' && p.phase !== 'parked') return n; const d = Math.hypot(p.x - Math.cos(p.h) * p.type.length * 0.8 - ear.x, ear.y - 4, p.z - Math.sin(p.h) * p.type.length * 0.8 - ear.z); return n + 1 / (1 + (d / 26) ** 2); }, 0);
    const want = places(ear, Math.min(1.2, humming), nightly(world.clock), world.sky.rain), swell = 0.72 + 0.28 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1); this.lay(want);
    for (const k of Object.keys(BEDS) as Bed[]) this.beds[k]?.set(quiet ? 0 : want[k] * BEDS[k].level * 1.2 * (k === 'water' || k === 'wind' ? swell : 1), t, 0.35);
    if (!quiet) this.back(want.ramp, t);
    if (!quiet && want.water > 0.12 && t > this.gulls && awake(world.clock)) { this.gulls = t + 14 + Math.random() * 30; this.shot('gulls', want.water * (0.12 + Math.random() * 0.16), this.master, 0.92 + Math.random() * 0.16, Math.random() * 1.4 - 0.7); }
  }
  private readonly storm = new Watch();
  /** Thunder comes after its flash, three seconds for each kilometre; from far off only the low roll of it is left. */
  private thunder(world: World, ear: Ear, quiet: boolean): void {
    if (STORMY && world.sky.rain > 0.3) for (const n of ['thunder', 'roll'] as const) this.samples!.want(this.ctx!, n);
    const s = this.storm.look(world); if (this.storm.jumped) this.forget(); if (!s || quiet) return;
    const dx = Math.cos(s.way) * s.far - ear.x, dz = Math.sin(s.way) * s.far - ear.z, far = Math.hypot(dx, dz), near = far < 4200;
    this.later(() => this.shot(near ? 'thunder' : 'roll', near ? 0.95 - far / 9000 : Math.max(0.2, 0.85 - far / 14000), this.glass, 0.9 + Math.random() * 0.16, Math.max(-0.7, Math.min(0.7, (dx * ear.rx + dz * ear.rz) / far))), (far / 340) * 1000);
  }
  /** A truck backing up somewhere on the ramp. */
  private back(near: number, t: number): void { if (near > 0.2 && t > this.beeps) { this.beeps = t + 25 + Math.random() * 45; this.shot('beep', Math.min(1, near) * (0.02 + Math.random() * 0.03), this.glass, 0.94 + Math.random() * 0.1, Math.random() * 1.4 - 0.7); } }
  /** One recording, once. */
  private shot(n: Sample, gain: number, to: AudioNode, rate = 1, side = 0): void {
    const c = this.ctx!, b = this.samples?.get(n); if (!b) return;
    const q = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); q.buffer = b; q.playbackRate.value = rate; g.gain.value = gain; p.pan.value = side; q.connect(g).connect(p).connect(to); q.start();
  }

  update(world: World, ear: Ear, dt: number, quiet: boolean): void {
    if (world !== this.world || (quiet && !this.quiet)) { this.hush(); this.forget(); }
    this.quiet = quiet;
    if (world !== this.world) { this.world = world; this.events = world.events.length; this.radio = world.radio.length; this.touched.clear(); this.spool.clear(); this.late.clear(); for (const p of world.planes) if (p.touchdown !== null) this.touched.add(p.id); }
    if (this.ctx?.state !== 'running' || !this.samples) { this.events = world.events.length; this.radio = world.radio.length; for (const p of world.planes) if (p.touchdown !== null) this.touched.add(p.id); return; } // before the first click nothing may play, or it would all come at once after it
    const t = this.ctx.currentTime; this.music?.update(!!this.talk?.taken);
    this.muffle.set(ear.inside ? 1500 : 11000, t);
    this.under.set(this.talk?.talking ? 0.6 : 1, t); // the headset is closer than the runway
    const heard = world.planes.map((p) => ({ p, ...this.level(p, ear, dt) })).filter((q) => q.loud > 0.002).sort((a, b) => b.loud - a.loud).slice(0, VOICES);
    this.late.keep(new Set(world.planes.map((p) => p.id)));
    const kept = new Set(quiet ? [] : heard.map((q) => q.p.id));
    this.engines = this.engines.filter((e) => { if (kept.has(e.plane)) return true; e.stop(); return false; });
    if (!quiet) for (const q of heard) {
      let e = this.engines.find((x) => x.plane === q.p.id); if (!e) { e = Engines.make(this.ctx, this.samples, this.engine, q.p.id, q.p.type.wake, q.p.type.id) ?? undefined; if (e) this.engines.push(e); }
      e?.hear(q);
    }
    for (const p of world.planes) if (p.touchdown !== null && !this.touched.has(p.id)) { this.touched.add(p.id); if (!quiet) this.later(this.chirp(p, ear), Math.min(3500, (Math.hypot(p.x - ear.x, p.z - ear.z, ear.y) / 340) * 1000)); } // seen first, heard after
    this.place(world, ear, quiet); this.thunder(world, ear, quiet); this.news(world, quiet);
  }
  /** Loudness, side and pitch of one plane. Fans take seconds to spool. */
  private level(p: Plane, ear: Ear, dt: number): Heard {
    const cold = p.phase === 'gate' || p.phase === 'parked' && (this.world!.time - p.since) > 20, want = cold ? 0 : p.phase === 'push' ? 0.12 : p.reverse > 0.3 ? 0.8 : 0.2 + 0.8 * Math.max(0, Math.min(1, p.power));
    const was = this.spool.get(p.id) ?? want, spun = was + (want - was) * Math.min(1, dt / (want > was ? 1.8 : 1.2)); this.spool.set(p.id, spun);
    const dx = p.x - ear.x, dy = p.alt - ear.y, dz = p.z - ear.z, far = Math.hypot(dx, dy, dz) || 1, toward = (dx * Math.cos(p.h) + dz * Math.sin(p.h)) / far, { n, reverse } = this.late.hear(p.id, this.world!.time, { n: spun, reverse: p.reverse }, far); // seen first, heard after
    // the jet is loudest behind the plane
    return { n, far, toward, reverse, gliding: p.arrival && p.alt > 1 && p.phase !== 'goaround', loud: n < 0.02 ? 0 : (0.1 + n * n * 1.9) * (1 + 0.4 * Math.max(toward, reverse * 0.8)) * Math.min(0.75, (ear.inside ? 260 : 52) / (far + 25)) * (p.type.wake === 'heavy' ? 1.4 : 1), pan: Math.max(-0.9, Math.min(0.9, (dx * ear.rx + dz * ear.rz) / far)), doppler: 1 / (1 + (toward * p.v) / 340) };
  }
  private burst(f: number, q: number, gain: number, long: number, to: AudioNode, slide = 1): void {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; k.type = 'bandpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(f * slide, t + long); k.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + long); s.loop = true; s.connect(k).connect(g).connect(to); s.start(t, Math.random() * 1.2); s.stop(t + long + 0.1);
  }
  private tone(f: number, at: number, long: number, gain: number, type: OscillatorType = 'sine'): void { const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + long); o.connect(g).connect(this.master); o.start(t); o.stop(t + long + 0.05); }
  private readonly coming = new Set<ReturnType<typeof setTimeout>>();
  /** What is still on its way across the field never arrives. */
  private forget(): void { for (const k of this.coming) clearTimeout(k); this.coming.clear(); }
  private later(play: () => void, wait: number): void { const k = setTimeout(() => { this.coming.delete(k); if (!this.silent && !this.away) play(); }, wait); this.coming.add(k); }
  /** The squeal of a plane touching down here and now, to be played when it has crossed the field. */
  private chirp(p: Plane, ear: Ear): () => void { const dx = p.x - ear.x, dz = p.z - ear.z, far = Math.hypot(dx, p.alt - ear.y, dz), g = Math.min(1, 160 / (far + 40)) * (1 - 0.8 * Math.min(1, this.world!.wet)), side = Math.max(-0.9, Math.min(0.9, (dx * ear.rx + dz * ear.rz) / (far || 1))); return () => { this.shot('tyre', g * 0.9, this.glass, p.type.wake === 'heavy' ? 0.8 : 0.95 + Math.random() * 0.1, side); this.later(() => this.shot('tyre', g * 0.45, this.glass, 0.85, side), 140); this.burst(90, 1, g * 1.5, 0.4, this.glass); }; }
  click(ok = true): void { if (!this.ctx || this.silent) return; // while the sound is off its clock stands still: they would all come at once after it
    if (ok) { this.tone(880, 0, 0.05, 0.05); this.tone(1320, 0.035, 0.07, 0.04); } else { this.tone(240, 0, 0.12, 0.09, 'triangle'); this.tone(200, 0.1, 0.16, 0.09, 'triangle'); } }

  private news(world: World, quiet: boolean): void {
    for (; this.events < world.events.length; this.events++) {
      const e = world.events[this.events]!; if (quiet) continue;
      if (e.kind === 'crash') { this.burst(110, 0.6, 5, 2.6, this.master, 0.4); this.burst(900, 0.8, 1.6, 0.9, this.master, 0.3); } else if (e.kind === 'gap' || e.kind === 'run' || e.kind === 'request' && e.points) { this.tone(880, 0, 0.1, 0.045); this.tone(1175, 0.08, 0.12, 0.045); this.tone(1568, 0.16, 0.3, 0.045); } else if (e.points > 0) { this.tone(660, 0, 0.12, 0.045); this.tone(990, 0.09, 0.2, 0.04); } else if (e.points < 0) this.tone(196, 0, 0.35, 0.09, 'triangle');
    }
    if (world.alerts.some((a) => a.severe) && !quiet && performance.now() - this.warned > 1150) { this.warned = performance.now(); for (const k of [0, 0.16]) this.tone(740, k, 0.12, 0.1, 'square'); }
    for (; this.radio < world.radio.length; this.radio++) { const l = world.radio[this.radio]!; if (!quiet) this.speak(l.text, l.from, l.plane); }
  }
  private speak(text: string, from: 'tower' | 'pilot' | 'ground', plane: string): void {
    if (!TESTED && !this.muted && this.voice && this.volume) this.talk?.say(text, from, plane);
  }
}
