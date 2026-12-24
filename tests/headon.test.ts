import { describe, expect, it } from 'vitest';
import { beforeRunway, headOn } from '../src/sim/headon.ts';
import { NODES, STANDS } from '../src/sim/network.ts';
import { choices } from '../src/sim/routes.ts';

const claim = (id: string, held: string[], ahead: string[]) => ({ id, held: new Set(held), ahead });
describe('two planes in one lane', () => {
  it('meet when each needs where the other stands', () => { expect(headOn(claim('OUT', ['z1'], ['z2', 'z3']), claim('IN', ['z3'], ['z2', 'z1']))).toBe(true); });
  it('do not when one can get out of the way first', () => {
    expect(headOn(claim('OUT', ['z1'], ['z2', 'z3']), claim('IN', ['z4'], ['z3', 'z2', 'z1']))).toBe(false);
    expect(headOn(claim('OUT', ['z1'], ['z2']), claim('IN', ['z8'], ['z9']))).toBe(false);
  });
});

describe('ways out of a jam', () => {
  it('a plane stuck between two runways keeps no ground beyond the next one', () => {
    expect(beforeRunway(['n:H:T', 'n:mT', 'x:210', 'n:B1249'])).toEqual(['n:H:T', 'n:mT']); expect(beforeRunway(['n:B42'])).toEqual(['n:B42']);
  });
  it('a plane already at the turn for its gate goes straight in, not round the field and back', () => {
    const to = STANDS['32']!.node; expect(NODES[to]).toBeDefined();
    expect(choices({ from: to, heading: 0, to, span: 35 }, 'Gate 32')).toMatchObject([{ target: to, route: { legs: [], nodes: [to], length: 0 } }]);
  });
});
