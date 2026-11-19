/**
 * MODULE TEMPLATE for Dev B (assets, valuation, tagging) and Dev C (inventory, projects, registers).
 * Copy this folder to backend/src/modules/<your-module>/, rename, and delete what you do not need.
 * It is type-checked on every build but never registered, so it cannot affect a running system.
 *
 * A module is: migrations + a service (posting logic) + routes + registrations with the platform.
 * Rules (docs/DEVELOPING-MODULES.md): talk to other modules only through their exported service functions;
 * never write another module's tables; money is a decimal string; every write goes through the workflow
 * engine or is audited; list screens are datasets, never hand-written queries.
 */
import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { idParam } from '../../platform/schemas.js';
import { forbidden, notFound } from '../../platform/errors.js';
import { money, newId } from '../../utils/conventions.js';
import { can, scopeFor } from '../iam/permissions.js';
import { audit } from '../audit/audit.service.js';
import { assertPeriodOpen, nextNumber } from '../core/core.service.js';
import { registerDataset, deptScope } from '../reporting/datasets.js';
import { registerSearchProvider } from '../reporting/search.js';
import { registerImporter } from '../imports/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as workflow from '../workflow/engine.js';
import { defineJob } from '../../platform/jobs.js';
import { enableDeptRls } from '../../platform/rls.js';
import { registerAttachmentOwner } from '../files/files.service.js';
import { registerDashboardTile } from '../reporting/reporting.service.js';
import { registerExitCheck } from '../iam/users.service.js';

/*
 * 1. MIGRATION  (backend/src/modules/<module>/migrations/20261201_1000_<module>_init.ts — the timestamp orders it globally)
 *
 *   export async function up(knex: Knex) {
 *     await knex.raw('CREATE SCHEMA IF NOT EXISTS widgets');
 *     await knex.raw(`CREATE TABLE widgets.widget (
 *         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 *         doc_no text, department_id uuid NOT NULL REFERENCES core.org_unit(id),
 *         cost numeric(18,2) NOT NULL CHECK (cost > 0),
 *         state text NOT NULL DEFAULT 'draft',
 *         created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), row_version int NOT NULL DEFAULT 1)`);
 *     await enableDeptRls(knex, 'widgets.widget', 'department_id');   // database-level scope safety net
 *     // ledgers are append-only:  CREATE TRIGGER ... BEFORE UPDATE OR DELETE ... EXECUTE FUNCTION guard_insert_only()
 *   }
 */
void enableDeptRls;

