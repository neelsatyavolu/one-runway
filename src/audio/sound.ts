// All sound is made here, nothing is recorded: engines from shaped noise and fan tones, tyres, the cab's room tone,
// the interface, and radio voices from the browser's own speech.
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';

export interface Ear { x: number; y: number; z: number; rx: number; rz: number; inside: boolean }
interface Engine { out: GainNode; pan: StereoPannerNode; low: BiquadFilterNode; rumble: GainNode; whine: OscillatorNode; whineGain: GainNode; plane: string | null }
const VOICES = 5;
/** Sounds that belong to a place, by how near the ear is to it. */
type Bed = 'wind' | 'road' | 'water' | 'ramp';
export function places(ear: Ear, humming: number): Record<Bed, number> {
  const near = (d: number, by: number) => 1 / (1 + (Math.hypot(d, Math.max(0, ear.y)) / by) ** 2), shore = Math.max(0, Math.min(660 - ear.z, ear.x + 230)), hush = ear.inside ? 0.25 : 1;
  return { wind: hush * (0.25 + Math.min(1, ear.y / 220) * 0.75), road: hush * near(Math.min(Math.abs(ear.z - 440), Math.abs(ear.z + 720)), 70), water: hush * near(shore, 90), ramp: hush * humming };
}
/** A script is at the controls: the voice would come out of the computer's own speakers. */
const TESTED = !!globalThis.navigator?.webdriver || new URLSearchParams(globalThis.location?.search ?? '').has('test');

export class Sound {
  private ctx: AudioContext | null = null; private master!: GainNode; private glass!: BiquadFilterNode; private noise!: AudioBuffer;
  private engines: Engine[] = []; private beds: Partial<Record<Bed, GainNode>> = {}; private readonly spool = new Map<string, number>();
  private volume = 0.6; private voice = 0.5; muted = false;
  private world: World | null = null; private events = 0; private radio = 0; private readonly touched = new Set<string>(); private warned = 0;

