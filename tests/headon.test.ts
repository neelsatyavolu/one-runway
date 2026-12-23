import { describe, expect, it } from 'vitest';
import { headOn } from '../src/sim/headon.ts';

const claim = (id: string, held: string[], ahead: string[]) => ({ id, held: new Set(held), ahead });
describe('two planes in one lane', () => {
  it('meet when each needs where the other stands', () => { expect(headOn(claim('OUT', ['z1'], ['z2', 'z3']), claim('IN', ['z3'], ['z2', 'z1']))).toBe(true); });
  it('do not when one can get out of the way first', () => {
    expect(headOn(claim('OUT', ['z1'], ['z2', 'z3']), claim('IN', ['z4'], ['z3', 'z2', 'z1']))).toBe(false);
    expect(headOn(claim('OUT', ['z1'], ['z2']), claim('IN', ['z8'], ['z9']))).toBe(false);
  });
});
