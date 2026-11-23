import { beforeAll, describe, expect, it } from 'vitest';
import { GRANTS } from '../src/contracts/permissions.js';
import { db, DEMO, loginAs, prepare } from './helpers.js';
import type { Agent } from './helpers.js';

/** Money registers must never accept more than is owed, and every write leaves an audit event. */
let facc: Agent;
beforeAll(async () => {
  await prepare();
  facc = await loginAs(DEMO.facc);
});

const auditCount = async (objectType: string, objectId: string) =>
  Number((await db('audit.audit_event').where({ object_type: objectType, object_id: objectId }).count({ n: '*' }).first())?.n ?? 0);

describe('overpayment is rejected and writes are audited', () => {
  it('receivable receipts cannot exceed the invoice', async () => {
    const r = await facc.post('/api/v1/finance/receivables').send({ debtorName: 'Debtor Ltd', amount: 10000 });
    expect(r.status).toBe(201);
    const over = await facc.post(`/api/v1/finance/receivables/${r.body.id}/receipts`).send({ amount: 15000 });
    expect(over.status).toBe(400);
    const ok = await facc.post(`/api/v1/finance/receivables/${r.body.id}/receipts`).send({ amount: 10000 });
    expect(ok.status).toBe(204);
    const row = await db('finance.receivable').where({ id: r.body.id }).first();
    expect(row.state).toBe('received');
    expect(await auditCount('receivable', r.body.id)).toBe(1); // the create
  });

  it('loan repayments cannot exceed the loan (receivable and payable)', async () => {
    for (const [path, body] of [
      ['loans-receivable', { borrowerName: 'Borrower', amount: 5000, ratePct: 5, startDate: '2026-07-01' }],
      ['loans-payable', { lenderName: 'Lender', amount: 5000, ratePct: 5, startDate: '2026-07-01' }],
    ] as const) {
      const l = await facc.post(`/api/v1/finance/${path}`).send(body);
      expect(l.status).toBe(201);
      expect((await facc.post(`/api/v1/finance/${path}/${l.body.id}/repayments`).send({ amount: 6000 })).status).toBe(400);
      expect((await facc.post(`/api/v1/finance/${path}/${l.body.id}/repayments`).send({ amount: 5000 })).status).toBe(204);
    }
  });

  it('a pension payment cannot exceed the monthly pension', async () => {
    const p = await facc.post('/api/v1/finance/pensions').send({ staffName: 'Retiree', monthlyPension: 20000 });
    expect(p.status).toBe(201);
    expect((await facc.post(`/api/v1/finance/pensions/${p.body.id}/payments`).send({ amount: 25000 })).status).toBe(400);
    expect((await facc.post(`/api/v1/finance/pensions/${p.body.id}/payments`).send({ amount: 20000 })).status).toBe(204);
  });

  it('cash payments cannot exceed the float balance', async () => {
    const f = await facc.post('/api/v1/finance/cash-floats').send({ floatName: 'Petty cash', floatAmount: 3000 });
    expect(f.status).toBe(201);
    const pay = (amount: number) => facc.post(`/api/v1/finance/cash-floats/${f.body.id}/payments`).send({ payee: 'Shop', amount, purpose: 'Supplies' });
    expect((await pay(2000)).status).toBe(201);
    expect((await pay(1500)).status).toBe(400); // only 1,000 left
    expect((await pay(1000)).status).toBe(201);
  });

  it('every money payment writes an audit event with the payment as its object', async () => {
    const r = await db('audit.audit_event').whereIn('object_type', ['receivable_receipt', 'loan_receivable_repayment', 'loan_payable_repayment', 'pension_payment', 'cash_payment']).distinct('object_type');
    expect(r.map((x) => x.object_type).sort()).toEqual(['cash_payment', 'loan_payable_repayment', 'loan_receivable_repayment', 'pension_payment', 'receivable_receipt']);
  });
});

describe('inventory master data is audited', () => {
  it('creating a category writes an audit event', async () => {
    const msk = await loginAs(DEMO.msk);
    const c = await msk.post('/api/v1/inventory/categories').send({ code: 'AUDCAT', name: 'Audit test category' });
    expect(c.status).toBe(201);
    expect(await auditCount('item_category', c.body.id)).toBe(1);
  });
});

describe('approval grants', () => {
  it('Procurement approves Main County Store receipts and the Accounting Officer approves stock-take variances', () => {
    expect(GRANTS['inventory.grn.approve']).toEqual(expect.arrayContaining(['DACO', 'PROC']));
    expect(GRANTS['inventory.stocktake.approve']).toContain('DACO');
  });
});
