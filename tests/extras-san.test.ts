import { describe as group } from 'vitest';

process.env.AIRPORT = 'ksan';
const { extras } = await import('./extras.ts');
group('made-up flights at ksan', () => extras(10));
