import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, DEMO, prepare } from './helpers.js';
import { createDraftRegistration } from '../src/modules/assets/assets.service.js';
import type { Ctx } from '../src/platform/context.js';

describe('assets: createDraftRegistration (used by inventory capitalisation)', () => {
  let ctx: Ctx;
  let ownerUnitId: string;

  beforeAll(async () => {
    await prepare();
    ctx = await ctxFor(DEMO.msk);
    ownerUnitId = (await db('core.org_unit').whereNull('parent_id').first('id')).id;
  });

  const base = () => ({
    classCode: 'ICT', description: '  HP EliteBook 840 G9 ', cost: '95000.00', ownerUnitId,
    acquisitionDate: '2026-11-01', source: { module: 'inventory', doc: 'GRN', grn_id: 'g1', grn_line_id: 'l1' },
  });

  it('creates a draft REG with no asset number and records its source', async () => {
    const { id } = await createDraftRegistration(db, ctx, base());
    const reg = await db('assets.registration').where({ id }).first();
    expect(reg.doc_type).toBe('REG');
    expect(reg.state).toBe('draft');
    expect(reg.asset_id).toBeNull();
    expect(reg.description).toBe('HP EliteBook 840 G9');
    expect(Number(reg.acquisition_cost)).toBe(95000);
    expect(reg.attrs.source).toMatchObject({ module: 'inventory', grn_line_id: 'l1' });
    const a = await db('audit.audit_event').where({ object_type: 'registration', object_id: id }).first();
    expect(a).toBeTruthy();
  });

  it('rejects an unknown asset class', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), classCode: 'NOPE' })).rejects.toThrow(/Unknown asset class/);
  });

  it('keeps large and fractional costs exact (no float round-trip)', async () => {
    const big = await createDraftRegistration(db, ctx, { ...base(), cost: '12345678901234.56' });
    expect((await db('assets.registration').where({ id: big.id }).first()).acquisition_cost).toBe('12345678901234.56');
    const grnStyle = await createDraftRegistration(db, ctx, { ...base(), cost: '1250.1000' });
    expect((await db('assets.registration').where({ id: grnStyle.id }).first()).acquisition_cost).toBe('1250.10');
  });

  it('rejects zero, negative or malformed cost', async () => {
    for (const cost of ['0', '0.00', '0.004', '-5', 'abc', '1e5', '12.34567', '']) {
      await expect(createDraftRegistration(db, ctx, { ...base(), cost })).rejects.toThrow(/positive decimal/);
    }
  });

  it('rejects a blank description', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), description: '   ' })).rejects.toThrow(/Description/);
  });

  it('rejects an unknown owner unit', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), ownerUnitId: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow(/Owner unit/);
  });
});
