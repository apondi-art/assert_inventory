import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, deptId, DEMO, prepare } from './helpers.js';
import * as projects from '../src/modules/projects/projects.service.js';
import * as assets from '../src/modules/assets/assets.service.js';
import { codeValueId } from '../src/modules/core/core.service.js';
import type { Ctx } from '../src/platform/context.js';

describe('source of funds: projects, cost lines and capitalised assets', () => {
  let ctx: Ctx;
  let healthId: string;
  let county: string;
  let donor: string;

  beforeAll(async () => {
    await prepare();
    ctx = await ctxFor(DEMO.amuo);
    healthId = await deptId('HEALTH');
    county = await codeValueId(db, 'source_of_funds', 'CRF');
    donor = await codeValueId(db, 'source_of_funds', 'DPARTNER');
  });

  async function openProject(sourceOfFundsId: string | null) {
    const { id } = await projects.createProject(db, { name: 'Funds test clinic', projectType: 'building', ownerUnitId: healthId, sourceOfFundsId }, ctx.user.id);
    await db('projects.wip_project').where({ id }).update({ state: 'active' });
    return id;
  }

  it('splits project costs by source; a line without a source counts against the project source', async () => {
    const id = await openProject(county);
    const a = await projects.addCost(db, id, { amount: 400000, description: 'IPC 1' }, ctx.user.id);
    await projects.addCost(db, id, { amount: 600000, description: 'IPC 2', sourceOfFundsId: donor }, ctx.user.id);
    const c = await projects.addCost(db, id, { amount: 50000, description: 'Rejected IPC' }, ctx.user.id);
    await db('projects.wip_cost').where({ id: a.id }).update({ state: 'posted' });
    await db('projects.wip_cost').where({ id: c.id }).update({ state: 'rejected' });

    const p = await projects.getProject(db, id);
    expect(p.source_of_funds_id).toBe(county);
    expect(p.source_of_funds_name).toBe('County Revenue Fund');
    expect(p.funding).toEqual([
      { source_of_funds_id: donor, source_of_funds_name: 'Development partners', posted: '0.00', pending: '600000.00' },
      { source_of_funds_id: county, source_of_funds_name: 'County Revenue Fund', posted: '400000.00', pending: '0.00' },
    ]);
  });

  it('rejects a code that is not a source of funds', async () => {
    const condition = await db('core.code_value').where({ set_code: 'condition' }).first('id');
    await expect(projects.createProject(db, { name: 'Bad source', projectType: 'road', sourceOfFundsId: condition.id }, ctx.user.id))
      .rejects.toThrow(/source of funds/i);
  });

  it('capitalised assets take the line source, else the project source when the project is closed', async () => {
    const id = await openProject(donor);
    const cap = await db.transaction((trx) => assets.createCapitalisation(trx, ctx, {
      capitalisationDate: '2026-11-20', projectRef: 'Funds test clinic',
      lines: [
        { description: 'Clinic block', classCode: 'BLDG', ownerUnitId: healthId, amount: '900000.00' },
        { description: 'Clinic borehole', classCode: 'INFRA', ownerUnitId: healthId, amount: '100000.00', sourceOfFundsId: county },
      ],
    }));
    await db.transaction((trx) => assets.postCapitalisation(trx, cap.id, ctx));
    await db('assets.capitalisation').where({ id: cap.id }).update({ state: 'posted' });
    await db.transaction((trx) => projects.linkCapitalisation(trx, ctx, id, cap.id));

    const rows = await db('assets.capitalisation_line as l').join('assets.asset as a', 'a.id', 'l.asset_id')
      .where('l.capitalisation_id', cap.id).select('l.description', 'a.source_of_funds_id');
    const by = Object.fromEntries(rows.map((r) => [r.description, r.source_of_funds_id]));
    expect(by['Clinic block']).toBe(donor);
    expect(by['Clinic borehole']).toBe(county);
  });
});
