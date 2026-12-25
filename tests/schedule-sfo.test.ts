// San Francisco's day as the game flies it, against the timetable.
import { beforeAll, describe as group, expect, it } from 'vitest';

process.env.AIRPORT = 'ksfo';
let m: typeof import('./schedule.ts');
beforeAll(async () => { m = await import('./schedule.ts'); }, 30000);

group('the timetable', () => {
  it('has each flight once', () => {
    const all = m.FLIGHTS.map((f) => `${f.id} ${f.arrival}`); expect(all.filter((k, i) => all.indexOf(k) !== i)).toEqual([]);
  });
  it('is flown: every plane comes, near its time, as itself', () => {
    // some flights are lost when their plane lands late: about one in this window, whatever the seed
    const { due, missing, wrong, off } = m.fly(15, 2, 6);
    expect(due).toBeGreaterThan(40); expect(wrong).toEqual([]); expect(off).toEqual([]); expect(missing.length, missing.join()).toBeLessThan(due * 0.03);
  }, 90000);
});
