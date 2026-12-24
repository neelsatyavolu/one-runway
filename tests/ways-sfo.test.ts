import { describe as group } from 'vitest';

process.env.AIRPORT = 'ksfo';
const { ways } = await import('./ways.ts');
group('the ways in at ksfo', () => ways());
