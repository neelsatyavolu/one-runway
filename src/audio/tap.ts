// A volume that costs nothing while it is shut. What is not plugged in is not worked out at all.

/** Quieter than this is silence. */
const SHUT = 0.0015;
/** A value that glides over tenths of a second is worked out some hundreds of times a second, not once for every sample. */
export function gliding(p: AudioParam): AudioParam { try { p.automationRate = 'k-rate'; } catch { /* some are so from the start, and may not be changed */ } return p; }

export class Tap {
  readonly gain: GainNode; private readonly to: AudioNode;
  private open = false; private want = 0; private since = 0;
  constructor(c: BaseAudioContext, to: AudioNode) { this.gain = c.createGain(); this.gain.gain.value = 0; gliding(this.gain.gain); this.to = to; }
  /** Glides to `level` from time `t` on; `slow` is the time constant. */
  set(level: number, t: number, slow: number): void {
    const want = level < SHUT ? 0 : level;
    if (want && !this.open) { this.gain.connect(this.to); this.open = true; }
    if (Math.abs(want - this.want) > want * 0.004 || (want === 0) !== (this.want === 0)) { this.gain.gain.setTargetAtTime(want, t, slow); if (!want) this.since = t; this.want = want; }
    if (!want && this.open && t - this.since > slow * 8) { this.gain.disconnect(); this.open = false; }
  }
  close(): void { this.gain.disconnect(); this.open = false; }
}
/** A setting that is only passed on when it has changed by enough to be heard. */
export class Glide {
  private last = NaN; private readonly p: AudioParam; private readonly slow: number; private readonly step: number;
  constructor(p: AudioParam, slow: number, step: number) { this.p = gliding(p); this.slow = slow; this.step = step; }
  set(v: number, t: number): void { if (Math.abs(v - this.last) <= this.step * Math.max(1e-6, Math.abs(v))) return; this.last = v; this.p.setTargetAtTime(v, t, this.slow); }
}
