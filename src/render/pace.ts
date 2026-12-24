// How much a slow computer is asked to draw. On automatic it goes down a step at a time while frames come slowly, and
// back up once they have come freely for a while: the machine may only have been busy with something else.

/** Pixels drawn for each one on the page (on a sharp screen, and on an ordinary one), and how early things far off turn plain. */
export const STEPS = [{ sharp: 2, plain: 1, detail: 1 }, { sharp: 1.5, plain: 1, detail: 0.9 }, { sharp: 1.2, plain: 0.85, detail: 0.75 }, { sharp: 1, plain: 0.75, detail: 0.6 }, { sharp: 0.8, plain: 0.55, detail: 0.45 }] as const;
export const ratioAt = (step: number, device: number): number => { const s = STEPS[step]!; return Math.min(device, device < 1.4 ? s.plain * Math.max(1, device) : s.sharp); };

/** Frames a second below which it steps down, and below which it steps down twice. */
const SLOW = 48, CRAWL = 22, WINDOW = 1.6, REST = 2.5;
/** Frames a second that count as free, how long before a step up is tried, how soon it must fail to have been a mistake, and how much longer the next wait then is. */
const FREE = 57, CALM = 30, TRIAL = 15, LONGER = 3;
export class Pace {
  private rest = REST; private calm = 0; private wait = CALM; private since = Infinity; private time = 0; private frames = 0; private worst = 0;
  /** Takes the seconds since the last frame, and whether there is a better step to go back to; answers how many steps to go down, or -1 for one up. */
  feed(dt: number, better = false): number {
    this.since += Math.min(dt, 0.6);
    if (this.rest > 0) { this.rest -= Math.min(dt, 0.6); return 0; } // while things load and compile
    this.time += dt; this.frames++; this.worst = Math.max(this.worst, dt);
    if (this.time - this.worst < WINDOW || this.frames < 4) return 0;
    const rate = (this.frames - 1) / (this.time - this.worst); // one long frame is a hiccup, or a tab that was away
    const took = this.time; this.time = this.frames = this.worst = 0;
    if (rate >= SLOW) {
      this.calm = better && rate >= FREE ? this.calm + took : 0; if (this.calm < this.wait) return 0;
      this.calm = this.since = 0; this.rest = REST; return -1;
    }
    if (this.since < TRIAL) this.wait *= LONGER; this.calm = 0; this.since = Infinity;
    this.rest = REST; return rate < CRAWL ? 2 : 1;
  }
}
