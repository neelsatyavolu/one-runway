import { describe as group } from 'vitest';

process.env.AIRPORT = 'ksan';
const { ways } = await import('./ways.ts');
group('the ways in at ksan', () => ways());
