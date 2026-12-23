// How much a slow computer is asked to draw. On automatic it goes down a step at a time while frames come slowly.

/** Pixels drawn for each one on the page (on a sharp screen, and on an ordinary one), and how early things far off turn plain. */
export const STEPS = [{ sharp: 2, plain: 1, detail: 1 }, { sharp: 1.5, plain: 1, detail: 0.9 }, { sharp: 1.2, plain: 0.85, detail: 0.75 }, { sharp: 1, plain: 0.75, detail: 0.6 }, { sharp: 0.8, plain: 0.55, detail: 0.45 }] as const;
export const ratioAt = (step: number, device: number): number => { const s = STEPS[step]!; return Math.min(device, device < 1.4 ? s.plain * Math.max(1, device) : s.sharp); };

/** Frames a second below which it steps down, and below which it steps down twice. */
const SLOW = 48, CRAWL = 22, WINDOW = 1.6, REST = 2.5;
export class Pace {
  private rest = REST; private time = 0; private frames = 0; private worst = 0;
  /** Takes the seconds since the last frame; answers how many steps to go down. */
  feed(dt: number): number {
    if (this.rest > 0) { this.rest -= Math.min(dt, 0.6); return 0; } // while things load and compile
    this.time += dt; this.frames++; this.worst = Math.max(this.worst, dt);
    if (this.time - this.worst < WINDOW || this.frames < 4) return 0;
    const rate = (this.frames - 1) / (this.time - this.worst); // one long frame is a hiccup, or a tab that was away
    this.time = this.frames = this.worst = 0; if (rate >= SLOW) return 0;
    this.rest = REST; return rate < CRAWL ? 2 : 1;
  }
}
