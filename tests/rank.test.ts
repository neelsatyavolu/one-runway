import { expect, it } from 'vitest';
import { career, grade, rankOf, wanting } from '../src/ui/rank.ts';

it('lights a lamp at 70, 100 and 130 per cent of the target', () => {
  expect([0, 699, 700, 1000, 1299, 1300].map((s) => grade(s, 1000))).toEqual([0, 0, 1, 2, 2, 3]);
  expect([-50, 700, 1300].map((s) => wanting(s, 1000))).toEqual([750, 300, null]);
});
it('counts a career in movements', () => {
  expect([0, 49, 50, 500, 3000, 9999].map((n) => rankOf(n).name)).toEqual(['Trainee', 'Trainee', 'Ground controller', 'Certified controller', 'Tower manager', 'Tower manager']);
  expect(rankOf(49).left).toBe(1); expect(rankOf(3000).next).toBeNull(); expect(career(1)).toBe('Trainee. 1 movement, 49 to ground controller.');
});
