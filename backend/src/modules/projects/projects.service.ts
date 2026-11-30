import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { conflict, notFound, invalidState } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';
import { assertCodeValue, nextNumber } from '../core/core.service.js';
import { audit } from '../audit/audit.service.js';
import { notify } from '../notifications/notifications.service.js';

// ── Types ──────────────────────────────────────────────────────────────────

export interface ProjectInput {
  name: string;
  projectType: 'road' | 'building' | 'borehole' | 'bridge' | 'other';
  ownerUnitId?: string | null;
  location?: string | null;
  contractorName?: string | null;
  contractorRef?: string | null;
  contractRef?: string | null;
  contractAmount?: number;
  nextYearCommitments?: number | null;
  classTransferredTo?: string | null;
  sourceOfFundsId?: string | null;
  startDate?: string | null;
  expectedCompletionDate?: string | null;
  description?: string | null;
  notes?: string | null;
}

export interface CostInput {
  certificateNo?: string | null;
  costDate?: string;
  amount: number;
  description: string;
  sourceOfFundsId?: string | null;
  notes?: string | null;
}

export interface ProjectRow {
  id: string;
  doc_no?: string;
  state: string;
  name: string;
  project_type: string;
  owner_unit_id?: string;
  owner_unit_name?: string;
  contractor_name?: string;
  contract_ref?: string;
  contract_amount: string;
  wip_balance: string;
  physical_progress_pct: string;
  start_date?: string;
  expected_completion_date?: string;
}

export interface CostRow {
  id: string;
  doc_no?: string;
  state: string;
  project_id: string;
  certificate_no?: string;
  cost_date: string;
  amount: string;
  description: string;
}

// ── Source of funds ─────────────────────────────────────────────────────────

const assertFundingSource = (db: Db, id: string | null | undefined) => assertCodeValue(db, 'source_of_funds', id, 'source of funds');

/**
 * Split of a project's costs by source of funds. A cost line without its own
 * source counts against the project's source. Cancelled and rejected lines are left out.
 */
export async function fundingBreakdown(db: Db, projectId: string) {
  const rows = await db('projects.wip_cost as wc')
    .join('projects.wip_project as p', 'p.id', 'wc.project_id')
    .leftJoin('core.code_value as sf', 'sf.id', db.raw('COALESCE(wc.source_of_funds_id, p.source_of_funds_id)'))
    .where('wc.project_id', projectId)
    .whereNotIn('wc.state', ['cancelled', 'rejected'])
    .groupBy('sf.id', 'sf.name')
    .select(
      'sf.id as source_of_funds_id',
      db.raw(`COALESCE(sf.name, 'Not specified') as source_of_funds_name`),
      db.raw(`COALESCE(SUM(wc.amount) FILTER (WHERE wc.state = 'posted'), 0)::numeric(18,2)::text as posted`),
      db.raw(`COALESCE(SUM(wc.amount) FILTER (WHERE wc.state <> 'posted'), 0)::numeric(18,2)::text as pending`),
    )
    .orderByRaw('SUM(wc.amount) DESC');
  return rows as { source_of_funds_id: string | null; source_of_funds_name: string; posted: string; pending: string }[];
}

// ── Projects ───────────────────────────────────────────────────────────────

export async function listProjects(db: Db, filters?: { ownerUnitId?: string; state?: string }) {
  const q = db('projects.wip_project as p')
    .leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id')
    .leftJoin('core.code_value as sf', 'sf.id', 'p.source_of_funds_id')
    .select('p.*', 'ou.name as owner_unit_name', 'sf.name as source_of_funds_name')
    .orderBy('p.created_at', 'desc');
  if (filters?.ownerUnitId) q.where('p.owner_unit_id', filters.ownerUnitId);
  if (filters?.state) q.where('p.state', filters.state);
  return q;
}

export async function getProject(db: Db, id: string) {
  const project = await db('projects.wip_project as p')
    .leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id')
    .leftJoin('core.code_value as sf', 'sf.id', 'p.source_of_funds_id')
    .select('p.*', 'ou.name as owner_unit_name', 'sf.name as source_of_funds_name')
    .where('p.id', id)
    .first();
  if (!project) throw notFound('Project');

  const costs = await db('projects.wip_cost as wc')
    .leftJoin('core.code_value as sf', 'sf.id', 'wc.source_of_funds_id')
    .where('wc.project_id', id)
    .select('wc.*', 'sf.name as source_of_funds_name')
    .orderBy('wc.cost_date', 'desc');

  const funding = await fundingBreakdown(db, id);

  return { ...project, costs, funding };
}

export async function createProject(db: Db, input: ProjectInput, userId: string): Promise<{ id: string }> {
  await assertFundingSource(db, input.sourceOfFundsId);
  const [row] = await db('projects.wip_project')
    .insert({
      id: newId(),
      state: 'draft',
      name: input.name,
      project_type: input.projectType,
      owner_unit_id: input.ownerUnitId ?? null,
      location: input.location ?? null,
      contractor_name: input.contractorName ?? null,
      contractor_ref: input.contractorRef ?? null,
      contract_ref: input.contractRef ?? null,
      contract_amount: input.contractAmount ?? 0,
      next_year_commitments: input.nextYearCommitments ?? null,
      class_transferred_to: input.classTransferredTo ?? null,
      source_of_funds_id: input.sourceOfFundsId ?? null,
      start_date: input.startDate ?? null,
      expected_completion_date: input.expectedCompletionDate ?? null,
      description: input.description ?? null,
      notes: input.notes ?? null,
      created_by: userId,
      updated_by: userId,
    })
    .returning('id');
  return { id: row.id };
}

