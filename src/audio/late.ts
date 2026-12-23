// Sound takes three seconds to cross a kilometre: what a plane's engines were doing when the sound now arriving left them.
export interface Doing { n: number; reverse: number }
const SPEED = 340, STEP = 0.1, KEPT = 60, MOST = 4.5;

export class Late {
  private readonly past = new Map<string, { t: number[]; n: number[]; reverse: number[]; at: number }>();
  /** Notes what the engines do at `time`, and gives what is heard `far` metres away. */
  hear(id: string, time: number, now: Doing, far: number): Doing {
    let p = this.past.get(id);
    if (!p || time < p.at) { p = { t: [time], n: [now.n], reverse: [now.reverse], at: time }; this.past.set(id, p); return now; }
    p.at = time;
    if (time - p.t[p.t.length - 1]! >= STEP) { p.t.push(time); p.n.push(now.n); p.reverse.push(now.reverse); if (p.t.length > KEPT) { p.t.shift(); p.n.shift(); p.reverse.shift(); } }
    const left = time - Math.min(MOST, far / SPEED); let i = p.t.length - 1; while (i > 0 && p.t[i]! > left) i--;
    const j = i + 1; if (j >= p.t.length) return now;
    const k = Math.max(0, Math.min(1, (left - p.t[i]!) / (p.t[j]! - p.t[i]!))), mix = (a: readonly number[]) => a[i]! + (a[j]! - a[i]!) * k;
    return { n: mix(p.n), reverse: mix(p.reverse) };
  }
  keep(ids: ReadonlySet<string>): void { for (const id of this.past.keys()) if (!ids.has(id)) this.past.delete(id); }
  clear(): void { this.past.clear(); }
}
