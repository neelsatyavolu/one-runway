// What a plane is doing, in the fewest words.
import { milesOut } from '../sim/approach.ts';
import { KT } from '../sim/aircraft.ts';
import { called } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';

export interface Line { state: string; figure: string; side: string; wants: boolean; cleared: boolean }
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function describe(p: Plane): Line {
  const line = (state: string, figure = '', side = '', wants = false, cleared = false): Line => ({ state, figure: called(figure), side: called(side), wants, cleared });
  const waited = p.waiting > 8 ? minutes(p.waiting) : '';
  switch (p.phase) {
    case 'pattern': case 'final': {
      const mi = Math.max(0, milesOut(p));
      const name = p.phase === 'final' ? 'On final' : p.speedMode === 'slow' ? 'Slowed' : p.speedMode === 'fast' ? 'Sped up' : 'Inbound';
      return line(name, `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} nm`, p.cleared ? 'Cleared' : p.phase === 'final' ? 'Not cleared' : `Gate ${p.stand}`, p.phase === 'final' && !p.cleared, p.cleared);
    }
    case 'flare': return line('Touching down', '', p.exit ? `Exit ${p.exit}` : '', false, true);
    case 'rollout': return line('Slowing', `${Math.round(p.v / KT)} kt`, `Exit ${p.exit}`, false, true);
    case 'goaround': return line('Going around', '', '');
    case 'taxiIn': {
      const wants = p.waiting > 0 && p.v < 0.3;
      if (wants) return line(p.routed ? 'Ready to cross' : `Wants gate ${p.stand}`, waited, `Gate ${p.stand}`, true);
      const held = p.holdPosition || p.blockedBy && p.v < 0.3;
      return line(p.holdPosition ? 'Holding' : held ? `Behind ${p.blockedBy}` : p.hustle && p.routed ? `Expediting to ${p.stand}` : `To gate ${p.stand}`, held ? p.stand : '', p.routed ? '' : 'No route', !p.routed);
    }
    case 'crossing': return line('Crossing', '', p.arrival ? `Gate ${p.stand}` : '', false, true);
    case 'parked': return line('At the gate', p.stand);
    case 'gate': return line(p.due < 1e8 ? 'Pushes back soon' : 'Boarding', p.stand);
    case 'push': return line('Pushing back', p.stand);
    case 'ready': return line(p.delay < 0 ? 'Wants to taxi' : 'Starting engines', waited, `Gate ${p.stand}`, p.delay < 0 && !p.routed);
    case 'taxiOut': return p.waiting > 0 && p.v < 0.3 ? line('Ready to cross', waited, '', true) : line(p.holdPosition ? 'Holding' : p.blockedBy && p.v < 0.3 ? 'In line' : p.hustle ? 'Expediting' : 'Taxiing', p.drive?.nodes.at(-1)?.id.slice(2) ?? '');
    case 'holding': return line('Ready to go', waited, p.drive?.nodes.at(-1)?.id.slice(2) ?? '', true);
    case 'entering': return line(p.blockedBy && p.v < 0.3 ? `Behind ${p.blockedBy}` : p.takeoff ? 'Rolling on' : 'Lining up', '', p.takeoff ? 'Cleared' : '', false, p.takeoff);
    case 'lined': return line(p.takeoff ? 'Spooling up' : 'Lined up', waited, p.takeoff ? 'Cleared' : 'Not cleared', !p.takeoff, p.takeoff);
    case 'roll': return line('Taking off', `${Math.round(p.v / KT)} kt`, 'Cleared', false, true);
    case 'climb': return line('Climbing', `${Math.round(p.alt / 0.3048 / 100) * 100} ft`);
  }
}
export const inBay = (p: Plane): 'in' | 'out' | null =>
  p.phase === 'gate' || p.phase === 'parked' || (p.phase === 'climb' && p.alt > 350) ? (p.phase === 'gate' && p.due < 1e8 ? 'out' : null) : p.arrival ? 'in' : 'out';
