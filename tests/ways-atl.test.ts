import { describe as group } from 'vitest';

process.env.AIRPORT = 'katl';
const { ways } = await import('./ways.ts');
group('the ways in at katl', () => ways());
