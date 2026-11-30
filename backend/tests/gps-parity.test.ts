import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseGps, parseGpsList } from '../src/modules/assets/class-fields.js';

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

  it('agrees on which boundary corner lists are valid (#58)', async () => {
    const front = (await import(frontendGps)) as { gpsListProblems: (text: string, limits: { min: number; max: number }) => string[] };
    const limits = { min: 3, max: 26 };
    const p = '-0.1, 34.7';
    const lists = [
      '', '\n\n', [p, p, p].join('\n'), [p, p, p, ''].join('\n'), [p, p].join('\n'), [p, '', p, p].join('\n'), ['', p, p, p].join('\n'),
      [p, p, 'near the river'].join('\n'), [p, p, '91, 34'].join('\n'), Array(26).fill(p).join('\n'), Array(27).fill(p).join('\n'), ` ${p} \r\n${p}\r\n${p}`,
    ];
    for (const text of lists) {
      const back = parseGpsList(text, { label: 'Corners', points: { shown: 4, ...limits } });
      expect(front.gpsListProblems(text, limits).length === 0, JSON.stringify(text)).toBe('points' in back);
    }
  });
});
