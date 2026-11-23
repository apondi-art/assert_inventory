import type { Db } from '../platform/db.js';
import { syncDefaultGrants } from '../modules/iam/rbac.service.js';
import { ROLE_CODES, RoleInfo } from '../contracts/roles.js';
import { GRANTS, SELF_GRANT_FORBIDDEN, describePermission } from '../contracts/permissions.js';
import { defaultLabel } from '../contracts/permission-labels.js';
import { DOCUMENT_TYPES } from '../contracts/workflow-defaults.js';
import { EVENTS } from '../modules/notifications/events.js';
import { saveRoute } from '../modules/workflow/routes.service.js';
import { loadMatrix } from '../modules/iam/permissions.js';

/** Departments and municipalities at go-live (guide §3). Codes are proposals; the County confirms them. */
export const DEPARTMENTS: [string, string, string, string][] = [
  ['LANDS', 'Lands, Housing and Physical Planning', 'department', 'Department'],
  ['AGRIC', 'Agriculture, Livestock and Fisheries', 'department', 'Department'],
  ['CITY', 'City of Kisumu', 'department', 'City board'],
  ['CPSB', 'County Public Service Board', 'department', 'Board'],
  ['EDUC', 'Education, Technical Training, Innovation and Social Services', 'department', 'Department'],
  ['INFRA', 'Infrastructure, Energy and Public Works', 'department', 'Department'],
  ['FIN', 'Finance, Economic Planning and ICT Services', 'department', 'Department'],
  ['TRADE', 'Trade, Tourism, Industry and Marketing', 'department', 'Department'],
  ['HEALTH', 'Medical Services, Public Health and Sanitation', 'department', 'Department'],
  ['SPORTS', 'Sports, Culture, Gender and Youth Affairs', 'department', 'Department'],
  ['WATER', 'Water, Environment, Natural Resources and Climate Change', 'department', 'Department'],
  ['PSCA', 'Public Service, County Administration and Participatory Development', 'department', 'Department'],
  ['ATTY', 'County Attorney', 'department', 'Office'],
  ['AHERO', 'Ahero Awasi Municipality', 'municipality', 'Municipality'],
  ['MASENO', 'Maseno Holo Municipality', 'municipality', 'Municipality'],
  ['KOMBEWA', 'Kombewa Bodi Municipality', 'municipality', 'Municipality'],
  ['KATITO', 'Katito Pap Onditi Municipality', 'municipality', 'Municipality'],
  ['MUHORONI', 'Muhoroni Chemelil Municipality', 'municipality', 'Municipality'],
];

