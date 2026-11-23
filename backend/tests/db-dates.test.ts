import { describe, it, expect } from 'vitest';
import { db } from './helpers.js';

describe('date columns', () => {
  it('come back as plain calendar days, not instants shifted by the server time zone', async () => {
    const prev = process.env.TZ;
    const r = await db.raw("SELECT '2026-11-23'::date AS d, now() AS t");
    expect(r.rows[0].d).toBe('2026-11-23');
    expect(r.rows[0].t).toBeInstanceOf(Date); // timestamps are unchanged
    expect(process.env.TZ).toBe(prev);
  });
});
