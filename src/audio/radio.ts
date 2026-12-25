// The radio: recorded voices through a narrow band, with the click and hiss of a transmitter being keyed.
import { stamped } from '../stamp.ts';
import { CODE } from '../sim/airport.ts';
import { ASSISTANT, type Side, TOWER, pieces, pilotOf } from './phrases.ts';

const VOICES = { ksan: '/voices', ksfo: '/voices-sfo', katl: '/voices-atl' }[CODE];
/** Where each piece lies in its file: start and length in seconds. */
type Cuts = Record<string, readonly [number, number]>;
interface Index { banks: Record<string, Cuts>; flights: Record<string, readonly [number, number][]> }
interface Line { text: string; side: Side; plane: string; at: number }
const SLOTS = ['tower', 'first', 'last'];
/** Seconds after which a line is old news, and how many may wait. */
const STALE = 9, WAITING = 4;

const voiceOf = (side: Side, plane: string): string => (side === 'ground' ? ASSISTANT : side === 'tower' ? TOWER : pilotOf(plane));

export class Radio {
  private readonly line: Line[] = []; private busy = false; private index: Promise<Index> | null = null; private readonly files = new Map<string, Promise<AudioBuffer | null>>(); private playing: AudioScheduledSourceNode[] = [];
  private readonly ctx: AudioContext; private readonly input: BiquadFilterNode; private readonly gain: GainNode; private readonly noise: AudioBuffer; private turn = 0;

  constructor(ctx: AudioContext, noise: AudioBuffer, out: AudioNode) {
    this.ctx = ctx; this.noise = noise;
    const low = this.input = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), press = ctx.createDynamicsCompressor(), rough = ctx.createWaveShaper(); this.gain = ctx.createGain();
    low.type = 'highpass'; low.frequency.value = 340; mid.type = 'peaking'; mid.frequency.value = 1700; mid.gain.value = 5; mid.Q.value = 0.7; high.type = 'lowpass'; high.frequency.value = 3300; high.Q.value = 0.9;
    press.threshold.value = -28; press.ratio.value = 8; press.attack.value = 0.004; press.release.value = 0.12;
    const curve = new Float32Array(1025); for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 2.2) / Math.tanh(2.2); rough.curve = curve;
    low.connect(mid).connect(press).connect(rough).connect(high).connect(this.gain).connect(out);
  }
  /** Somebody is on the air. */
  get talking(): boolean { return this.ctx.currentTime < this.until; }
  /** Somebody is on the air, or has a call waiting or loading. */
  get taken(): boolean { return this.busy || this.talking; }
  private until = 0;
  set(level: number): void { this.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05); if (!level) this.hush(); }
  hush(): void { this.turn++; this.until = 0; this.line.length = 0; this.busy = false; for (const s of this.playing) try { s.stop(); } catch { /* it had already ended */ } this.playing = []; }
  say(text: string, side: Side, plane: string): void {
    if (side === 'ground' && CODE !== 'katl') return; // recorded only where there is one from the start
    void this.flight(plane); void this.voice(voiceOf(side, plane));
    this.line.push({ text, side, plane, at: this.ctx.currentTime });
    // when the frequency is full, calls give way to the exchange going on
    while (this.line.length > WAITING) this.line.shift();
    if (!this.busy) void this.next();
  }
  private async next(): Promise<void> {
    const l = this.line.shift(), turn = this.turn; if (!l) { this.busy = false; return; }
    this.busy = true;
    const long = this.ctx.currentTime - l.at > STALE ? 0 : await this.transmit(l, turn).catch(() => 0);
    if (turn === this.turn) setTimeout(() => { if (turn === this.turn) void this.next(); }, long ? (long + 0.28) * 1000 : 0);
  }
  /** Plays one line; how long it takes, or 0. */
  private async transmit(l: Line, turn: number): Promise<number> {
    const parts = pieces(l.text, l.side, l.plane); if (!parts) return 0;
    const voice = voiceOf(l.side, l.plane), [index, words, own] = await Promise.race([Promise.all([this.cuts(), this.voice(voice), this.flight(l.plane)]), new Promise<never>((_, no) => { setTimeout(() => no(new Error('the voices are slow to load')), STALE * 1000); })]);
    if (turn !== this.turn || !words) return 0;
    let t = this.ctx.currentTime + 0.12; const start = t;
    for (const p of parts) {
      const cut = p.flight ? index.flights[p.flight]?.[SLOTS.indexOf(p.key)] : index.banks[voice]?.[p.key], file = p.flight ? own : words; if (!cut || !file) continue;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), from = Math.max(0, cut[0] - 0.02), long = cut[1] + 0.05; s.buffer = file;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.012); g.gain.setValueAtTime(1, t + long - 0.02); g.gain.linearRampToValueAtTime(0, t + long);
      s.connect(g).connect(this.input); s.start(t, from, long); this.playing.push(s); t += long - 0.02 + (p.flight ? 0.05 : 0);
    }
    if (t === start) return 0;
    this.hiss(start - 0.1, t + 0.1); this.playing = this.playing.slice(-12); this.until = t;
    return t - this.ctx.currentTime;
  }
  /** The open channel under the voice, and the tail of static as the key is let go. */
  private hiss(from: number, to: number): void {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.noise; s.loop = true;
    g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(0.09, from + 0.01); g.gain.exponentialRampToValueAtTime(0.012, from + 0.07); g.gain.setValueAtTime(0.012, to); g.gain.linearRampToValueAtTime(0.1, to + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, to + 0.12);
    s.connect(g).connect(this.input); s.start(from, Math.random() * 3); s.stop(to + 0.14); this.playing.push(s);
  }
  private cuts(): Promise<Index> { return (this.index ??= fetch(stamped(`${VOICES}/index.json`)).then((r) => { if (!r.ok) throw new Error(`voices: ${r.status}`); return r.json() as Promise<Index>; }).catch((e) => { this.index = null; throw e; })); }
  private voice(name: string): Promise<AudioBuffer | null> { return this.file(`${VOICES}/${name}.mp3`); }
  private flight(id: string): Promise<AudioBuffer | null> { return !id ? Promise.resolve(null) : this.file(`${VOICES}/flights/${id}.mp3`); }
  /** Unpacked at the 24 kHz they were recorded in, half the memory of the speakers' own rate, and only the last few used are kept. */
  private file(path: string): Promise<AudioBuffer | null> {
    const was = this.files.get(path); if (was) { this.files.delete(path); this.files.set(path, was); return was; }
    const got = fetch(stamped(path)).then(async (r) => (r.ok ? await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await r.arrayBuffer()) : null)).catch(() => { this.files.delete(path); return null; });
    this.files.set(path, got);
    for (const [flights, most] of [[true, 60], [false, 4]] as const) { const kind = [...this.files.keys()].filter((k) => k.includes('/flights/') === flights); for (const old of kind.slice(0, Math.max(0, kind.length - most))) this.files.delete(old); }
    return got;
  }
}
