import { z } from 'zod';
import { api } from '../../platform/http.js';
import { db } from '../../platform/db.js';
import { idParam } from '../../platform/schemas.js';
import * as svc from './projects.service.js';
import { registerDataset } from '../reporting/datasets.js';
import { scopeFor } from '../iam/permissions.js';
import { submit } from '../workflow/engine.js';

const a = api('/projects');
export const projectsRouter = a.router;

// ── Projects ───────────────────────────────────────────────────────────────

a.get('/', {
  summary: 'List WIP projects',
  permission: 'projects.wip.view',
  query: z.object({
    ownerUnitId: z.string().uuid().optional(),
    state: z.string().optional(),
  }),
  handler: ({ query }) => svc.listProjects(db, query),
});

a.get('/:id', {
  summary: 'WIP project detail with costs',
  permission: 'projects.wip.view',
  params: idParam,
  handler: ({ params }) => svc.getProject(db, params.id),
});

a.post('/', {
  summary: 'Create a WIP project (draft)',
  permission: 'projects.wip.create',
  body: z.object({
    name: z.string().trim().min(2),
    projectType: z.enum(['road', 'building', 'borehole', 'bridge', 'other']),
    ownerUnitId: z.string().uuid().optional().nullable(),
    location: z.string().trim().optional().nullable(),
    contractorName: z.string().trim().optional().nullable(),
    contractorRef: z.string().trim().optional().nullable(),
    contractRef: z.string().trim().optional().nullable(),
    contractAmount: z.number().min(0).optional(),
    nextYearCommitments: z.number().min(0).optional().nullable(),
    classTransferredTo: z.string().trim().optional().nullable(),
    sourceOfFundsId: z.string().uuid().optional().nullable(),
    startDate: z.string().optional().nullable(),
    expectedCompletionDate: z.string().optional().nullable(),
    description: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createProject(db, body, ctx.user.id),
});

a.post('/:id/submit', {
  summary: 'Submit a WIP project for approval',
  permission: 'projects.wip.create',
  params: idParam,
  handler: ({ ctx, params }) => submit(db, ctx, 'WOP', params.id),
});

a.patch('/:id/source-of-funds', {
  summary: 'Change a project\'s main source of funds',
  permission: 'projects.wip.create',
  params: idParam,
  status: 204,
  body: z.object({ sourceOfFundsId: z.string().uuid().nullable() }),
  handler: async ({ ctx, params, body }) => { await svc.updateProjectFunding(db, ctx, params.id, body.sourceOfFundsId); },
});

a.post('/:id/progress', {
  summary: 'Update physical progress on a project',
  permission: 'projects.wip.create',
  params: idParam,
  body: z.object({
    physicalProgressPct: z.number().min(0).max(100),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) =>
    svc.updateProgress(db, params.id, body.physicalProgressPct, body.notes, ctx.user.id),
});

// ── Costs ──────────────────────────────────────────────────────────────────

a.get('/:id/costs', {
  summary: 'List costs for a WIP project',
  permission: 'projects.wip.view',
  params: idParam,
  handler: ({ params }) => svc.listCosts(db, params.id),
});

a.post('/:id/costs', {
  summary: 'Add a cost line to a WIP project (draft)',
  permission: 'projects.wip.create',
  params: idParam,
  body: z.object({
    certificateNo: z.string().trim().optional().nullable(),
    costDate: z.string().optional(),
    amount: z.number().positive(),
    description: z.string().trim().min(2),
    sourceOfFundsId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.addCost(db, params.id, body, ctx.user.id),
});

a.patch('/:id/costs/:costId', {
  summary: 'Update a draft cost line',
  permission: 'projects.wip.create',
  params: z.object({ id: z.string().uuid(), costId: z.string().uuid() }),
  body: z.object({
    certificateNo: z.string().trim().optional().nullable(),
    costDate: z.string().optional(),
    amount: z.number().positive().optional(),
    description: z.string().trim().min(2).optional(),
    sourceOfFundsId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ params, body }) => svc.updateCost(db, params.costId, body),
});

a.delete('/:id/costs/:costId', {
  summary: 'Delete a draft cost line',
  permission: 'projects.wip.create',
  params: z.object({ id: z.string().uuid(), costId: z.string().uuid() }),
  handler: async ({ params }) => { await svc.deleteCost(db, params.costId); },
});

a.post('/:id/costs/:costId/submit', {
  summary: 'Submit a cost for approval',
  permission: 'projects.wip.create',
  params: z.object({ id: z.string().uuid(), costId: z.string().uuid() }),
  handler: ({ ctx, params }) => submit(db, ctx, 'WCO', params.costId),
});

a.post('/:id/capitalise', {
  summary: 'Mark a completed WIP project as capitalised and link to a fixed-asset registration',
  permission: 'projects.wip.create',
  params: idParam,
  body: z.object({ capitalisationId: z.string().uuid() }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => svc.linkCapitalisation(trx, ctx, params.id, body.capitalisationId)),
});

// ── Datasets ───────────────────────────────────────────────────────────────

registerDataset({
  key: 'wip_projects',
  label: 'WIP project register',
  module: 'projects',
  from: `projects.wip_project p LEFT JOIN core.org_unit ou ON ou.id = p.owner_unit_id LEFT JOIN core.code_value sf ON sf.id = p.source_of_funds_id`,
  viewPermission: 'projects.wip.view',
  pk: 'p.id',
  link: '/registers/projects/{id}',
  searchColumns: ['p.doc_no', 'p.name', 'p.contractor_name', 'p.contract_ref'],
  columns: [
    { key: 'doc_no', label: 'Project no.', type: 'text', sql: "COALESCE(p.doc_no,'DRAFT')", width: 18 },
    { key: 'name', label: 'Project name', type: 'text', sql: 'p.name', width: 36 },
    { key: 'project_type', label: 'Type', type: 'enum', sql: 'p.project_type', enumValues: ['road', 'building', 'borehole', 'bridge', 'other'], width: 10 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'contractor_name', label: 'Contractor', type: 'text', sql: "COALESCE(p.contractor_name,'—')", width: 28 },
    { key: 'source_of_funds', label: 'Source of funds', type: 'text', sql: "COALESCE(sf.name,'Not specified')", width: 24 },
    { key: 'contract_amount', label: 'Contract amount (KES)', type: 'money', sql: 'p.contract_amount', width: 20 },
    { key: 'wip_balance', label: 'WIP balance (KES)', type: 'money', sql: 'p.wip_balance', width: 18 },
    { key: 'physical_progress_pct', label: 'Physical %', type: 'number', sql: 'p.physical_progress_pct', width: 10 },
    { key: 'start_date', label: 'Start date', type: 'date', sql: 'p.start_date', width: 12 },
    { key: 'expected_completion_date', label: 'Expected completion', type: 'date', sql: 'p.expected_completion_date', width: 16 },
    { key: 'state', label: 'State', type: 'enum', sql: 'p.state', enumValues: ['draft', 'submitted', 'in_approval', 'approved', 'active', 'stalled', 'capitalised', 'written_off', 'cancelled'], width: 12 },
  ],
  defaultColumns: ['doc_no', 'name', 'project_type', 'owner_dept', 'source_of_funds', 'contract_amount', 'wip_balance', 'physical_progress_pct', 'state'],
  defaultSort: [{ field: 'state', dir: 'asc' }],
  dateFields: ['start_date', 'expected_completion_date'],
  scope: (qb, ctx) => {
    const s = scopeFor(ctx.user, 'projects.wip.view');
    if (s.countyWide) return;
    if (s.departmentIds.length) {
      qb.whereRaw(
        `p.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
        [s.departmentIds],
      );
    } else {
      qb.whereRaw('1=0');
    }
  },
});

registerDataset({
  key: 'wip_costs',
  label: 'WIP project costs',
  module: 'projects',
  from: `projects.wip_cost wc JOIN projects.wip_project p ON p.id = wc.project_id LEFT JOIN core.org_unit ou ON ou.id = p.owner_unit_id LEFT JOIN core.code_value sf ON sf.id = COALESCE(wc.source_of_funds_id, p.source_of_funds_id)`,
  viewPermission: 'projects.wip.view',
  pk: 'wc.id',
  searchColumns: ['wc.doc_no', 'p.name', 'wc.certificate_no'],
  columns: [
    { key: 'doc_no', label: 'WCO no.', type: 'text', sql: "COALESCE(wc.doc_no,'DRAFT')", width: 18 },
    { key: 'project_name', label: 'Project', type: 'text', sql: 'p.name', width: 32 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'cost_date', label: 'Date', type: 'date', sql: 'wc.cost_date', width: 12 },
    { key: 'certificate_no', label: 'Certificate no.', type: 'text', sql: "COALESCE(wc.certificate_no,'—')", width: 20 },
    { key: 'description', label: 'Description', type: 'text', sql: 'wc.description', width: 32 },
    { key: 'source_of_funds', label: 'Source of funds', type: 'text', sql: "COALESCE(sf.name,'Not specified')", width: 24 },
    { key: 'amount', label: 'Amount (KES)', type: 'money', sql: 'wc.amount', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'wc.state', enumValues: ['draft', 'submitted', 'in_approval', 'approved', 'posted', 'returned', 'rejected', 'cancelled'], width: 10 },
  ],
  defaultColumns: ['doc_no', 'project_name', 'owner_dept', 'cost_date', 'certificate_no', 'source_of_funds', 'amount', 'state'],
  defaultSort: [{ field: 'cost_date', dir: 'desc' }],
  dateFields: ['cost_date'],
  scope: (qb, ctx) => {
    const s = scopeFor(ctx.user, 'projects.wip.view');
    if (s.countyWide) return;
    if (s.departmentIds.length) {
      qb.whereRaw(
        `p.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
        [s.departmentIds],
      );
    } else {
      qb.whereRaw('1=0');
    }
  },
});
