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
    classCode: 'ICT', description: '  HP EliteBook 840 G9 ', cost: 95000, ownerUnitId,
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

  it('rejects zero or invalid cost', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), cost: 0 })).rejects.toThrow(/greater than zero/);
    await expect(createDraftRegistration(db, ctx, { ...base(), cost: 'abc' })).rejects.toThrow(/greater than zero/);
  });

  it('rejects a blank description', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), description: '   ' })).rejects.toThrow(/Description/);
  });

  it('rejects an unknown owner unit', async () => {
    await expect(createDraftRegistration(db, ctx, { ...base(), ownerUnitId: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow(/Owner unit/);
  });
});