export function registerTemplateModule(): void {
  // 2. WORKFLOW: tell the engine how to load, post, mirror state of and reverse your document.
  registerDocumentType({
    code: 'REG', name: 'Register new acquisition', module: 'assets', permissionPrefix: 'assets.registration',
    load: async (trx, id) => {
      const w = await trx('widgets.widget').where({ id }).first();
      if (!w) throw notFound('Widget');
      return { documentNo: w.doc_no, title: 'Widget registration', initiatorId: w.created_by, departmentId: w.department_id, amount: money(w.cost), attrs: { assetClass: 'ICT' }, data: w };
    },
    // Runs when the last approver approves, inside a savepoint. Throw to send it back to that approver.
    post: async (trx, doc) => {
      await assertPeriodOpen(trx, new Date());
      const code = await nextNumber(trx, 'ASSET', { CLASS: 'ICT', DEPT: 'HEALTH', YEAR: new Date().getUTCFullYear() }); // gap-free
      await trx('widgets.widget').where({ id: doc.id }).update({ state: 'posted', doc_no: code });
      // write ledger entries here (append-only); update projections in the SAME transaction
    },
    onState: async (trx, id, state) => { await trx('widgets.widget').where({ id }).update({ state }); },
  });

  // 3. LISTS, SEARCH, EXPORT, REPORTS: one dataset gives you the whole list screen (filters, views, CSV/Excel/PDF).
  registerDataset({
    key: 'widgets', label: 'Widgets', module: 'assets', from: 'widgets.widget w JOIN core.org_unit d ON d.id = w.department_id',
    viewPermission: 'assets.asset.view', pk: 'w.id', link: '/registers/widgets/{id}', searchColumns: ['doc_no'],
    columns: [
      { key: 'doc_no', label: 'Code', type: 'text', sql: 'w.doc_no' },
      { key: 'department', label: 'Department', type: 'text', sql: 'd.name' },
      { key: 'cost', label: 'Cost (KES)', type: 'money', sql: 'w.cost' },
      { key: 'id_no', label: 'ID number', type: 'text', sql: 'w.doc_no', mask: 'pii' }, // masked unless the role may see personal data
    ],
    defaultColumns: ['doc_no', 'department', 'cost'],
    scope: deptScope('w.department_id', 'assets.asset.view'),
  });
  registerSearchProvider({
    type: 'widget', label: 'Widgets', permission: 'assets.asset.view',
    search: async (_db, ctx, q, limit) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      const rows = await db('widgets.widget').whereILike('doc_no', `%${q}%`).modify((qb) => { if (!s.countyWide) qb.whereIn('department_id', s.departmentIds); }).limit(limit);
      return (rows as any[]).map((r) => ({ type: 'widget', id: r.id, title: r.doc_no, link: `/registers/widgets/${r.id}` }));
    },
    resolve: async (_db, _ctx, text) => { // a scanned QR URL or asset code jumps straight to the record
      const m = /\/a\/(KSM-[A-Z]+-[A-Z]+-\d{4}-\d{5})/.exec(text) ?? /^(KSM-[A-Z]+-[A-Z]+-\d{4}-\d{5})$/.exec(text);
      const r = m && (await db('widgets.widget').where({ doc_no: m[1] }).first());
      return r ? { type: 'widget', id: r.id, title: r.doc_no, link: `/registers/widgets/${r.id}` } : null;
    },
  });

  // 4. IMPORTS: your sheet becomes a validated, approval-respecting bulk upload.
  registerImporter({
    register: 'WIDGET', label: 'Widgets', module: 'assets', sheetNames: ['Widget Register '],
    columns: [
      { key: 'serial', label: 'Serial number', type: 'text', required: true, unique: true },
      { key: 'cost', label: 'Purchase amount', aliases: ['Cost', 'Amount'], type: 'money', required: true },
      { key: 'nbv', label: 'Net Book Value', type: 'money', computed: true }, // calculated columns are outputs, never inputs
    ],
    toDraft: async (trx, row, env) => {
      const id = newId();
      await trx('widgets.widget').insert({ id, department_id: null, cost: row.cost, created_by: env.ctx.user.id }); // enters as a DRAFT
      return id;
    },
    cancel: async (trx, ids) => { await trx('widgets.widget').whereIn('id', ids).update({ state: 'cancelled' }); },
  });

  // 5. ROUTES: declare the permission; the helper does auth, MFA gating, scope-ready ctx, validation, problem+json errors, OpenAPI.
  const w = api('/widgets');
  w.post('/:id/submit', {
    summary: 'Submit a widget for approval', permission: 'assets.registration.create', params: idParam, status: 200, idempotent: true,
    handler: async ({ ctx, params }) => {
      const doc = await db('widgets.widget').where({ id: params.id }).first();
      if (!doc) throw notFound('Widget');
      if (!can(ctx.user, 'assets.registration.create', { departmentId: doc.department_id })) throw forbidden(); // permission + SCOPE + state
      return db.transaction(async (trx) => {
        const inst = await workflow.submit(trx, ctx, 'REG', params.id);
        await audit(trx, ctx, { action: 'create', objectType: 'widget', objectId: params.id, after: { submitted: true } });
        return inst;
      });
    },
  });
  void z;

  // 6. EVERYTHING ELSE the platform lets you plug in
  registerAttachmentOwner('widget', { canView: (ctx) => can(ctx.user, 'assets.asset.view'), canAttach: (ctx) => can(ctx.user, 'assets.registration.create') });
  registerExitCheck(async (trx, userId) => ((await trx('widgets.widget').where({ created_by: userId, state: 'posted' }).first()) ? ['Holds registered widgets'] : [])); // blocks deactivation (exit clearance)
  registerDashboardTile({ key: 'widgets_total', title: 'Widgets', kind: 'number', permission: 'assets.asset.view', load: async (d) => ({ value: Number((await d('widgets.widget').count({ n: '*' }).first())?.n ?? 0) }) });
  defineJob('widgets.nightly', async () => { /* e.g. depreciation preview; idempotent */ }, { cron: '0 2 * * *' });
  // app.ts: mountModule('/widgets', w.router);   frontend: add a NAV entry in frontend/lib/nav.ts and use <DataList dataset="widgets" />
  void w;
}
