import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSignOut, getSignOut, listSignOuts } from '../src/modules/assets/assets.service.js';
import { currentOpenPeriod } from '../src/modules/core/core.service.js';
import { generatePaymentSchedule } from '../src/modules/legal_registers/legal.service.js';
import { eatStamp } from '../src/utils/conventions.js';
import { ctxFor, db, DEMO, prepare } from './helpers.js';

beforeAll(prepare);

describe('Postgres date columns', () => {
  it('come back as the plain YYYY-MM-DD string, whatever the process time zone', async () => {
    const { rows } = await db.raw(`SELECT '2026-12-05'::date AS d, NULL::date AS n`);
    expect(rows[0].d).toBe('2026-12-05');
    expect(rows[0].n).toBeNull();
  });

  describe('sign-out expected return date', () => {
    let assetId: string;
    let openedPeriod: string | null = null;

    beforeAll(async () => {
      if (!(await currentOpenPeriod(db))) {
        const [p] = await db('core.period').where({ is_adjustment: false }).whereNot({ status: 'open' }).orderBy('starts_on', 'desc').limit(1).update({ status: 'open' }).returning('id');
        openedPeriod = p?.id ?? null;
      }
      const [a] = await db('assets.asset').insert({ class_code: 'ICT', description: 'Date round-trip laptop', lifecycle_status: 'active' }).returning('id');
      assetId = a.id;
    });

    // The asset ledger is append-only, so the asset and sign-out stay in the (throwaway) test database.
    afterAll(async () => {
      if (openedPeriod) await db('core.period').where({ id: openedPeriod }).update({ status: 'closed' });
    });

    it('round-trips unchanged through create, detail and list', async () => {
      const ctx = await ctxFor(DEMO.amuo);
      const so = await createSignOut(db, ctx, { assetId, borrowerId: ctx.user.id, purpose: 'Field visit', expectedReturnDate: '2026-12-05' });
      expect(so.expected_return_date).toBe('2026-12-05');
      expect((await getSignOut(db, ctx, so.id)).expected_return_date).toBe('2026-12-05');
      const list = await listSignOuts(db, ctx, { assetId });
      expect(list.data.map((r: { expected_return_date: string }) => r.expected_return_date)).toEqual(['2026-12-05']);
      expect(JSON.parse(JSON.stringify(so)).expected_return_date).toBe('2026-12-05');
    });
  });
});

describe('lease payment schedule', () => {
  it('falls due on the last day of each month, whatever the process time zone', async () => {
    const ctx = await ctxFor(DEMO.facc);
    const [lease] = await db('assets.lease').insert({ lease_type: 'in', lessor_name: 'Acme', description: 'Schedule dates', start_date: '2026-01-15', end_date: '2026-04-10', annual_rent: 12000 }).returning('id');
    await generatePaymentSchedule(db, lease.id, ctx.user.id);
    const rows = await db('legal.lease_payment').where({ lease_id: lease.id }).orderBy('payment_no');
    expect(rows.map((r: { due_date: string }) => r.due_date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });
});

describe('eatStamp', () => {
  it('shows a moment as wall-clock time in EAT', () => {
    expect(eatStamp(new Date('2026-12-04T21:30:00Z'))).toBe('2026-12-05 00:30 EAT');
  });
});
