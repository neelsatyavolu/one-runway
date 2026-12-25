// Field recordings, cut into loops by tools/sounds.py, and one plane's engines made from them.
import { stamped } from '../stamp.ts';
import { Glide, Tap } from './tap.ts';
const NAMES = ['idle', 'front', 'rear', 'busfront', 'busrear', 'bigfront', 'bigrear', 'approach', 'field', 'road', 'water', 'wind', 'room', 'tyre', 'gulls', 'beep'] as const, LATER = ['night', 'rain', 'thunder', 'roll'] as const;
export type Sample = (typeof NAMES)[number] | (typeof LATER)[number];
/** Every loop is repeated for this many seconds at both ends of its file. */
const PAD = 0.25;
/** How long a loop is, from its file's length. Files are cut to a tenth of a second; Safari leaves an MP3's silent padding, a few hundredths, on. */
export const period = (file: number): number => Math.floor(file * 10 + 0.01) / 10 - 2 * PAD;
/** The loops are cut at an even, low level. */
const LEVEL = 5;

export class Samples {
  private readonly all = new Map<Sample, AudioBuffer>();
  private readonly asked = new Set<Sample>();
  constructor(c: AudioContext) { for (const n of NAMES) this.load(c, n); }
  private load(c: AudioContext, n: Sample): void {
    this.asked.add(n);
    void fetch(stamped(`${import.meta.env.BASE_URL}sounds/${n}.mp3`)).then((r) => { if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b)).then((b) => { this.all.set(n, b); }).catch((e: unknown) => console.warn('A sound did not load', e));
  }
  get(n: Sample): AudioBuffer | undefined { return this.all.get(n); }
  /** Loads one that may soon be needed. */
  want(c: AudioContext, n: Sample): void { if (!this.asked.has(n)) this.load(c, n); }
  /** Plays a loop from a random place; null until it has loaded, which for some begins with the first time it is wanted. */
  loop(c: AudioContext, n: Sample, to: AudioNode): AudioBufferSourceNode | null {
    const b = this.all.get(n); if (!b) { if (!this.asked.has(n)) this.load(c, n); return null; }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const long = period(b.duration); s.loopStart = PAD; s.loopEnd = PAD + long; s.connect(to); s.start(0, PAD + Math.random() * long); return s;
  }
}

export interface Heard {
  /** Fan speed, 0 to 1. */
  n: number;
  /** Metres away, and 1 when it moves straight away from the ear, -1 straight towards it. */
  far: number; toward: number; doppler: number; loud: number; pan: number;
  /** Coming down to land: idle engines, and the air over flaps and wheels. */
  gliding: boolean;
  /** Reversers open, 0 to 1: the roar is thrown forward. */
  reverse: number;
}
const share = (x: number, from: number, to: number): number => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
type Part = 'idle' | 'front' | 'rear' | 'glide';
/** How much of each recording a plane sounds like: whine ahead of it, roar behind it. */
export function mix(h: Pick<Heard, 'n' | 'toward' | 'gliding'> & { reverse?: number }): Record<Part, number> {
  const power = share(h.n, 0.22, 0.75), behind = Math.max(share(h.toward, -0.6, 0.7), 0.75 * (h.reverse ?? 0)), glide = h.gliding ? 1 - share(h.n, 0.5, 0.85) : 0, roar = power * (1 - glide);
  return { idle: Math.sqrt(1 - power) * (1 - glide), front: roar * Math.cos((behind * Math.PI) / 2), rear: roar * Math.sin((behind * Math.PI) / 2), glide };
}

/** One plane's engines. */
export class Engines {
  readonly plane: string;
  private readonly out: GainNode; private readonly pan: StereoPannerNode; private readonly parts: { part: Part; source: AudioBufferSourceNode; tap: Tap; rate: Glide }[] = [];
  private readonly loud: Glide; private readonly high: Glide; private readonly side: Glide;
  private readonly c: AudioContext; private readonly size: number; private readonly own: number;
  static make(c: AudioContext, samples: Samples, to: AudioNode, plane: string, wake: string, type: string): Engines | null {
    const big = wake === 'heavy' || wake === 'super' || wake === 'b757', bus = /^(a[23]|bcs)/.test(type), from: [Part, Sample][] = [['idle', 'idle'], ['front', big ? 'bigfront' : bus ? 'busfront' : 'front'], ['rear', big ? 'bigrear' : bus ? 'busrear' : 'rear'], ['glide', 'approach']];
    return from.every(([, s]) => samples.get(s)) ? new Engines(c, samples, to, plane, wake === 'small' ? 1.4 : big ? 0.94 : 1.03, from) : null;
  }
  private constructor(c: AudioContext, samples: Samples, to: AudioNode, plane: string, size: number, from: [Part, Sample][]) {
    this.c = c; this.plane = plane; this.size = size; this.own = 0.97 + (([...plane].reduce((n, l) => n * 31 + l.charCodeAt(0), 7) >>> 0) % 60) / 1000; // no two sound quite alike
    this.out = c.createGain(); this.out.gain.value = 0; this.pan = c.createStereoPanner(); const air = c.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = 0.3; air.connect(this.out).connect(this.pan).connect(to);
    this.loud = new Glide(this.out.gain, 0.14, 0.004); this.high = new Glide(air.frequency, 0.2, 0.01); this.side = new Glide(this.pan.pan, 0.1, 0.01);
    for (const [part, s] of from) { const tap = new Tap(c, air), source = samples.loop(c, s, tap.gain)!; this.parts.push({ part, tap, source, rate: new Glide(source.playbackRate, 0.15, 0.002) }); }
  }
  hear(h: Heard): void {
    const t = this.c.currentTime, m = mix(h), base = this.size * this.own * h.doppler;
    this.loud.set(h.loud * LEVEL, t); this.side.set(h.pan, t);
    this.high.set(Math.max(420, 15000 / (1 + (h.far / 420) ** 1.15)), t); // the air takes the high notes first
    for (const p of this.parts) {
      p.tap.set(m[p.part], t, 0.18);
      p.rate.set(base * (p.part === 'idle' ? 0.86 + h.n * 0.75 : p.part === 'glide' ? 0.94 + h.n * 0.15 : 0.74 + h.n * 0.3), t);
    }
  }
  stop(): void { const t = this.c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.18); for (const p of this.parts) p.source.stop(t + 1.2); setTimeout(() => this.pan.disconnect(), 1400); }
}
