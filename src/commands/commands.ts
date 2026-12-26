// What the controller can say to a plane right now, and what the pilot answers.
import { isHeavy } from '../sim/aircraft.ts';
import { BASE, milesOut, moveTo, moves } from '../sim/approach.ts';
import { CONNECTORS, lineNamed, readOut } from '../sim/network.ts';
import { hasten } from '../sim/drive.ts';
import { atCrossing, farSide, turnedOff } from '../sim/exits.ts';
import { named } from '../sim/offers.ts';
import type { Choice } from '../sim/routes.ts';
import { type Plane, type SpeedMode, TAXIING } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';

export type CommandId =
  | 'land' | 'slow' | 'normal' | 'fast' | 'extend' | 'turn' | 'around'
  | 'exit' | 'expedite' | 'taxi' | 'hold' | 'continue' | 'cross'
  | 'lineup' | 'takeoff' | 'immediate' | 'cancel';

export interface Command {
  id: CommandId;
  label: string;
  /** Always the same key for the same command, so hands can learn it. */
  key: string;
  main?: boolean;
  /** Opens a list (exits or routes) instead of acting at once. */
  opens?: 'exits' | 'routes';
  danger?: boolean;
}

const C = (id: CommandId, key: string, label: string, more: Partial<Command> = {}): Command => ({ id, key, label, ...more });

export function commandsFor(world: World, p: Plane): Command[] {
  const out: Command[] = [];
  const speeds = () => {
    if (p.speedMode !== 'slow') out.push(C('slow', '2', 'Slow down'));
    if (p.speedMode !== 'fast') out.push(C('fast', '3', 'Speed up'));
    if (p.speedMode !== 'normal') out.push(C('normal', '4', 'Normal speed'));
  };
  switch (p.phase) {
    case 'pattern': {
      if (!p.cleared) out.push(C('land', '1', 'Clear to land', { main: milesOut(p) < 7 }));
      speeds();
      const can = moves(p);
      if (can?.longer) out.push(C('extend', '5', can.kind === 'straight' ? 'S-turns for spacing' : 'Extend approach'));
      if (can?.shorter) out.push(C('turn', '6', 'Turn in now'));
      if (p.exit) out.push(C('exit', '7', p.exitChosen ? `Exit ${p.exit}` : 'Choose exit', { opens: 'exits' }));
      break;
    }
    case 'final':
      if (!p.cleared) out.push(C('land', '1', 'Clear to land', { main: true }));
      if (milesOut(p) > 3) speeds();
      out.push(C('exit', '7', p.exitChosen ? `Exit ${p.exit}` : 'Choose exit', { opens: 'exits' }));
      if (p.exit) out.push(C('taxi', '8', p.routed ? 'Change route' : 'Taxi route', { opens: 'routes' }));
      out.push(C('around', '9', 'Go around', { danger: true }));
      break;
    case 'flare': case 'rollout':
      if (!turnedOff(p)) out.push(C('exit', '7', 'Choose exit', { opens: 'exits', main: !p.exitChosen }));
      if (!p.hustle && !turnedOff(p)) out.push(C('expedite', '2', 'Expedite'));
      out.push(C('taxi', '8', p.routed ? 'Change route' : 'Taxi route', { opens: 'routes' }));
      break;
    case 'taxiIn': case 'taxiOut': case 'crossing': {
      const met = world.meetings.with(p.id), next = p.phase !== 'crossing' && (p.routed || world.scenario.assist) && atCrossing(p);
      if (next) out.push(C('cross', '1', 'Cross runway', { main: p.v < 1 }));
      if (p.phase !== 'crossing') {
        out.push(C('taxi', '8', p.routed ? 'Change route' : 'Taxi to gate', { opens: 'routes', main: !p.routed && p.arrival && !next }));
        out.push(p.holdPosition ? C('continue', '2', 'Continue', { main: true }) : C('hold', '2', met ? `Hold for ${met}` : 'Hold position', { main: !!met }));
        if (p.routed && !p.hustle && !p.holdPosition) out.push(C('expedite', '3', 'Expedite'));
      }
      break;
    }
    case 'ready': out.push(C('taxi', '8', 'Taxi to runway', { opens: 'routes', main: true })); break;
    case 'holding':
      out.push(C('takeoff', '1', 'Cleared for takeoff', { main: true }), C('lineup', '2', 'Line up and wait'), C('immediate', '3', 'Immediate takeoff'));
      break;
    case 'entering': case 'lined':
      if (!p.takeoff) out.push(C('takeoff', '1', 'Cleared for takeoff', { main: true }), C('immediate', '3', 'Immediate takeoff'));
      else out.push(C('cancel', '9', 'Cancel takeoff', { danger: true }));
      break;
    default: break;
  }
  return out;
}

const SPEED_TALK: Record<SpeedMode, [string, string]> = {
  slow: ['reduce to final approach speed', 'slowing'],
  normal: ['resume normal speed', 'normal speed'],
  fast: ['keep your speed up', 'keeping it up'],
};

export interface Reply { ok: boolean; text: string }

const early = (p: Plane): boolean => p.arrival && p.phase !== 'taxiIn' && !turnedOff(p);
/** Sends a plane on its way over the ground, or keeps the way for when it is off the runway. */
export function route(world: World, p: Plane, pick: Choice): void {
  if (!early(p)) { world.assign(p, pick.route); return; }
  world.chosenIn.set(p.id, pick.route); p.routed = true; if (p.exit) p.exitChosen = true; // the way goes with its exit, so the pilot keeps to it
  if (p.phase === 'rollout') world.buildRollout(p);
}

