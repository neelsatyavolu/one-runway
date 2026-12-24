// Smooth jazz in the background. It gives way whenever somebody is on the radio, plays on unheard, and comes back once the frequency is clear.
import { stamped } from '../stamp.ts';

/** Prepared by tools/music.py, which says who made them. */
export const TRACKS = ['speakeasy', 'sax-and-piano', 'uni', 'low-slow-funk', 'late-autumn-sky', 'jazz-funk-groove'] as const;
export type Track = (typeof TRACKS)[number];
/** Seconds the frequency must be clear before the music returns, so that it does not bob up between a call and its answer. */
export const CLEAR = 1.6;
/** How quickly it goes and how slowly it returns: time constants, seconds. */
const AWAY = 0.13, BACK = 0.75;
/** Seconds between two tracks, and before trying again when one would not load. */
const REST = 2.5, RETRY = 30;
/** The slider at full: the music stays under the engines. */
const FULL = 0.9;

/** Whether the music may be heard, given when somebody last spoke. */
export class Turn {
  private last = -Infinity;
  /** `t` in seconds. */
  heard(t: number, spoken: boolean): boolean { if (spoken) this.last = t; return !spoken && t - this.last >= CLEAR; }
}
/** Every track once, in a new order, never beginning with the one that has just ended. */
export function shuffled(after: Track | null, random: () => number = Math.random): Track[] {
  const all = TRACKS.map((k) => ({ k, at: random() })).sort((a, b) => a.at - b.at).map((q) => q.k);
  return all[0] === after ? [...all.slice(1), all[0]] : all;
}

export class Music {
  private readonly ctx: AudioContext; private readonly gain: GainNode; private readonly turn = new Turn();
  private queue: Track[] = []; private last: Track | null = null; private level = 0; private to = 0; private busy = false; private next = 0;

  constructor(ctx: AudioContext, out: AudioNode) { this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(out); }
  /** 0 to 1; at 0 nothing is loaded. */
  set(level: number): void { this.level = level * FULL; }
  /** Called every frame. `spoken`: somebody is on the radio or about to be. */
  update(spoken: boolean): void {
    const t = this.ctx.currentTime, to = this.turn.heard(t, spoken) ? this.level : 0;
    if (to !== this.to) { this.gain.gain.setTargetAtTime(to, t, to < this.to ? AWAY : BACK); this.to = to; }
    if (this.level && !this.busy && t >= this.next) void this.play();
  }
  private async play(): Promise<void> {
    this.busy = true;
    if (!this.queue.length) this.queue = shuffled(this.last);
    const k = this.last = this.queue[0]!; this.queue = this.queue.slice(1);
    try {
      const r = await fetch(stamped(`/music/${k}.mp3`)); if (!r.ok) throw new Error(`${k}: ${r.status}`);
      const s = this.ctx.createBufferSource(); s.buffer = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(await r.arrayBuffer());
      s.connect(this.gain); s.onended = () => { s.disconnect(); this.rest(REST); }; s.start();
    } catch (e) { console.warn('music:', e); this.rest(RETRY); }
  }
  private rest(seconds: number): void { this.busy = false; this.next = this.ctx.currentTime + seconds; }
}
