import { db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { can } from '../iam/permissions.js';
import { mayViewAssetDocs } from '../assets/assets.service.js';
import { registerAttachmentOwner, registerDocumentAttachments } from './files.service.js';

/**
 * Who may see and add supporting documents (photos, reports, letters…) on the
 * records people fill in across the system. The owner type is the record's
 * table, e.g. `assets.disposal`. Nothing is deleted: a document is voided, and a
 * new version can be attached.
 *
 * Records about one asset follow the asset: you see their documents if you can
 * see the asset. Adding needs the permission that creates the record, and for
 * records that go for approval only while they are a draft or returned, so
 * approvers decide on a fixed set of documents.
 */

const anyOf = (ctx: Ctx, perms: string[]) => perms.some((p) => can(ctx.user, p));
const EDITABLE = ['draft', 'returned'];

interface AssetRecord {
  table: string;
  /** Permissions that may add documents. */
  attach: string[];
  /** Only while the record is in one of these states (approval documents). */
  states?: string[];
  /** For records whose asset is optional (class revaluations, leases of unregistered land): who may see them then. */
  viewWithoutAsset?: string[];
}

const ASSET_RECORDS: AssetRecord[] = [
  { table: 'tagging.verification', attach: ['assets.verification.create'] },
  { table: 'assets.maintenance_log', attach: ['assets.registration.create'] },
  { table: 'assets.signout', attach: ['assets.signout.create'] },
  { table: 'assets.disposal', attach: ['assets.disposal.create'], states: EDITABLE },
  { table: 'assets.loss', attach: ['assets.loss.create'], states: EDITABLE },
  { table: 'assets.owner_change', attach: ['assets.transfer.create'], states: EDITABLE },
  {
    table: 'valuation.revaluation', attach: ['valuation.revaluation.create'], states: EDITABLE,
    viewWithoutAsset: ['valuation.revaluation.create', 'valuation.revaluation.validate_post', 'assets.asset.view'],
  },
  {
    table: 'assets.lease', attach: ['registers.legal.create', 'assets.registration.create'],
    viewWithoutAsset: ['registers.legal.view', 'assets.registration.create'],
  },
];

/**
 * Registers and documents not tied to one asset: permission to view the register, and to create in it.
 * `states` as for asset records: approval documents take documents only while editable.
 */
const REGISTER_RECORDS: { table: string; view: string[]; attach: string[]; states?: string[] }[] = [
  { table: 'inventory.stocktake', view: ['inventory.stocktake.view'], attach: ['inventory.stocktake.create'] },
  { table: 'inventory.store_transfer', view: ['inventory.store.view'], attach: ['inventory.transfer.create'] },
  { table: 'projects.wip_project', view: ['projects.wip.view'], attach: ['projects.wip.create'] },
  { table: 'projects.wip_cost', view: ['projects.wip.view'], attach: ['projects.wip.create'], states: EDITABLE },
  ...['guarantee', 'litigation', 'stock_loss'].map((t) => ({ table: `legal.${t}`, view: ['registers.legal.view'], attach: ['registers.legal.create'] })),
  ...['bank_account', 'cash_float', 'imprest', 'receivable', 'payable', 'loan_receivable', 'loan_payable', 'investment', 'pension', 'accrual', 'contingent_liability']
    .map((t) => ({ table: `finance.${t}`, view: ['registers.financial.view'], attach: ['registers.financial.create'] })),
];

/** Approval documents and where their documents live, so approvers see them on the approval screen. */
const DOCUMENT_OWNERS: Record<string, string> = {
  REG: 'registration', OPN: 'registration', TIN: 'registration',
  DSP: 'assets.disposal', LOS: 'assets.loss', OWN: 'assets.owner_change', LSE: 'assets.lease',
  RVL: 'valuation.revaluation', IMP: 'valuation.revaluation',
  GRN: 'inventory.grn', REQ: 'inventory.requisition', STK: 'inventory.stocktake',
  WOP: 'projects.wip_project', WCO: 'projects.wip_cost',
};

/** The owner types the API accepts, for the frontend and tests. */
export const RECORD_OWNER_TYPES = [...ASSET_RECORDS.map((r) => r.table), ...REGISTER_RECORDS.map((r) => r.table)];

/**
 * The record, or undefined when there is none. An id that is not a uuid cannot
 * name a record, so Postgres's "invalid text representation" (22P02) also reads
 * as missing; any other error (connection, schema) is real and is thrown.
 */
const rowOf = (table: string, id: string, cols: string[]) =>
  db(table).where({ id }).first(cols).catch((e: { code?: string }) => {
    if (e?.code === '22P02') return undefined;
    throw e;
  });

export function registerRecordAttachmentOwners(): void {
  for (const r of ASSET_RECORDS) {
    const cols = ['asset_id', ...(r.states ? ['state'] : [])];
    const mayView = async (ctx: Ctx, id: string) => {
      const row = await rowOf(r.table, id, cols);
      if (!row) return false;
      if (!row.asset_id) return anyOf(ctx, r.viewWithoutAsset ?? []);
      return mayViewAssetDocs(db, ctx, row.asset_id);
    };
    registerAttachmentOwner(r.table, {
      canView: mayView,
      canAttach: async (ctx, id) => {
        if (!anyOf(ctx, r.attach)) return false;
        if (r.states) {
          const row = await rowOf(r.table, id, ['state']);
          if (!row || !r.states.includes(row.state)) return false;
        }
        return mayView(ctx, id);
      },
    });
  }
  for (const r of REGISTER_RECORDS) {
    const exists = async (id: string) => !!(await rowOf(r.table, id, ['id']));
    const editable = async (id: string) => {
      if (!r.states) return exists(id);
      const row = await rowOf(r.table, id, ['state']);
      return !!row && r.states.includes(row.state);
    };
    registerAttachmentOwner(r.table, {
      canView: async (ctx, id) => anyOf(ctx, [...r.view, ...r.attach]) && exists(id),
      canAttach: async (ctx, id) => anyOf(ctx, r.attach) && editable(id),
    });
  }
  for (const [code, owner] of Object.entries(DOCUMENT_OWNERS)) registerDocumentAttachments(code, owner);
}
