import { describe as group } from 'vitest';

process.env.AIRPORT = 'ksfo';
const { extras } = await import('./extras.ts');
group('made-up flights at ksfo', () => extras(16));