  set(volume: number, voice: number): void { this.volume = volume; this.voice = voice; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : volume, this.ctx.currentTime, 0.05); if (this.muted || !voice) globalThis.speechSynthesis?.cancel(); }
  toggle(): boolean { this.muted = !this.muted; this.set(this.volume, this.voice); return this.muted; }
  /** Stops whoever is talking. */
  hush(): void { globalThis.speechSynthesis?.cancel(); }
  private quiet = false;
  /** Browsers only allow sound after a click or a key. */
  wake(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const C = globalThis.AudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    const squash = c.createDynamicsCompressor(); this.glass = c.createBiquadFilter(); this.glass.type = 'lowpass'; this.glass.frequency.value = 9000;
    this.glass.connect(this.master); this.master.connect(squash).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = b * 5 + w * 0.22; }
    const room = this.hiss(180, 'lowpass'); room.gain.value = 0.035; room.connect(this.master);
    this.beds = { wind: this.hiss(420, 'bandpass', 0.7), road: this.hiss(700, 'lowpass', 0.3), water: this.hiss(950, 'bandpass', 0.4), ramp: this.hum() };
    for (const b of Object.values(this.beds)) { b.gain.value = 0; b.connect(this.master); }
    for (let i = 0; i < VOICES; i++) this.engines.push(this.engine(i));
  }
  private hiss(f: number, type: BiquadFilterType, q = 0.5): GainNode { const c = this.ctx!, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random() * 3); k.type = type; k.frequency.value = f; k.Q.value = q; s.connect(k).connect(g); return g; }
  /** The small turbine in the tail of every parked plane: a steady whine in a rush of air. */
  private hum(): GainNode { const c = this.ctx!, g = c.createGain(), air = this.hiss(2600, 'bandpass', 0.8); air.gain.value = 0.7; air.connect(g); for (const [f, k] of [[612, 0.05], [1230, 0.022], [2467, 0.01]] as const) { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f; q.gain.value = k; o.connect(q).connect(g); o.start(); } return g; }
  private place(world: World, ear: Ear, quiet: boolean): void {
    const t = this.ctx!.currentTime, humming = world.planes.reduce((n, p) => { if (p.phase !== 'gate' && p.phase !== 'parked') return n; const d = Math.hypot(p.x - Math.cos(p.h) * p.type.length * 0.8 - ear.x, ear.y - 4, p.z - Math.sin(p.h) * p.type.length * 0.8 - ear.z); return n + 1 / (1 + (d / 26) ** 2); }, 0);
    const want = places(ear, Math.min(1.2, humming)), level: Record<Bed, number> = { wind: 0.05, road: 0.1, water: 0.09, ramp: 0.16 }, swell = 0.72 + 0.28 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
    for (const k of Object.keys(level) as Bed[]) this.beds[k]?.gain.setTargetAtTime(quiet ? 0 : want[k] * level[k] * (k === 'water' || k === 'wind' ? swell : 1), t, 0.35);
  }
  private engine(i: number): Engine {
    const c = this.ctx!, out = c.createGain(), pan = c.createStereoPanner(), low = c.createBiquadFilter(), rumble = c.createGain(), src = c.createBufferSource(), whine = c.createOscillator(), whineGain = c.createGain();
    src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.85 + i * 0.06; src.start(0, i * 0.7); low.type = 'lowpass'; low.frequency.value = 400; out.gain.value = 0; whineGain.gain.value = 0;
    whine.type = 'triangle'; whine.start(); src.connect(low).connect(rumble).connect(out); whine.connect(whineGain).connect(out); out.connect(pan).connect(this.glass);
    return { out, pan, low, rumble, whine, whineGain, plane: null };
  }

  update(world: World, ear: Ear, dt: number, quiet: boolean): void {
    if (world !== this.world || (quiet && !this.quiet)) this.hush();
    this.quiet = quiet;
    if (world !== this.world) { this.world = world; this.events = world.events.length; this.radio = world.radio.length; this.touched.clear(); this.spool.clear(); for (const p of world.planes) if (p.touchdown !== null) this.touched.add(p.id); }
    if (!this.ctx) { this.events = world.events.length; this.radio = world.radio.length; return; }
    const t = this.ctx.currentTime;
    this.glass.frequency.setTargetAtTime(ear.inside ? 1500 : 11000, t, 0.2);
    const heard = world.planes.map((p) => ({ p, ...this.level(p, ear, dt) })).filter((q) => q.loud > 0.002).sort((a, b) => b.loud - a.loud).slice(0, VOICES);
    const kept = new Set(heard.map((q) => q.p.id));
    for (const e of this.engines) if (e.plane && (!kept.has(e.plane) || quiet)) { e.out.gain.setTargetAtTime(0, t, 0.15); e.plane = null; }
    if (!quiet) for (const q of heard) {
      const e = this.engines.find((x) => x.plane === q.p.id) ?? this.engines.find((x) => !x.plane); if (!e) continue;
      e.plane = q.p.id; const small = q.p.type.wake === 'small' ? 1.5 : q.p.type.wake === 'heavy' ? 0.72 : 1;
      e.out.gain.setTargetAtTime(q.loud, t, 0.12); e.pan.pan.setTargetAtTime(q.pan, t, 0.1); e.low.frequency.setTargetAtTime(((160 + q.n * 1900) * (1 - 0.3 * q.toward)) / (1 + q.far / 1500), t, 0.15); e.rumble.gain.setTargetAtTime(0.5 + q.n * 2, t, 0.1);
      e.whine.frequency.setTargetAtTime((420 + q.n * 2100) * small * q.doppler, t, 0.1); e.whineGain.gain.setTargetAtTime((0.05 * (1 - 0.75 * q.toward)) / (1 + q.far / 260), t, 0.1);
    }
    for (const p of world.planes) if (p.touchdown !== null && !this.touched.has(p.id)) { this.touched.add(p.id); if (!quiet) this.chirp(p, ear); }
    this.place(world, ear, quiet); this.news(world, quiet);
  }
  /** Loudness, side and pitch of one plane. Fans take seconds to spool. */
  private level(p: Plane, ear: Ear, dt: number) {
    const cold = p.phase === 'gate' || p.phase === 'parked' && (this.world!.time - p.since) > 20, want = cold ? 0 : p.phase === 'push' ? 0.12 : p.reverse > 0.3 ? 0.8 : 0.2 + 0.8 * Math.max(0, Math.min(1, p.power));
    const was = this.spool.get(p.id) ?? want, n = was + (want - was) * Math.min(1, dt / (want > was ? 1.8 : 1.2)); this.spool.set(p.id, n);
    const dx = p.x - ear.x, dy = p.alt - ear.y, dz = p.z - ear.z, far = Math.hypot(dx, dy, dz) || 1, toward = (dx * Math.cos(p.h) + dz * Math.sin(p.h)) / far;
    // the jet is loudest behind the plane
    return { n, far, toward, loud: n < 0.02 ? 0 : (0.1 + n * n * 1.9) * (1 + 0.4 * toward) * Math.min(0.75, (ear.inside ? 260 : 52) / (far + 25)) * (p.type.wake === 'heavy' ? 1.4 : 1), pan: Math.max(-0.9, Math.min(0.9, (dx * ear.rx + dz * ear.rz) / far)), doppler: 1 / (1 + (toward * p.v) / 340) };
  }
  private burst(f: number, q: number, gain: number, long: number, to: AudioNode, slide = 1): void {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; k.type = 'bandpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(f * slide, t + long); k.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + long); s.connect(k).connect(g).connect(to); s.start(t, Math.random() * 3, long + 0.1);
  }
  private tone(f: number, at: number, long: number, gain: number, type: OscillatorType = 'sine'): void { const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + long); o.connect(g).connect(this.master); o.start(t); o.stop(t + long + 0.05); }
  private chirp(p: Plane, ear: Ear): void { const far = Math.hypot(p.x - ear.x, p.alt - ear.y, p.z - ear.z), g = Math.min(1, 160 / (far + 40)); this.burst(1400, 5, g * 2.2, 0.32, this.glass, 0.55); this.burst(90, 1, g * 1.5, 0.4, this.glass); }
  click(ok = true): void { if (!this.ctx) return; if (ok) { this.tone(880, 0, 0.05, 0.05); this.tone(1320, 0.035, 0.07, 0.04); } else { this.tone(240, 0, 0.12, 0.09, 'triangle'); this.tone(200, 0.1, 0.16, 0.09, 'triangle'); } }

  private news(world: World, quiet: boolean): void {
    for (; this.events < world.events.length; this.events++) {
      const e = world.events[this.events]!; if (quiet) continue;
      if (e.kind === 'crash') { this.burst(110, 0.6, 5, 2.6, this.master, 0.4); this.burst(900, 0.8, 1.6, 0.9, this.master, 0.3); } else if (e.kind === 'gap') { this.tone(880, 0, 0.1, 0.045); this.tone(1175, 0.08, 0.12, 0.045); this.tone(1568, 0.16, 0.3, 0.045); } else if (e.points > 0) { this.tone(660, 0, 0.12, 0.045); this.tone(990, 0.09, 0.2, 0.04); } else if (e.points < 0) this.tone(196, 0, 0.35, 0.09, 'triangle');
    }
    if (world.alerts.some((a) => a.severe) && !quiet && performance.now() - this.warned > 1150) { this.warned = performance.now(); for (const k of [0, 0.16]) this.tone(740, k, 0.12, 0.1, 'square'); }
    for (; this.radio < world.radio.length; this.radio++) { const l = world.radio[this.radio]!; if (!quiet) this.speak(l.text, l.from, l.plane); }
  }
  /** A voice per plane. Lines are dropped rather than queued up when the frequency is busy. */
  private speak(text: string, from: 'tower' | 'pilot', plane: string): void {
    const s = globalThis.speechSynthesis; if (!s || TESTED || this.muted || !this.voice || !this.volume) return;
    this.burst(2400, 0.7, 0.16 * this.voice, 0.09, this.master); if (s.pending) return;
    const all = s.getVoices().filter((v) => v.lang.startsWith('en') && v.localService && !/Bells|Boing|Bubbles|Cellos|Wobble|Whisper|Zarvox|Trinoids|Bad News|Good News|Jester|Organ|Superstar|Albert|Bahh|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed/.test(v.name)), k = [...plane].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    const u = new SpeechSynthesisUtterance(spoken(text)); const v = all[from === 'tower' ? 0 : 1 + (k % Math.max(1, all.length - 1))] ?? all[0]; if (v) u.voice = v;
    u.rate = 1.22; u.pitch = from === 'tower' ? 1 : 0.85 + (k % 7) * 0.05; u.volume = this.voice * this.volume; s.speak(u);
  }
}
const AIRLINE: Record<string, string> = { SWA: 'Southwest', ASA: 'Alaska', UAL: 'United', AAL: 'American', DAL: 'Delta', JBU: 'JetBlue', NKS: 'Spirit wings', FFT: 'Frontier', HAL: 'Hawaiian', BAW: 'Speedbird', DLH: 'Lufthansa', JAL: 'Japan Air', WJA: 'WestJet', ACA: 'Air Canada', FDX: 'FedEx', UPS: 'U P S', MXY: 'Moxy', EJA: 'Exec Jet', SKW: 'SkyWest', AAY: 'Allegiant', KLM: 'K L M', SCX: 'Sun Country' };
const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
/** Callsigns and runways the way they are said: "Southwest eight ninety-two", "runway two seven". */
export function spoken(text: string): string {
  const flight = (n: string) => (n.length > 2 ? [n.slice(0, -2), n.slice(-2)] : [n]).map((k) => (k.startsWith('0') ? [...k].map((d) => DIGIT[Number(d)]).join(' ') : k)).join(' ');
  return text.replace(/\b([A-Z]{3})(\d+)\b/g, (_, a: string, n: string) => `${AIRLINE[a] ?? [...a].join(' ')} ${flight(n)}`)
    .replace(/\b(27|09)\b/g, (n) => [...n].map((d) => DIGIT[Number(d)]).join(' ')).replace(/\b([A-D])(\d{1,2})\b/g, (_, l: string, n: string) => `${({ A: 'alpha', B: 'bravo', C: 'charlie', D: 'delta' } as Record<string, string>)[l]} ${n}`).replace(/\b([BC])\b/g, (_, l: string) => (l === 'B' ? 'bravo' : 'charlie'));
}
