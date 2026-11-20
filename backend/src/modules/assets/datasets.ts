import { registerDataset } from '../reporting/datasets.js';
import { scopeFor } from '../iam/permissions.js';
import { descendantIds } from '../core/core.service.js';

/** Reporting datasets for the assets module. */
export function registerAssetDatasets(): void {

  // ── main asset register ────────────────────────────────────────────────────
  registerDataset({
    key: 'assets',
    label: 'Asset register',
    module: 'assets',
    description: 'All county assets with current value, location, custody and status',
    from: `assets.asset a
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id
      LEFT JOIN core.org_unit lu ON lu.id = a.location_unit_id
      LEFT JOIN iam.users cu ON cu.id = a.custodian_id
      LEFT JOIN tagging.asset_tag tg ON tg.asset_id = a.id AND tg.status = 'active'`,
    viewPermission: 'assets.asset.view',
    pk: 'a.id',
    link: '/registers/assets/{id}',
    searchColumns: ['asset_no', 'description', 'serial_no', 'make', 'model'],
    treasuryTemplate: 'CBK_FA_REGISTER',
    columns: [
      { key: 'asset_no', label: 'Asset no.', type: 'text', sql: 'a.asset_no', width: 20 },
      { key: 'description', label: 'Description', type: 'text', sql: 'a.description', width: 36 },
      { key: 'class_code', label: 'Class', type: 'enum', sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'serial_no', label: 'Serial / reg. no.', type: 'text', sql: 'a.serial_no', width: 20 },
      { key: 'make', label: 'Make', type: 'text', sql: 'a.make', width: 16 },
      { key: 'model', label: 'Model', type: 'text', sql: 'a.model', width: 16 },
      { key: 'year_of_purchase', label: 'Year', type: 'number', sql: 'a.year_of_purchase', width: 6 },
      { key: 'acquisition_date', label: 'Acquired', type: 'date', sql: 'a.acquisition_date', width: 12 },
      { key: 'acquisition_cost', label: 'Cost (KES)', type: 'money', sql: 'a.acquisition_cost', width: 16 },
      { key: 'accumulated_dep', label: 'Accum. dep. (KES)', type: 'money', sql: 'a.accumulated_dep', width: 16 },
      { key: 'nbv', label: 'NBV (KES)', type: 'money', sql: 'a.nbv', width: 16 },
      { key: 'owner_dept', label: 'Owner department', type: 'text', sql: 'ou.name', width: 28 },
      { key: 'location', label: 'Location', type: 'text', sql: 'lu.name', width: 24 },
      { key: 'custodian', label: 'Custodian', type: 'text', sql: 'cu.full_name', width: 24 },
      { key: 'tag_code', label: 'Tag code', type: 'text', sql: 'tg.tag_code', width: 18 },
      { key: 'lifecycle_status', label: 'Status', type: 'enum', sql: 'a.lifecycle_status',
        enumValues: ['draft','active','under_maintenance','signed_out','in_transfer','held_for_disposal','impaired','disposed','written_off'], width: 14 },
      { key: 'tag_status', label: 'Tag status', type: 'enum', sql: 'a.tag_status',
        enumValues: ['untagged','pending_tag','tagged','void'], width: 10 },
      { key: 'verification_status', label: 'Verification', type: 'enum', sql: 'a.verification_status',
        enumValues: ['unverified','verified','overdue','missing'], width: 12 },
      { key: 'last_verified_at', label: 'Last verified', type: 'date', sql: 'a.last_verified_at', width: 12 },
      { key: 'created_at', label: 'Registered', type: 'datetime', sql: 'a.created_at', width: 18 },
    ],
    defaultColumns: ['asset_no','description','class_code','acquisition_cost','nbv','owner_dept','lifecycle_status','tag_code'],
    defaultSort: [{ field: 'class_code', dir: 'asc' }, { field: 'asset_no', dir: 'asc' }],
    dateFields: ['acquisition_date', 'last_verified_at', 'created_at'],
    scope: async (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      const expanded = new Set<string>();
      // descendantIds is async; we do it synchronously via raw subquery instead
      if (s.departmentIds.length) {
        // Use recursive CTE to include descendants inline
        qb.whereRaw(
          `a.owner_unit_id IN (
            WITH RECURSIVE d AS (
              SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[])
              UNION ALL
              SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id
            ) SELECT id FROM d
          )`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0'); // own-only: no asset ownership
      }
    },
  });

  // ── asset ledger ───────────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_ledger',
    label: 'Asset ledger',
    module: 'assets',
    description: 'All financial movements on asset values (acquisition, depreciation, revaluation, disposal)',
    from: `assets.asset_ledger l
      JOIN assets.asset a ON a.id = l.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id`,
    viewPermission: 'assets.asset.view',
    pk: 'l.id',
    searchColumns: ['asset_no', 'tx_ref_no', 'event'],
    columns: [
      { key: 'posted_at', label: 'Date', type: 'date', sql: 'l.posted_at::date', width: 12 },
      { key: 'asset_no', label: 'Asset no.', type: 'text', sql: 'a.asset_no', width: 20 },
      { key: 'description', label: 'Description', type: 'text', sql: 'a.description', width: 32 },
      { key: 'class_code', label: 'Class', type: 'text', sql: 'a.class_code', width: 8 },
      { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
      { key: 'event', label: 'Event', type: 'text', sql: 'l.event', width: 22 },
      { key: 'tx_type', label: 'Tx type', type: 'text', sql: 'l.tx_type', width: 8 },
      { key: 'tx_ref_no', label: 'Reference', type: 'text', sql: 'l.tx_ref_no', width: 20 },
      { key: 'debit', label: 'Debit (KES)', type: 'money', sql: 'l.debit', width: 16 },
      { key: 'credit', label: 'Credit (KES)', type: 'money', sql: 'l.credit', width: 16 },
      { key: 'opening_nbv', label: 'Opening NBV', type: 'money', sql: 'l.opening_nbv', width: 16 },
      { key: 'closing_nbv', label: 'Closing NBV', type: 'money', sql: 'l.closing_nbv', width: 16 },
    ],
    defaultColumns: ['posted_at','asset_no','description','event','tx_ref_no','debit','credit','closing_nbv'],
    defaultSort: [{ field: 'posted_at', dir: 'desc' }],
    dateFields: ['posted_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `a.owner_unit_id IN (
            WITH RECURSIVE d AS (
              SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[])
              UNION ALL
              SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id
            ) SELECT id FROM d
          )`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── depreciation runs ──────────────────────────────────────────────────────
  registerDataset({
    key: 'dep_runs',
    label: 'Depreciation runs',
    module: 'valuation',
    description: 'Monthly DEP documents and their total charges',
    from: `valuation.dep_run r
      LEFT JOIN core.period p ON p.id = r.period_id`,
    viewPermission: 'valuation.depreciation.review',
    pk: 'r.id',
    columns: [
      { key: 'doc_no', label: 'Doc no.', type: 'text', sql: 'r.doc_no', width: 18 },
      { key: 'period', label: 'Period', type: 'text', sql: `p.starts_on || ' – ' || p.ends_on`, width: 22 },
      { key: 'asset_count', label: 'Assets', type: 'number', sql: 'r.asset_count', width: 8 },
      { key: 'total_charge', label: 'Total charge (KES)', type: 'money', sql: 'r.total_charge', width: 18 },
      { key: 'state', label: 'State', type: 'enum', sql: 'r.state', enumValues: ['draft','in_approval','posted','cancelled'], width: 10 },
      { key: 'created_at', label: 'Prepared', type: 'datetime', sql: 'r.created_at', width: 18 },
    ],
    defaultColumns: ['doc_no','period','asset_count','total_charge','state'],
    defaultSort: [{ field: 'created_at', dir: 'desc' }],
    dateFields: ['created_at'],
  });
}
