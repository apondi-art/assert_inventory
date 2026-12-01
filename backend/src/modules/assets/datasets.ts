import { registerDataset } from '../reporting/datasets.js';
import { registerDashboardTile } from '../reporting/reporting.service.js';
import { scopeFor } from '../iam/permissions.js';
import { allClassFields } from './class-fields.js';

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
      LEFT JOIN tagging.asset_tag tg ON tg.asset_id = a.id AND tg.status = 'active'
      LEFT JOIN core.code_value sf ON sf.id = a.source_of_funds_id`,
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
      { key: 'source_of_funds', label: 'Source of funds', type: 'text', sql: "COALESCE(sf.name,'Not specified')", width: 24 },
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
      // Class-specific details (title deed no., chassis no., road length…), so reports can filter and group on them.
      ...allClassFields().map((c) => ({
        key: `attr_${c.key}`,
        label: c.unit && c.type === 'number' ? `${c.label} (${c.unit})` : c.label,
        type: (c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text') as 'number' | 'date' | 'text',
        sql: c.type === 'number' ? `NULLIF(a.attrs->>'${c.key}', '')::numeric`
          : c.type === 'date' ? `NULLIF(a.attrs->>'${c.key}', '')::date`
          // A point list reads "A: lat, lng; B: lat, lng…", the same as on the document.
          : c.type === 'gps_list' ? `CASE WHEN jsonb_typeof(a.attrs->'${c.key}') = 'array' THEN (SELECT string_agg(chr(64 + n::int) || ': ' || p, '; ' ORDER BY n) FROM jsonb_array_elements_text(a.attrs->'${c.key}') WITH ORDINALITY AS t(p, n)) ELSE a.attrs->>'${c.key}' END`
          : `a.attrs->>'${c.key}'`,
        width: 18,
      })),
    ],
    defaultColumns: ['asset_no','description','class_code','acquisition_cost','nbv','owner_dept','lifecycle_status','tag_code'],
    defaultSort: [{ field: 'class_code', dir: 'asc' }, { field: 'asset_no', dir: 'asc' }],
    dateFields: ['acquisition_date', 'last_verified_at', 'created_at'],
    scope: async (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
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
    alsoViewedBy: ['valuation.depreciation.validate_post'],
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

  // ── depreciation detail (per-asset charges) ────────────────────────────────
  registerDataset({
    key: 'dep_lines',
    label: 'Depreciation detail',
    module: 'valuation',
    description: 'Per-asset depreciation charges — filter by class, department or period to see exactly what was charged',
    from: `valuation.dep_line dl
      JOIN valuation.dep_run dr ON dr.id = dl.dep_run_id
      JOIN assets.asset a ON a.id = dl.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id
      LEFT JOIN core.period p ON p.id = dr.period_id`,
    viewPermission: 'valuation.depreciation.review',
    alsoViewedBy: ['valuation.depreciation.validate_post'],
    pk: 'dl.id',
    searchColumns: ['asset_no', 'description', 'doc_no'],
    columns: [
      { key: 'doc_no',       label: 'DEP run',           type: 'text',   sql: 'dr.doc_no',                             width: 18 },
      { key: 'period',       label: 'Period',             type: 'text',   sql: `p.starts_on || ' – ' || p.ends_on`,    width: 22 },
      { key: 'run_state',    label: 'Run state',          type: 'enum',   sql: 'dr.state', enumValues: ['draft','in_approval','posted','cancelled'], width: 10 },
      { key: 'asset_no',     label: 'Asset no.',          type: 'text',   sql: 'a.asset_no',                           width: 20 },
      { key: 'description',  label: 'Description',        type: 'text',   sql: 'a.description',                        width: 34 },
      { key: 'class_code',   label: 'Class',              type: 'enum',   sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'owner_dept',   label: 'Department',         type: 'text',   sql: 'ou.name',                              width: 26 },
      { key: 'method',       label: 'Method',             type: 'text',   sql: 'dl.method',                            width: 16 },
      { key: 'opening_nbv',  label: 'Opening NBV (KES)',  type: 'money',  sql: 'dl.opening_nbv',                       width: 18 },
      { key: 'charge',       label: 'Charge (KES)',       type: 'money',  sql: 'dl.charge',                            width: 16 },
      { key: 'closing_nbv',  label: 'Closing NBV (KES)',  type: 'money',  sql: 'dl.closing_nbv',                       width: 18 },
    ],
    defaultColumns: ['doc_no','period','asset_no','description','class_code','owner_dept','charge','closing_nbv'],
    defaultSort: [{ field: 'doc_no', dir: 'desc' }, { field: 'class_code', dir: 'asc' }],
    dateFields: [],
  });

  // ── depreciation rates ─────────────────────────────────────────────────────
  registerDataset({
    key: 'dep_rates',
    label: 'Depreciation rates',
    module: 'valuation',
    description: 'Active and historical depreciation rates by asset class',
    from: `valuation.rate r`,
    viewPermission: 'valuation.rate.create',
    alsoViewedBy: ['valuation.rate.approve'],
    pk: 'r.id',
    searchColumns: ['class_code'],
    columns: [
      { key: 'class_code',        label: 'Class code',        type: 'text',   sql: 'r.class_code',       width: 10 },
      { key: 'method',            label: 'Method',            type: 'enum',   sql: 'r.method',
        enumValues: ['straight_line','reducing_balance','units_of_production','depletion','none'],          width: 20 },
      { key: 'annual_rate_pct',   label: 'Annual rate %',     type: 'number', sql: 'r.annual_rate_pct',   width: 14 },
      { key: 'useful_life_years', label: 'Useful life (yrs)', type: 'number', sql: 'r.useful_life_years', width: 14 },
      { key: 'residual_pct',      label: 'Residual %',        type: 'number', sql: 'r.residual_pct',      width: 12 },
      { key: 'effective_from',    label: 'Effective from',    type: 'date',   sql: 'r.effective_from',    width: 14 },
      { key: 'state',             label: 'State',             type: 'enum',   sql: 'r.state',
        enumValues: ['draft','in_approval','active','superseded','cancelled'],                              width: 10 },
    ],
    defaultColumns: ['class_code','method','annual_rate_pct','useful_life_years','residual_pct','effective_from','state'],
    defaultSort: [{ field: 'class_code', dir: 'asc' }, { field: 'effective_from', dir: 'desc' }],
    dateFields: ['effective_from'],
  });

  // ── asset disposals ───────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_disposals',
    label: 'Asset disposals',
    module: 'assets',
    description: 'DSP documents — disposals, sales, scraps and donations with actual proceeds and gain/loss',
    from: `assets.disposal d
      JOIN assets.asset a ON a.id = d.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id`,
    viewPermission: 'assets.disposal.create',
    pk: 'd.id',
    link: '/registers/assets/disposals/{id}',
    searchColumns: ['d.doc_no', 'a.asset_no', 'a.description'],
    columns: [
      { key: 'doc_no',           label: 'DSP no.',             type: 'text',   sql: "COALESCE(d.doc_no,'DRAFT')",  width: 18 },
      { key: 'asset_no',         label: 'Asset no.',           type: 'text',   sql: 'a.asset_no',                  width: 20 },
      { key: 'description',      label: 'Description',         type: 'text',   sql: 'a.description',               width: 34 },
      { key: 'class_code',       label: 'Class',               type: 'enum',   sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'owner_dept',       label: 'Department',          type: 'text',   sql: 'ou.name',                     width: 26 },
      { key: 'disposal_date',    label: 'Disposal date',       type: 'date',   sql: 'd.disposal_date',             width: 14 },
      { key: 'market_value',     label: 'Market value (KES)',  type: 'money',  sql: 'd.market_value',              width: 18 },
      { key: 'actual_proceeds',  label: 'Actual proceeds (KES)', type: 'money', sql: 'd.actual_proceeds',          width: 18 },
      { key: 'gain_loss',        label: 'Gain / loss (KES)',   type: 'money',  sql: 'd.gain_loss',                 width: 18 },
      { key: 'state',            label: 'State',               type: 'enum',   sql: 'd.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','returned','rejected','cancelled'], width: 10 },
    ],
    defaultColumns: ['doc_no','asset_no','description','class_code','owner_dept','disposal_date','actual_proceeds','gain_loss','state'],
    defaultSort: [{ field: 'disposal_date', dir: 'desc' }],
    dateFields: ['disposal_date'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `a.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── asset transfers ────────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_transfers',
    label: 'Asset transfers',
    module: 'assets',
    description: 'TRF documents — cross-department asset transfers with one row per asset line',
    from: `assets.transfer_line tl
      JOIN assets.transfer t ON t.id = tl.transfer_id
      JOIN assets.asset a ON a.id = tl.asset_id
      LEFT JOIN core.org_unit fd ON fd.id = t.from_dept_id
      LEFT JOIN core.org_unit td ON td.id = t.to_dept_id`,
    viewPermission: 'assets.transfer.create',
    pk: 'tl.id',
    searchColumns: ['t.doc_no', 'a.asset_no', 'a.description'],
    columns: [
      { key: 'doc_no',         label: 'TRF no.',       type: 'text',   sql: "COALESCE(t.doc_no,'DRAFT')", width: 18 },
      { key: 'transferred_on', label: 'Date',           type: 'date',   sql: 't.transferred_on',           width: 14 },
      { key: 'asset_no',       label: 'Asset no.',      type: 'text',   sql: 'a.asset_no',                 width: 20 },
      { key: 'description',    label: 'Description',    type: 'text',   sql: 'a.description',              width: 34 },
      { key: 'class_code',     label: 'Class',          type: 'enum',   sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'from_dept',      label: 'From dept.',     type: 'text',   sql: 'fd.name',                    width: 26 },
      { key: 'to_dept',        label: 'To dept.',       type: 'text',   sql: 'td.name',                    width: 26 },
      { key: 'state',          label: 'State',          type: 'enum',   sql: 't.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','returned','rejected','cancelled'], width: 10 },
    ],
    defaultColumns: ['doc_no','transferred_on','asset_no','description','class_code','from_dept','to_dept','state'],
    defaultSort: [{ field: 'transferred_on', dir: 'desc' }],
    dateFields: ['transferred_on'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `(t.from_dept_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)
          OR t.to_dept_id IN (WITH RECURSIVE d2 AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d2 ON d2.id = c.parent_id) SELECT id FROM d2))`,
          [s.departmentIds, s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── asset losses ───────────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_losses',
    label: 'Asset losses & write-offs',
    module: 'assets',
    description: 'LOS documents — theft, loss, damage and destruction with NBV at time of incident',
    from: `assets.loss l
      JOIN assets.asset a ON a.id = l.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id`,
    viewPermission: 'assets.loss.create',
    pk: 'l.id',
    searchColumns: ['l.doc_no', 'a.asset_no', 'a.description', 'l.police_ref'],
    columns: [
      { key: 'doc_no',        label: 'LOS no.',          type: 'text',   sql: "COALESCE(l.doc_no,'DRAFT')", width: 18 },
      { key: 'asset_no',      label: 'Asset no.',         type: 'text',   sql: 'a.asset_no',                 width: 20 },
      { key: 'description',   label: 'Description',       type: 'text',   sql: 'a.description',              width: 34 },
      { key: 'class_code',    label: 'Class',             type: 'enum',   sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'owner_dept',    label: 'Department',        type: 'text',   sql: 'ou.name',                    width: 26 },
      { key: 'incident_type', label: 'Incident type',     type: 'enum',   sql: 'l.incident_type',
        enumValues: ['loss','theft','damage','destruction'],                                                    width: 12 },
      { key: 'incident_date', label: 'Incident date',     type: 'date',   sql: 'l.incident_date',            width: 14 },
      { key: 'police_ref',    label: 'Police ref.',       type: 'text',   sql: "COALESCE(l.police_ref,'—')", width: 20 },
      { key: 'nbv_at_loss',   label: 'NBV at loss (KES)', type: 'money',  sql: 'l.nbv_at_loss',              width: 18 },
      { key: 'state',         label: 'State',             type: 'enum',   sql: 'l.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','returned','rejected','cancelled'], width: 10 },
    ],
    defaultColumns: ['doc_no','asset_no','description','class_code','owner_dept','incident_type','incident_date','nbv_at_loss','state'],
    defaultSort: [{ field: 'incident_date', dir: 'desc' }],
    dateFields: ['incident_date'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `a.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── asset sign-outs ────────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_signouts',
    label: 'Asset sign-outs',
    module: 'assets',
    description: 'SGO/SGI records — borrowed assets with return status (null returned_at = still out)',
    from: `assets.signout so
      JOIN assets.asset a ON a.id = so.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id
      LEFT JOIN iam.users bu ON bu.id = so.borrower_id`,
    viewPermission: 'assets.signout.create',
    pk: 'so.id',
    searchColumns: ['so.doc_no', 'a.asset_no', 'a.description', 'bu.full_name'],
    columns: [
      { key: 'doc_no',               label: 'SGO no.',              type: 'text',     sql: "COALESCE(so.doc_no,'DRAFT')", width: 18 },
      { key: 'asset_no',             label: 'Asset no.',             type: 'text',     sql: 'a.asset_no',                  width: 20 },
      { key: 'description',          label: 'Description',           type: 'text',     sql: 'a.description',               width: 34 },
      { key: 'class_code',           label: 'Class',                 type: 'enum',     sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'owner_dept',           label: 'Department',            type: 'text',     sql: 'ou.name',                     width: 26 },
      { key: 'borrower',             label: 'Borrower',              type: 'text',     sql: 'bu.full_name',                width: 24 },
      { key: 'purpose',              label: 'Purpose',               type: 'text',     sql: 'so.purpose',                  width: 28 },
      { key: 'signed_out_at',        label: 'Signed out',            type: 'date',     sql: 'so.signed_out_at::date',      width: 14 },
      { key: 'expected_return_date', label: 'Expected return',       type: 'date',     sql: 'so.expected_return_date',     width: 14 },
      { key: 'returned_at',          label: 'Returned',              type: 'date',     sql: 'so.returned_at::date',        width: 14 },
      { key: 'outstanding',          label: 'Outstanding',           type: 'boolean',  sql: '(so.returned_at IS NULL)',    width: 10 },
    ],
    defaultColumns: ['doc_no','asset_no','description','owner_dept','borrower','signed_out_at','expected_return_date','outstanding'],
    defaultSort: [{ field: 'signed_out_at', dir: 'desc' }],
    dateFields: ['signed_out_at', 'expected_return_date', 'returned_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `a.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── asset capitalisations ──────────────────────────────────────────────────
  registerDataset({
    key: 'asset_capitalisations',
    label: 'Asset capitalisations',
    module: 'assets',
    description: 'CAP documents — project costs capitalised to asset register (one row per line)',
    from: `assets.capitalisation_line cl
      JOIN assets.capitalisation cap ON cap.id = cl.capitalisation_id
      LEFT JOIN core.org_unit ou ON ou.id = cl.owner_unit_id`,
    viewPermission: 'assets.registration.create',
    pk: 'cl.id',
    searchColumns: ['cap.doc_no', 'cap.project_ref', 'cl.description'],
    columns: [
      { key: 'doc_no',              label: 'CAP no.',              type: 'text',   sql: "COALESCE(cap.doc_no,'DRAFT')",         width: 18 },
      { key: 'capitalisation_date', label: 'Capitalisation date',  type: 'date',   sql: 'cap.capitalisation_date',              width: 16 },
      { key: 'project_ref',         label: 'Project ref.',         type: 'text',   sql: "COALESCE(cap.project_ref,'—')",        width: 20 },
      { key: 'description',         label: 'Description',          type: 'text',   sql: 'cl.description',                       width: 34 },
      { key: 'class_code',          label: 'Class',                type: 'enum',   sql: 'cl.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'owner_dept',          label: 'Department',           type: 'text',   sql: 'ou.name',                              width: 26 },
      { key: 'amount',              label: 'Amount (KES)',          type: 'money',  sql: 'cl.amount',                            width: 18 },
      { key: 'state',               label: 'State',                type: 'enum',   sql: 'cap.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','returned','rejected','cancelled'], width: 10 },
    ],
    defaultColumns: ['doc_no','capitalisation_date','project_ref','description','class_code','owner_dept','amount','state'],
    defaultSort: [{ field: 'capitalisation_date', dir: 'desc' }],
    dateFields: ['capitalisation_date'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `cl.owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── asset owner changes ────────────────────────────────────────────────────
  registerDataset({
    key: 'asset_owner_changes',
    label: 'Asset owner changes',
    module: 'assets',
    description: 'OWN documents — departmental ownership transfers (not to be confused with physical transfers)',
    from: `assets.owner_change oc
      JOIN assets.asset a ON a.id = oc.asset_id
      LEFT JOIN core.org_unit fu ON fu.id = oc.from_unit_id
      LEFT JOIN core.org_unit tu ON tu.id = oc.to_unit_id`,
    viewPermission: 'assets.transfer.create',
    pk: 'oc.id',
    searchColumns: ['oc.doc_no', 'a.asset_no', 'a.description'],
    columns: [
      { key: 'doc_no',      label: 'OWN no.',       type: 'text',   sql: "COALESCE(oc.doc_no,'DRAFT')", width: 18 },
      { key: 'asset_no',    label: 'Asset no.',      type: 'text',   sql: 'a.asset_no',                  width: 20 },
      { key: 'description', label: 'Description',    type: 'text',   sql: 'a.description',               width: 34 },
      { key: 'class_code',  label: 'Class',          type: 'enum',   sql: 'a.class_code',
        enumValues: ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'], width: 8 },
      { key: 'from_dept',   label: 'From dept.',     type: 'text',   sql: "COALESCE(fu.name,'—')",       width: 26 },
      { key: 'to_dept',     label: 'To dept.',       type: 'text',   sql: 'tu.name',                     width: 26 },
      { key: 'reason',      label: 'Reason',         type: 'text',   sql: 'oc.reason',                   width: 30 },
      { key: 'state',       label: 'State',          type: 'enum',   sql: 'oc.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','returned','rejected','cancelled'], width: 10 },
      { key: 'created_at',  label: 'Raised',         type: 'datetime', sql: 'oc.created_at',             width: 18 },
    ],
    defaultColumns: ['doc_no','asset_no','description','class_code','from_dept','to_dept','reason','state'],
    defaultSort: [{ field: 'created_at', dir: 'desc' }],
    dateFields: ['created_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) {
        qb.whereRaw(
          `(oc.from_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)
          OR oc.to_unit_id IN (WITH RECURSIVE d2 AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d2 ON d2.id = c.parent_id) SELECT id FROM d2))`,
          [s.departmentIds, s.departmentIds],
        );
      } else {
        qb.whereRaw('1=0');
      }
    },
  });

  // ── revaluations & impairments (per-asset lines) ───────────────────────────
  registerDataset({
    key: 'revaluations',
    label: 'Revaluations & impairments',
    module: 'valuation',
    description: 'RVL and IMP documents showing the value change per asset',
    from: `valuation.revaluation_line rl
      JOIN valuation.revaluation rv ON rv.id = rl.revaluation_id
      JOIN assets.asset a ON a.id = rl.asset_id
      LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id`,
    viewPermission: 'valuation.revaluation.create',
    alsoViewedBy: ['valuation.revaluation.validate_post'],
    pk: 'rl.id',
    searchColumns: ['asset_no', 'description', 'doc_no'],
    columns: [
      { key: 'doc_no',         label: 'Doc no.',          type: 'text',   sql: 'rv.doc_no',                        width: 18 },
      { key: 'doc_type',       label: 'Type',             type: 'enum',   sql: 'rv.doc_type', enumValues: ['RVL','IMP'], width: 6 },
      { key: 'valuation_date', label: 'Valuation date',   type: 'date',   sql: 'rv.valuation_date',                width: 14 },
      { key: 'asset_no',       label: 'Asset no.',        type: 'text',   sql: 'a.asset_no',                       width: 20 },
      { key: 'description',    label: 'Description',      type: 'text',   sql: 'a.description',                    width: 34 },
      { key: 'class_code',     label: 'Class',            type: 'text',   sql: 'a.class_code',                     width: 8  },
      { key: 'owner_dept',     label: 'Department',       type: 'text',   sql: 'ou.name',                          width: 26 },
      { key: 'current_nbv',    label: 'NBV before (KES)', type: 'money',  sql: 'rl.current_nbv',                   width: 18 },
      { key: 'new_value',      label: 'New value (KES)',  type: 'money',  sql: 'rl.new_value',                     width: 18 },
      { key: 'adjustment',     label: 'Adjustment (KES)', type: 'money',  sql: 'rl.new_value - rl.current_nbv',    width: 18 },
      { key: 'state',          label: 'State',            type: 'enum',   sql: 'rv.state',
        enumValues: ['draft','in_approval','posted','cancelled'],                                            width: 10 },
    ],
    defaultColumns: ['doc_no','doc_type','valuation_date','asset_no','description','class_code','owner_dept','current_nbv','new_value','adjustment'],
    defaultSort: [{ field: 'valuation_date', dir: 'desc' }],
    dateFields: ['valuation_date'],
  });
}

// ── Dashboard tiles: assets, depreciation, inventory ──────────────────────────
export function registerAssetTiles(): void {

  // Total active assets — count + NBV, scoped to what the user can see
  registerDashboardTile({
    key: 'total_assets',
    title: 'Total assets (NBV)',
    kind: 'number',
    permission: 'assets.asset.view',
    link: '/reports/assets',
    load: async (db, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      const q = db('assets.asset').where('lifecycle_status', 'active');
      if (!s.countyWide && s.departmentIds.length) {
        q.whereRaw(
          `owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      }
      const row = await q.select(db.raw('COUNT(*)::int AS n, COALESCE(SUM(nbv),0)::numeric AS total')).first() as { n: number; total: string };
      return { value: `KES ${Number(row?.total ?? 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`, hint: `${row?.n ?? 0} active assets` };
    },
  });

  // NBV by asset class — bars chart, scoped
  registerDashboardTile({
    key: 'assets_by_class',
    title: 'Asset value by class',
    kind: 'bars',
    permission: 'assets.asset.view',
    link: '/reports/assets',
    load: async (db, ctx) => {
      const s = scopeFor(ctx.user, 'assets.asset.view');
      const q = db('assets.asset').where('lifecycle_status', 'active').groupBy('class_code').select('class_code', db.raw('COALESCE(SUM(nbv),0)::numeric AS total')).orderBy('total', 'desc');
      if (!s.countyWide && s.departmentIds.length) {
        q.whereRaw(
          `owner_unit_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
          [s.departmentIds],
        );
      }
      const rows = await q as unknown as { class_code: string; total: string }[];
      return { items: rows.map((r) => ({ label: r.class_code, value: Number(r.total) })) };
    },
  });

  // Total depreciation posted in the current financial year (Jul–Jun)
  registerDashboardTile({
    key: 'dep_this_fy',
    title: 'Depreciation — this financial year',
    kind: 'number',
    permission: 'valuation.depreciation.review',
    link: '/registers/valuation/dep-runs',
    load: async (db) => {
      // Kenya FY: Jul 1 – Jun 30. Determine start of current FY.
      const now = new Date();
      const fyStart = now.getMonth() >= 6
        ? `${now.getFullYear()}-07-01`
        : `${now.getFullYear() - 1}-07-01`;
      const row = await db('valuation.dep_run as r')
        .join('core.period as p', 'p.id', 'r.period_id')
        .where('r.state', 'posted')
        .where('p.starts_on', '>=', fyStart)
        .select(db.raw('COALESCE(SUM(r.total_charge),0)::numeric AS total, COUNT(*)::int AS runs'))
        .first() as { total: string; runs: number };
      return {
        value: `KES ${Number(row?.total ?? 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`,
        hint: `${row?.runs ?? 0} posted run(s) this FY`,
      };
    },
  });

  // Total stock value across all stores
  registerDashboardTile({
    key: 'stock_total_value',
    title: 'Total stock value (all stores)',
    kind: 'number',
    permission: 'inventory.store.view',
    link: '/reports/inventory_stock',
    load: async (db) => {
      const row = await db('inventory.stock_balance')
        .select(db.raw('COALESCE(SUM(total_value),0)::numeric AS total, COUNT(DISTINCT store_id)::int AS stores'))
        .first() as { total: string; stores: number };
      return {
        value: `KES ${Number(row?.total ?? 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`,
        hint: `across ${row?.stores ?? 0} store(s)`,
      };
    },
  });

  // Variants at or below reorder level
  registerDashboardTile({
    key: 'low_stock',
    title: 'Low stock alerts',
    kind: 'number',
    permission: 'inventory.store.view',
    link: '/registers/inventory/items',
    load: async (db) => {
      const row = await db('inventory.stock_balance as sb')
        .join('inventory.item_variant as v', 'v.id', 'sb.variant_id')
        .whereRaw('v.reorder_level IS NOT NULL AND sb.quantity <= v.reorder_level')
        .count({ n: '*' })
        .first() as { n: string };
      return {
        value: Number(row?.n ?? 0),
        hint: 'variant(s) at or below reorder level',
      };
    },
  });
}