/** Say it. `choice` is an exit for 'exit', or a route id for 'taxi'. */
export function give(world: World, p: Plane, id: CommandId, choice?: string): Reply {
  if (!commandsFor(world, p).some((c) => c.id === id)) return { ok: false, text: 'Not possible now' };
  const end = p.rwy, me = p.id;
  const said = (tower: string, pilot: string, ok = true): Reply => {
    world.tell(p, `${me}, ${tower}`);
    const text = `${pilot[0]!.toUpperCase()}${pilot.slice(1)}, ${me}`;
    world.say(p, text);
    return { ok, text };
  };
  p.asked = world.time;
  switch (id) {
    case 'land':
      p.cleared = true;
      p.exit ??= world.usualExit(p);
      return said(`runway ${end}, cleared to land`, `cleared to land ${end}`);
    case 'slow': case 'normal': case 'fast': {
      p.speedMode = id;
      const [t, r] = SPEED_TALK[id];
      return said(t, r);
    }
    case 'extend': {
      const { kind, longer } = moves(p)!; moveTo(p, kind, longer!);
      return kind === 'downwind' ? said('extend your downwind', 'extending') : kind === 'join' ? said('vectors for spacing', 'vectors for spacing') : said('make s-turns for spacing', 'making s-turns');
    }
    case 'turn': {
      const { kind, shorter } = moves(p)!; moveTo(p, kind, shorter!);
      return kind === 'downwind' ? said('turn base now', 'turning base') : said('turn in, direct to final', 'direct to final');
    }
    case 'around':
      world.goAround(p, `${me} sent around`, -40);
      world.tell(p, `${me}, go around`);
      return { ok: true, text: `Going around, ${me}` };
    case 'exit': {
      if (!choice || !CONNECTORS[choice]) return { ok: false, text: 'No such exit' };
      const possible = world.exits(p, p.hustle ? 2.8 : 2.4).some((e) => e.id === choice);
      if (!possible) return said(`exit at ${choice}`, `unable ${choice}, too fast`, false);
      world.takeExit(p, choice); p.exitChosen = true;
      if (p.phase === 'rollout') world.buildRollout(p);
      return said(`exit at ${choice}`, `${choice}`);
    }
    case 'expedite':
      p.hustle = true;
      if (TAXIING.has(p.phase)) { if (p.drive) hasten(p.drive); return said('keep your speed up', 'expediting'); }
      if (p.phase === 'rollout') {
        const sooner = p.exitChosen ? undefined : world.exits(p, 2.7)[0];
        if (sooner && !world.blocks.ownerOf(`n:H:${sooner.id}`)) world.takeExit(p, sooner.id);
        world.buildRollout(p);
      }
      return said('expedite off the runway', 'expediting');
    case 'taxi': {
      const list = world.taxiChoices(p), pick = list.find((c) => c.id === choice) ?? (choice ? named(world, p, choice) : list[0]);
      if (!pick) return { ok: false, text: 'That route is no longer open' };
      if (!early(p)) {
        const by = world.routeBlocked(p, pick.route);
        if (by) return { ok: false, text: `Blocked by ${by}: they would meet head-on` };
      }
      const words = readOut(pick.route.via.filter((v) => !/^(T\d|cross)/.test(v)));
      route(world, p, pick);
      const by = words ? ` via ${words}` : '';
      return said(p.arrival ? `taxi to gate ${p.stand}${by}` : `runway ${p.rwy} at ${pick.target.slice(2)}, taxi${by}`, words ? `via ${words}` : p.arrival ? `gate ${p.stand}` : `runway ${p.rwy}`);
    }
    case 'hold': p.holdPosition = true; return said('hold position', 'holding');
    case 'continue': p.holdPosition = false; return said('continue', 'continuing');
    case 'cross': {
      const over = farSide(p)!, line = lineNamed(CONNECTORS[over.slice(2)]!.line), what = world.inUse(line), roll = world.rollingAt(p, line); if (roll) return said(`cross runway ${what}`, `unable, ${roll.id} is taking off`, false);
      const met = world.blocks.blocker(`n:${over}`, me); if (met) return said(`cross runway ${what}`, `unable, ${met} is in the way at ${over.slice(2)}`, false);
      world.cross(p); return said(`cross runway ${what}`, `crossing ${what}`);
    }
    case 'lineup': world.startEntering(p); return said(`runway ${end}, line up and wait`, `line up and wait ${end}`);
    case 'takeoff':
      p.takeoff = true;
      return said(`runway ${end}, cleared for takeoff`, `cleared for takeoff ${end}`);
    case 'immediate':
      if (isHeavy(p.type.wake) && p.phase === 'holding') return said(`runway ${end}, cleared immediate takeoff`, 'unable immediate, we need a moment', false);
      p.takeoff = true; p.hustle = true; p.delay = Math.min(p.delay, 0.6);
      return said(`runway ${end}, cleared immediate takeoff`, `rolling ${end}`);
    case 'cancel':
      return world.cancelTakeoff(p) ? said('hold position, cancel takeoff', 'holding position') : said('cancel takeoff, line up and wait', 'lining up and waiting');
  }
}
export const DEFAULT_BASE = BASE;
