// How often the picture is drawn. A screen can ask for 120 frames a second and more; past 60 they only warm the machine, and where
// nothing on the screen moves by more than a pixel or so between two frames, half of those look the same.

/** Frames a second: at most, with little movement, and while everything stands still. */
export const FULL = 60, CALM = 30, ASLEEP = 4;
/** Pixels of the screen a second above which every one of the 60 is drawn. */
export const BRISK = 60;
/** Seconds of full speed after the player last touched anything. */
const AWAKE = 0.6;
export class Beat {
  /** Draw as often as the screen can show it. */
  free = false;
  private last = -Infinity; private until = 0;
  /** The player is doing something: whatever comes of it should come smoothly. */
  wake(now: number): void { this.until = now + AWAKE * 1000; }
  /** Is it time? `brisk`: how fast the fastest thing on the screen moves, in its pixels a second; `asleep`: nothing changes at all. */
  due(now: number, brisk: number, asleep: boolean): boolean {
    const full = this.free ? Infinity : FULL, rate = now < this.until ? full : asleep ? ASLEEP : this.free || brisk > BRISK ? full : CALM;
    // the screen's own beat comes a little early or late, and one of 75 or 90 a second is left as it is
    if (now >= this.last && now - this.last < 1000 / rate - 6.2) return false;
    this.last = now; return true;
  }
}
