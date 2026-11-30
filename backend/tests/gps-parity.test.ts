import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseGps } from '../src/modules/assets/class-fields.js';

// The frontend keeps its own copy of the GPS rules (the packages build separately).
// Loaded by path so the backend's type check does not pull in frontend files.
const frontendGps = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/lib/gps.ts')).href;

const CASES = [
  '-0.0917, 34.7680', '-0.0917,34.768', ' -0.09170123456 34.76795612 ', '+1.5,-2', '0, 0', '90, 180', '-90, -180',
  '90.0001, 0', '0, 180.5', '91, 34', '-0.09, 181', '1.2.3, 4', '1,2,3', '34.7', '', '   ', 'abc, def',
  '0°05′S 34°45′E', 'near the river', '1234, 5', '.5, .5', '5., 5.', '1e1, 2', '−0.09, 34.7', '-0.09 , 34.7', '-0.09\t34.7',
];

describe('frontend and backend read GPS the same way (#48)', () => {
  it('agrees on every case', async () => {
    const front = (await import(frontendGps)) as { parseGps: (raw: string) => string | null };
    for (const raw of CASES) expect(front.parseGps(raw), JSON.stringify(raw)).toBe(parseGps(raw));
  });

  it('includes cases each side accepts and rejects', () => {
    expect(CASES.some((c) => parseGps(c) !== null)).toBe(true);
    expect(CASES.some((c) => parseGps(c) === null)).toBe(true);
  });
});
