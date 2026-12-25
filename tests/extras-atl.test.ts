import { describe as group } from 'vitest';

process.env.AIRPORT = 'katl';
const { extras } = await import('./extras.ts');
group('made-up flights at katl', () => extras(14));
