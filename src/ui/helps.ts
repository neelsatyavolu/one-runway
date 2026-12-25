// What the assistant's settings are called.
import type { Help } from '../sim/assistant.ts';

export const HELPS: Readonly<Record<Help, { name: string; /** The first part stands alone where there is little room. */ short: readonly [string, string]; about: string }>> = {
  off: { name: 'Off', short: ['No assistant', ''], about: 'You do everything yourself.' },
  ground: { name: 'Taxiing', short: ['Assistant', ': taxiing'], about: 'The assistant sends planes to their gates and to the runway. Landings, takeoffs and crossings are yours.' },
  landings: { name: 'Taxiing and landings', short: ['Assistant +', ' landings'], about: 'The assistant sees to taxiing and landings. Takeoffs and crossings are yours.' },
};
