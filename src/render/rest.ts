// A paused picture is not drawn over and over: that only warms the machine and empties the battery.

/** Frames drawn after the last change, for things still settling, and how often it looks again in case something loaded late: by then only a few frames are asked for in a second. */
const SETTLE = 90, AGAIN = 8;
export class Rest {
  private seen: readonly number[] = []; private quiet = 0;
  /** True when this frame would look just like the last one. `state` is everything the picture depends on. */
  idle(paused: boolean, state: readonly number[]): boolean {
    const same = paused && state.length === this.seen.length && state.every((v, i) => v === this.seen[i]);
    this.seen = state; this.quiet = same ? this.quiet + 1 : 0;
    return this.quiet > SETTLE && this.quiet % AGAIN !== 0;
  }
  /** Settled: nothing would change. */
  get still(): boolean { return this.quiet > SETTLE; }
  wake(): void { this.quiet = 0; }
}