type Attrs = Record<string, unknown>;
const ASSET_CLASSES: [string, string, Attrs][] = [
  ['LAND', 'Land and investment property (land)', { register: 'Land Register', depreciable: false, measuredBy: 'Cost / fair value', method: 'none' }],
  ['BLDG', 'Buildings and investment property', { register: 'Building Register', depreciable: true, measuredBy: 'Cost / valuation', method: 'straight_line' }],
  ['MV', 'Motor vehicles', { register: 'Motor Vehicle Register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['OFF', 'Office equipment', { register: 'Office equipment register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['ICT', 'ICT and computer equipment', { register: 'ICT Computer Register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['FURN', 'Furniture and fittings', { register: 'Furniture&Fittings', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['PM', 'Plant and machinery', { register: 'Plant &Machinery Register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['PTA', 'Portable and attractive items', { register: 'Portable &attractive Items', depreciable: true, measuredBy: 'Cost', method: 'straight_line', attractive: true }],
  ['INTG', 'Intangible assets', { register: 'Intangible Asset Register', depreciable: true, measuredBy: 'Cost / fair value', method: 'straight_line' }],
  ['RAIL', 'Railway', { register: 'Railway register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['ROAD', 'Roads infrastructure', { register: 'Roads Infastructure register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['INFRA', 'Other infrastructure (water works, bridges, markets)', { register: 'Other Infastructure register', depreciable: true, measuredBy: 'Cost', method: 'straight_line' }],
  ['BIO', 'Biological assets', { register: 'Biological register', depreciable: true, measuredBy: 'Qty × unit cost / fair value', method: 'straight_line' }],
  ['SUBS', 'Subsoil assets', { register: 'Subsoil register', depreciable: true, measuredBy: 'Qty and value roll-forward', method: 'depletion' }],
  ['WIP', 'Work in progress', { register: 'Work in progress register', depreciable: false, measuredBy: 'Cost to date', method: 'none' }],
];

const CATEGORIES: Record<string, string[]> = {
  ICT: ['Laptop', 'Desktop', 'Server', 'Printer', 'Network switch', 'Tablet'],
  MV: ['Saloon car', 'Pick-up', 'Lorry', 'Bus', 'Ambulance', 'Motorcycle', 'Tractor'],
  FURN: ['Desk', 'Chair', 'Cabinet', 'Table', 'Shelving'],
  OFF: ['Photocopier', 'Projector', 'Air conditioner', 'Safe', 'Telephone'],
  PM: ['Generator', 'Water pump', 'Grader', 'Excavator'],
  BLDG: ['Office block', 'Hospital', 'School', 'Market', 'Residential'],
};

const sets: { code: string; name: string; desc?: string; system?: boolean; values: [string, string, Attrs?][] }[] = [
  { code: 'asset_class', name: 'Asset classes', desc: 'Each class maps to one Excel register and one Treasury template', system: true, values: ASSET_CLASSES },
  { code: 'asset_category', name: 'Asset categories and sub-categories', desc: 'Configured by the AMU per class', values: [] },
  { code: 'source_of_funds', name: 'Sources of funds', values: [['CRF', 'County Revenue Fund'], ['EQSHARE', 'Equitable share'], ['CGRANT', 'Conditional grants'], ['DPARTNER', 'Development partners'], ['PPP', 'Public-private partnership'], ['DONATION', 'Donations'], ['LOAN', 'Loan'], ['NGTRANSFER', 'National government transfer']] },
  { code: 'acquisition_mode', name: 'Modes of acquisition', values: [['PURCHASE', 'Purchase'], ['CONSTRUCTION', 'Construction'], ['TRANSFER_IN', 'Transfer in'], ['DONATION', 'Donation'], ['LEASE', 'Lease'], ['CONFISCATION', 'Confiscation']] },
  { code: 'condition', name: 'Asset conditions', values: [['NEW', 'New'], ['GOOD', 'Good'], ['FAIR', 'Fair'], ['POOR', 'Poor'], ['UNSERVICEABLE', 'Unserviceable'], ['OBSOLETE', 'Obsolete']] },
  { code: 'reason_code', name: 'Reason codes', desc: 'For adjustments, losses, returns and write-offs', values: [['ADJ_COUNT', 'Stock-count variance', { kind: 'adjustment' }], ['ADJ_DAMAGE', 'Damaged goods', { kind: 'adjustment' }], ['LOSS_THEFT', 'Theft', { kind: 'loss' }], ['LOSS_DESTROYED', 'Destroyed', { kind: 'loss' }], ['LOSS_DAMAGE', 'Damage', { kind: 'loss' }], ['LOSS_EXPIRY', 'Expiry', { kind: 'loss' }], ['LOSS_SHORTAGE', 'Shortage', { kind: 'loss' }], ['RET_FAULTY', 'Faulty on delivery', { kind: 'return' }], ['WO_OBSOLETE', 'Obsolete / unserviceable', { kind: 'write_off' }]] },
  { code: 'disposal_method', name: 'Disposal methods', values: [['AUCTION', 'Auction'], ['TENDER', 'Tender'], ['TRADE_IN', 'Trade-in'], ['DESTRUCTION', 'Destruction'], ['TRANSFER', 'Transfer to another entity']] },
  { code: 'document_type', name: 'Attachment types', values: [['TITLE_DEED', 'Title deed'], ['LOGBOOK', 'Logbook'], ['INVOICE', 'Invoice'], ['PV', 'Payment voucher'], ['DELIVERY_NOTE', 'Delivery note'], ['INSPECTION_CERT', 'Inspection and acceptance certificate'], ['PHOTO', 'Photo'], ['VALUATION_REPORT', 'Valuation report'], ['BOS_REPORT', 'Board of survey report'], ['POLICE_ABSTRACT', 'Police abstract'], ['AGREEMENT', 'Agreement'], ['MEMO', 'Memo / justification'], ['OTHER', 'Other']] },
  { code: 'uom', name: 'Units of measure', values: [['PCS', 'Pieces'], ['KG', 'Kilograms'], ['L', 'Litres'], ['M', 'Metres'], ['M2', 'Square metres'], ['HA', 'Hectares'], ['ACRE', 'Acres'], ['BOX', 'Boxes'], ['SET', 'Sets'], ['REAM', 'Reams'], ['PKT', 'Packets']] },
  { code: 'currency', name: 'Currencies', values: [['KES', 'Kenya shilling'], ['USD', 'US dollar'], ['EUR', 'Euro'], ['GBP', 'Pound sterling']] },
  { code: 'bank', name: 'Banks', values: [['CBK', 'Central Bank of Kenya'], ['KCB', 'KCB Bank'], ['EQUITY', 'Equity Bank'], ['COOP', 'Co-operative Bank'], ['ABSA', 'Absa Bank Kenya'], ['STANBIC', 'Stanbic Bank']] },
  { code: 'supplier', name: 'Suppliers', desc: 'Maintained by the AMU / procurement', values: [] },
  { code: 'approval_threshold', name: 'Approval thresholds', desc: 'Value bands that add approval steps. The County supplies the amounts.', values: [] },
];

const HOLIDAYS: [string, string][] = [
  ['2026-10-20', 'Mashujaa Day'], ['2026-12-12', 'Jamhuri Day'], ['2026-12-25', 'Christmas Day'], ['2026-12-26', 'Boxing Day'],
  ['2027-01-01', "New Year's Day"], ['2027-03-26', 'Good Friday'], ['2027-03-29', 'Easter Monday'], ['2027-05-01', 'Labour Day'], ['2027-06-01', 'Madaraka Day'],
];

export async function seedReference(db: Db): Promise<void> {
  // roles
  for (const c of ROLE_CODES) {
    const r = RoleInfo[c];
    await db('iam.roles').insert({ code: c, name: r.name, short_name: r.shortName, default_scope: r.defaultScope, scope_text: r.scope, description: r.description }).onConflict('code').ignore(); // never overwrite wording an admin edited
  }
  // permissions: only NEW keys get their default grants, so matrix edits survive re-seeding
  const known = new Set((await db('iam.permissions').select('key')).map((r) => r.key as string));
  for (const [key, roles] of Object.entries(GRANTS)) {
    if (known.has(key)) continue;
    const d = describePermission(key);
    await db('iam.permissions').insert({ key, module: d.module, object: d.object, action: d.action, statutory: SELF_GRANT_FORBIDDEN.has(key), default_roles: [...roles].sort() });
    for (const role of roles) await db('iam.role_permissions').insert({ role_code: role, permission_key: key });
  }
  // a key that already exists keeps the County's grants; a changed default is proposed for review instead
  await syncDefaultGrants(db);
  // plain-language wording: fill defaults only where nothing has been written, so admin edits survive re-seeding
  for (const key of Object.keys(GRANTS)) {
    const d = defaultLabel(key);
    await db('iam.permissions').where({ key }).whereNull('label').update({ label: d.label });
    await db('iam.permissions').where({ key }).whereNull('description').update({ description: d.description });
    await db('iam.permissions').where({ key }).whereNull('group_label').update({ group_label: d.group, sort_order: d.order });
  }
  await loadMatrix(db);

  // organisation tree
  const county = await db('core.org_unit').where({ kind: 'county', code: 'KISUMU' }).first()
    ?? (await db('core.org_unit').insert({ kind: 'county', code: 'KISUMU', name: 'County Government of Kisumu', unit_type: 'County' }).returning('*'))[0];
  for (const [code, name, kind, type] of DEPARTMENTS) {
    await db('core.org_unit').insert({ kind, code, name, unit_type: type, parent_id: county.id }).onConflict(['kind', 'code']).ignore();
  }
  const fin = await db('core.org_unit').where({ kind: 'department', code: 'FIN' }).first();
  await db('core.org_unit').insert({ kind: 'store', code: 'MAINSTORE', name: 'Main County Store', unit_type: 'Main store', parent_id: fin.id, is_main_store: true }).onConflict(['kind', 'code']).ignore();

  // code tables
  for (const s of sets) {
    await db('core.code_set').insert({ code: s.code, name: s.name, description: s.desc ?? null, system: s.system ?? false }).onConflict('code').ignore();
    let i = 0;
    for (const [code, name, attrs] of s.values) {
      await db('core.code_value').insert({ set_code: s.code, code, name, attrs: JSON.stringify(attrs ?? {}), sort_order: i++ }).onConflict(['set_code', 'code']).ignore();
    }
  }
  for (const [cls, names] of Object.entries(CATEGORIES)) {
    const parent = await db('core.code_value').where({ set_code: 'asset_class', code: cls }).first('id');
    let i = 0;
    for (const n of names) {
      await db('core.code_value').insert({ set_code: 'asset_category', code: `${cls}-${n.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`, name: n, parent_id: parent?.id ?? null, attrs: JSON.stringify({ class: cls }), sort_order: i++ }).onConflict(['set_code', 'code']).ignore();
    }
  }

  // financial year 2026-27
  const fy = await db('core.financial_year').where({ code: '2026-27' }).first();
  if (!fy) {
    const [row] = await db('core.financial_year').insert({ code: '2026-27', starts_on: '2026-07-01', ends_on: '2027-06-30' }).returning('*');
    for (let i = 0; i < 12; i++) {
      const m = (6 + i) % 12;
      const y = 2026 + (6 + i >= 12 ? 1 : 0);
      const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const p = (d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      await db('core.period').insert({ financial_year_id: row.id, number: i + 1, starts_on: p(1), ends_on: p(last) });
    }
    await db('core.period').insert({ financial_year_id: row.id, number: 13, is_adjustment: true, starts_on: '2027-06-30', ends_on: '2027-06-30' });
  }
  for (const [d, n] of HOLIDAYS) await db('core.public_holiday').insert({ on_date: d, name: n }).onConflict('on_date').ignore();

  // number formats
  const formats: [string, string, string, string[]][] = [
    ['ASSET', 'Asset code', 'KSM-{CLASS}-{DEPT}-{YEAR}-{SEQ:5}', ['CLASS', 'YEAR']],
    ['TAG_CODE', 'Asset tag code (physical label)', 'KSM-{CLASS}-{SEQ:6}', ['CLASS']],
    ['WIP', 'Work-in-progress project', 'WIP-{DEPT}-{FY}-{SEQ:3}', ['DEPT', 'FY']],
    ['IMPORT', 'Import batch', 'IMP-{YEAR}-{SEQ:5}', ['YEAR']],
    ['REPORT', 'Report / export reference', 'RPT-{YEAR}-{SEQ:6}', ['YEAR']],
    ['TPACK', 'Treasury Pack', 'TPACK/{YEAR}/{SEQ:4}', ['YEAR']],
    ['ISS', 'Issue note (stock issued to department)', 'ISS/{DEPT}/{FY}/{SEQ:6}', ['DEPT', 'FY']],
    ['STO', 'Store transfer between stores', 'STO/{DEPT}/{FY}/{SEQ:6}', ['DEPT', 'FY']],
    ...DOCUMENT_TYPES.map((d): [string, string, string, string[]] => [d.code, d.name, `${d.code}/{DEPT}/{FY}/{SEQ:6}`, ['DEPT', 'FY']]),
  ];
  for (const [key, description, template, scope] of formats) {
    await db('core.number_format').insert({ key, description, template, scope_tokens: db.raw('?::text[]', [`{${scope.join(',')}}`]) }).onConflict('key').ignore();
  }

  // notification templates (never overwrite edited wording)
  for (const e of EVENTS) {
    await db('notifications.template').insert({
      event_type: e.type, description: e.description, title_tpl: e.title, body_tpl: e.body, email_subject_tpl: e.title, mandatory: e.mandatory,
      channels: db.raw('?::text[]', [e.email ? '{in_app,email}' : '{in_app}']),
    }).onConflict('event_type').ignore();
  }

  // document types + default approval routes
  for (const d of DOCUMENT_TYPES) {
    const proc = { group_label: d.group, description: d.description, start_text: d.start, outcome_text: d.outcome, initiator_roles: db.raw('?::text[]', [`{${(d.startedBy === 'system' ? [] : d.startedBy).join(',')}}`]), started_by_system: d.startedBy === 'system', sort_order: DOCUMENT_TYPES.indexOf(d) };
    await db('workflow.document_type').insert({ code: d.code, name: d.name, module: d.module, permission_prefix: d.prefix, ...proc }).onConflict('code').merge({ name: d.name, module: d.module, permission_prefix: d.prefix, ...proc });
    const has = await db('workflow.route').where({ document_type: d.code }).first('id');
    if (!has && d.steps.length) await saveRoute(db, null, { documentType: d.code, name: `${d.name} — default`, steps: d.steps });
    for (const v of d.variants ?? []) {
      const name = `${d.name} — ${v.name}`;
      if (!(await db('workflow.route').where({ document_type: d.code, name }).first('id'))) await saveRoute(db, null, { documentType: d.code, name, conditions: v.conditions, steps: v.steps });
    }
  }

  // abbreviations — seed once, never overwrite manual edits
  const abbreviations: [string, string][] = [
    ['GRN',  'Goods Received Note'],
    ['LPO',  'Local Purchase Order'],
    ['REQ',  'Requisition'],
    ['STK',  'Stock-take'],
    ['STO',  'Store Transfer Order'],
    ['REG',  'Register new asset'],
    ['OPN',  'Opening balance'],
    ['TIN',  'Transfer in / donation'],
    ['AMD',  'Amendment'],
    ['RCL',  'Reclassification'],
    ['MNT',  'Major maintenance'],
    ['FND',  'Found / recovered asset'],
    ['TRF',  'Transfer'],
    ['DSP',  'Disposal'],
    ['LOS',  'Loss Report'],
    ['CAP',  'Capitalisation'],
    ['SGO',  'Sign-Out'],
    ['SGI',  'Sign-In'],
    ['OWN',  'Ownership Change'],
    ['RMN',  'Routine Maintenance'],
    ['LSE',  'Lease'],
    ['DEP',  'Depreciation'],
    ['RVL',  'Revaluation'],
    ['IMP',  'Impairment'],
    ['NBV',  'Net Book Value'],
    ['WIP',  'Work in Progress'],
    ['AMU',  'Asset Management Unit'],
    ['MSK',  'Main County Storekeeper'],
    ['DACO', 'Departmental Accounting Officer'],
    ['DASO', 'Departmental Asset Officer'],
    ['HAMU', 'Head of Asset Management Unit'],
    ['AMUO', 'AMU Officer'],
    ['PROC', 'Procurement / Disposal Committee Secretary'],
    ['FACC', 'Finance Accountant'],
    ['IA',   'Internal Audit'],
    ['DF',   'Director of Finance'],
    ['CECM', 'CECM — Finance'],
    ['ICT',  'ICT System Administrator'],
    ['KES',  'Kenyan Shilling'],
  ];
  for (const [code, meaning] of abbreviations) {
    await db('core.abbreviation').insert({ code, meaning }).onConflict('code').ignore();
  }
}