/** Change a project's main source of funds. Cost lines without their own source follow it, so the breakdown updates. Closed projects keep theirs. */
export async function updateProjectFunding(db: Db, ctx: Ctx, id: string, sourceOfFundsId: string | null): Promise<void> {
  const p = await db('projects.wip_project').where({ id }).first('id', 'state', 'source_of_funds_id');
  if (!p) throw notFound('Project');
  if (['capitalised', 'written_off', 'cancelled', 'rejected'].includes(p.state)) throw invalidState(`A ${p.state.replace('_', ' ')} project's source of funds cannot be changed`);
  await assertFundingSource(db, sourceOfFundsId);
  await db('projects.wip_project').where({ id }).update({
    source_of_funds_id: sourceOfFundsId, updated_at: db.fn.now(), updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  await audit(db, ctx, { action: 'update', objectType: 'wip_project', objectId: id, before: { source_of_funds_id: p.source_of_funds_id }, after: { source_of_funds_id: sourceOfFundsId } });
}

export async function updateProgress(
  db: Db,
  id: string,
  physicalProgressPct: number,
  notes: string | null | undefined,
  userId: string,
): Promise<void> {
  const project = await db('projects.wip_project').where({ id }).first(
    'id', 'state', 'name', 'wip_balance', 'contract_amount', 'last_progress_update', 'created_by',
  );
  if (!project) throw notFound('Project');

  await db('projects.wip_project')
    .where({ id })
    .update({
      physical_progress_pct: physicalProgressPct,
      last_progress_update: new Date().toISOString().slice(0, 10),
      notes: notes ?? null,
      updated_at: db.fn.now(),
      updated_by: userId,
      row_version: db.raw('row_version + 1'),
    });

  // ── Progress alerts ──────────────────────────────────────────────────────
  const notifyUserIds = [...new Set([project.created_by as string, userId].filter(Boolean))];
  const projectLink = `/registers/projects/${id}`;

  // Alert: financial spend is running >15 percentage points ahead of physical progress
  const contractAmount = Number(project.contract_amount ?? 0);
  if (contractAmount > 0) {
    const financialPct = (Number(project.wip_balance ?? 0) / contractAmount) * 100;
    if (financialPct > physicalProgressPct + 15) {
      await notify(db, {
        userIds: notifyUserIds,
        eventType: 'project_financial_ahead',
        vars: {
          project: project.name as string,
          financial_pct: financialPct.toFixed(1),
          physical_pct: String(physicalProgressPct),
        },
        link: projectLink,
      });
    }
  }

  // Alert: no progress update recorded in the last 90 days
  if (project.last_progress_update) {
    const prevDate = new Date(project.last_progress_update as string);
    const today = new Date();
    const daysSinceLast = Math.floor((today.getTime() - prevDate.getTime()) / 86_400_000);
    if (daysSinceLast >= 90) {
      await notify(db, {
        userIds: notifyUserIds,
        eventType: 'project_progress_idle',
        vars: { project: project.name as string, days: String(daysSinceLast) },
        link: projectLink,
      });
    }
  }
}

// ── Cost postings ──────────────────────────────────────────────────────────

export async function listCosts(db: Db, projectId: string) {
  const project = await db('projects.wip_project').where({ id: projectId }).first('id');
  if (!project) throw notFound('Project');
  return db('projects.wip_cost').where({ project_id: projectId }).orderBy('cost_date', 'desc');
}

export async function addCost(db: Db, projectId: string, input: CostInput, userId: string): Promise<{ id: string }> {
  const project = await db('projects.wip_project').where({ id: projectId }).first('id', 'state');
  if (!project) throw notFound('Project');
  if (!['draft', 'approved', 'active'].includes(project.state)) {
    throw invalidState('Project must be draft, approved or active before adding costs');
  }
  await assertFundingSource(db, input.sourceOfFundsId);

  const [row] = await db('projects.wip_cost')
    .insert({
      id: newId(),
      state: 'draft',
      project_id: projectId,
      certificate_no: input.certificateNo ?? null,
      cost_date: input.costDate ?? new Date().toISOString().slice(0, 10),
      amount: input.amount,
      description: input.description,
      source_of_funds_id: input.sourceOfFundsId ?? null,
      notes: input.notes ?? null,
      created_by: userId,
      updated_by: userId,
    })
    .returning('id');
  return { id: row.id };
}

export async function updateCost(db: Db, id: string, input: Partial<CostInput>): Promise<void> {
  const cost = await db('projects.wip_cost').where({ id }).first('id', 'state');
  if (!cost) throw notFound('Cost');
  if (cost.state !== 'draft') throw invalidState('Cost can only be edited when in draft state');
  await assertFundingSource(db, input.sourceOfFundsId);

  await db('projects.wip_cost')
    .where({ id })
    .update({
      ...(input.certificateNo !== undefined && { certificate_no: input.certificateNo }),
      ...(input.costDate !== undefined && { cost_date: input.costDate }),
      ...(input.amount !== undefined && { amount: input.amount }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.sourceOfFundsId !== undefined && { source_of_funds_id: input.sourceOfFundsId }),
      ...(input.notes !== undefined && { notes: input.notes }),
      updated_at: db.fn.now(),
      row_version: db.raw('row_version + 1'),
    });
}

export async function deleteCost(db: Db, id: string): Promise<void> {
  const cost = await db('projects.wip_cost').where({ id }).first('id', 'state');
  if (!cost) throw notFound('Cost');
  if (cost.state !== 'draft') throw invalidState('Only draft costs can be deleted');

  await db('projects.wip_cost').where({ id }).delete();
}

export async function postCost(trx: Trx, costId: string, ctx: Ctx): Promise<void> {
  // 1. Lock the cost row
  const cost = await trx('projects.wip_cost').where({ id: costId }).forUpdate().first();
  if (!cost) throw notFound('Cost');

  // 2. Confirm state is approvable (engine calls post() while still in_approval; approved is a valid alias)
  if (!['approved', 'in_approval'].includes(cost.state)) throw invalidState('Cost must be in approval or approved before posting');

  const project = await trx('projects.wip_project').where({ id: cost.project_id }).forUpdate().first();
  if (!project) throw notFound('Project');

  // 3. Assign doc_no from number series 'WCO'
  const deptCode = project.owner_unit_id
    ? ((await trx('core.org_unit').where({ id: project.owner_unit_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', cost.cost_date)
    .andWhere('ends_on', '>=', cost.cost_date)
    .first('code');
  const fyCode = fy?.code ?? new Date(cost.cost_date).getFullYear().toString();
  const docNo = cost.doc_no ?? await nextNumber(trx, 'WCO', { DEPT: deptCode, FY: fyCode });

  // 3. Set cost state = 'posted'
  await trx('projects.wip_cost')
    .where({ id: costId })
    .update({ state: 'posted', doc_no: docNo, updated_at: trx.fn.now(), updated_by: ctx.user.id });

  // 4. Add cost.amount to project.wip_balance
  // 5. Set project state = 'active' if it was 'approved'
  const newState = project.state === 'approved' ? 'active' : project.state;
  await trx('projects.wip_project')
    .where({ id: cost.project_id })
    .update({
      wip_balance: trx.raw('wip_balance + ?', [Number(cost.amount)]),
      state: newState,
      updated_at: trx.fn.now(),
      updated_by: ctx.user.id,
    });
}

// ── Capitalisation link ────────────────────────────────────────────────────

/** Project states that can be closed off by capitalisation. */
const CAPITALISABLE = ['approved', 'active', 'stalled'];

/**
 * Close a WIP project against a posted capitalisation (CAP): the project's cost
 * has moved into the asset register, so its WIP balance is cleared.
 */
export async function linkCapitalisation(db: Db, ctx: Ctx, projectId: string, capitalisationId: string): Promise<void> {
  const project = await db('projects.wip_project').where({ id: projectId }).forUpdate()
    .first('id', 'state', 'wip_balance', 'capitalisation_id', 'source_of_funds_id');
  if (!project) throw notFound('Project');
  if (!CAPITALISABLE.includes(project.state)) {
    throw invalidState(`A ${project.state} project cannot be capitalised`);
  }

  const cap = await db('assets.capitalisation').where({ id: capitalisationId }).first('id', 'state', 'doc_no');
  if (!cap) throw notFound('Capitalisation');
  if (cap.state !== 'posted') throw invalidState('Only a posted capitalisation can close a project');
  const other = await db('projects.wip_project').where({ capitalisation_id: capitalisationId }).whereNot({ id: projectId }).first('id');
  if (other) throw conflict('This capitalisation already closed another project');

  await db('projects.wip_project')
    .where({ id: projectId })
    .update({
      state: 'capitalised',
      capitalisation_id: capitalisationId,
      wip_balance: 0,
      updated_at: db.fn.now(),
      updated_by: ctx.user.id,
      row_version: db.raw('row_version + 1'),
    });
  // Assets the capitalisation created inherit the project's source of funds
  // unless the capitalisation line named one.
  if (project.source_of_funds_id) {
    await db('assets.asset')
      .whereIn('id', db('assets.capitalisation_line').where({ capitalisation_id: capitalisationId }).whereNotNull('asset_id').select('asset_id'))
      .whereNull('source_of_funds_id')
      .update({ source_of_funds_id: project.source_of_funds_id });
  }
  await audit(db, ctx, {
    action: 'update', objectType: 'wip_project', objectId: projectId,
    before: { state: project.state, wip_balance: project.wip_balance, capitalisation_id: project.capitalisation_id },
    after: { state: 'capitalised', wip_balance: 0, capitalisation_id: capitalisationId, capitalisation_doc_no: cap.doc_no },
  });
}
