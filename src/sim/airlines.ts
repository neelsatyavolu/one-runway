// Who flies here, from where and with what.
import { CODE } from './airport.ts';

/** Where an airline parks: a part of the airport, as the stands name it. */
export type Area = string;
export interface Line { code: string; call: string; area: Area; share: number; heavy?: boolean; types: readonly (readonly [string, number])[] }

/** Paint codes and types all have a finished livery (checked by tests/assets.test.ts). */
const KSAN: readonly Line[] = [
  { code: 'SWA', call: 'Southwest', area: 'T1', share: 34, types: [['b737', 5], ['b738', 4], ['b38m', 5]] },
  { code: 'JBU', call: 'JetBlue', area: 'T1', share: 4, types: [['a320', 2], ['a321', 3], ['a21n', 1]] },
  { code: 'FFT', call: 'Frontier', area: 'T1', share: 3, types: [['a20n', 3], ['a21n', 2]] },
  { code: 'MXY', call: 'Breeze', area: 'T1', share: 3, types: [['bcs3', 1]] },
  { code: 'SCX', call: 'Sun Country', area: 'T1', share: 1, types: [['b738', 1]] },
  { code: 'ASA', call: 'Alaska', area: 'T2', share: 14, types: [['b739', 4], ['b39m', 4], ['b738', 2], ['b38m', 1], ['e75l', 5]] },
  { code: 'UAL', call: 'United', area: 'T2', share: 11, types: [['a319', 2], ['a320', 3], ['b738', 3], ['b739', 4], ['b39m', 3], ['b752', 1], ['a21n', 1]] },
  { code: 'DAL', call: 'Delta', area: 'T2', share: 11, types: [['a321', 4], ['a21n', 3], ['b739', 2], ['bcs3', 2], ['b752', 2], ['a320', 1]] },
  { code: 'AAL', call: 'American', area: 'T2', share: 9, types: [['a321', 5], ['b738', 4], ['b38m', 2], ['a319', 1], ['a21n', 1]] },
  { code: 'WJA', call: 'WestJet', area: 'T1', share: 1, types: [['b38m', 1], ['b738', 1]] },
  { code: 'ACA', call: 'Air Canada', area: 'T1', share: 2, types: [['bcs3', 2], ['b38m', 1]] },
  { code: 'AMX', call: 'Aeromexico', area: 'T2', share: 1, types: [['b38m', 1]] },
  { code: 'HAL', call: 'Hawaiian', area: 'T2', share: 2, heavy: true, types: [['a332', 1]] },
  { code: 'BAW', call: 'Speedbird', area: 'T2', share: 2, heavy: true, types: [['b772', 1]] },
  { code: 'DLH', call: 'Lufthansa', area: 'T2', share: 2, heavy: true, types: [['a359', 1]] },
  { code: 'JAL', call: 'Japan Air', area: 'T2', share: 2, heavy: true, types: [['b788', 1]] },
  { code: 'KLM', call: 'KLM', area: 'T2', share: 1, heavy: true, types: [['b789', 1]] },
  { code: 'FDX', call: 'FedEx', area: 'cargo', share: 2, heavy: true, types: [['b763', 1]] },
  { code: 'EJA', call: 'ExecJet', area: 'ga', share: 3, types: [['c68a', 2], ['e55p', 1]] },
];
const KSFO: readonly Line[] = [];
export const AIRLINES = CODE === 'ksfo' ? KSFO : KSAN;
