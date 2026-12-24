import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { stamped } from '../src/stamp.ts';

it('marks each file with what is in it, so a kept copy is never an old one', () => {
  for (const f of ['/world/land.bin', '/world-sfo/buildings.bin', '/models/b738.flam', '/sounds/road.mp3', '/voices-sfo/index.json']) { expect(existsSync(`public${f}`), f).toBe(true); expect(stamped(f)).toMatch(/\?v=[0-9a-f]{8}(\.\d+)?$/); }
  expect(stamped('/world/land.bin')).not.toBe(stamped('/world/far.webp').replace('far.webp', 'land.bin'));
  expect(stamped('/icon.svg')).toBe('/icon.svg');
});
