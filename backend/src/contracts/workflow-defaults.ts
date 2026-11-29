/**
 * Default document types and approval routes (guide §5 transaction catalogue, §11.2 WIP).
 * Routes are DATA: these are only the seed; the Head of AMU edits them in the UI and every
 * edit creates a new version. Dev B / Dev C: add yours here or call seedRoute() from your module seed.
 */
export interface StepDef {
  name: string;
  roles: string[];
  /** `role_only`: anyone holding the role qualifies, whatever their scope (for store-scoped roles). */
  scope?: 'initiator_department' | 'receiving_department' | 'county' | 'named_user' | 'role_only';
  kind?: 'approve' | 'endorse' | 'accept' | 'validate' | 'statutory_approve';
  sla?: number;
  canReturn?: boolean;
  esign?: boolean;
}
export interface DocTypeDef {
  code: string;
  /** Plain name of the process, e.g. "Register a new asset". */
  name: string;
  module: string;
  prefix: string;
  steps: StepDef[];
  /** Extra routes chosen by conditions (e.g. no department). The default route above is used otherwise. */
  variants?: { name: string; conditions: Record<string, unknown>; steps: StepDef[] }[];
  /** Section on the Workflows screen. */
  group: string;
  /** One sentence: what this process is for. */
  description: string;
  /** Roles that start it (drafts and submits). `'system'` when a scheduled job starts it. */
  startedBy: string[] | 'system';
  /** What the starter does, in plain words. */
  start: string;
  /** What is true once the last step is done. */
  outcome: string;
}

const daco: StepDef = { name: 'Departmental approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 };
const amu: StepDef = { name: 'AMU validation and posting', roles: ['AMUO', 'HAMU'], scope: 'county', kind: 'validate', sla: 48 };
const hamu = (name = 'Head of AMU approval'): StepDef => ({ name, roles: ['HAMU'], scope: 'county', kind: 'validate', sla: 48 });
const facc = (name: string, kind: StepDef['kind'] = 'approve'): StepDef => ({ name, roles: ['FACC'], scope: 'county', kind, sla: 72 });

const A = 'Assets';
const V = 'Valuation and depreciation';
const P = 'Projects (work in progress)';
const S = 'Stores and stock';
const R = 'Registers';

export const DOCUMENT_TYPES: DocTypeDef[] = [
  { code: 'REG', name: 'Register a new asset', module: 'assets', prefix: 'assets.registration', group: A, steps: [daco, amu],
    description: 'Bringing a newly acquired asset onto the county register.', startedBy: ['DASO', 'PROC'],
    start: 'Records the asset (description, cost, supplier, source of funds) and uploads the invoice, delivery note and inspection certificate. Procurement can start it from a purchase order.',
    outcome: 'The asset joins the county register with its permanent code, its cost entry and a request for a QR tag. Depreciation then follows the rate the Valuer has set for its class.' },
  { code: 'OPN', name: 'Load opening balances', module: 'assets', prefix: 'assets.registration', group: A, steps: [hamu('Head of AMU approval of opening balances')],
    description: 'Loading the existing Excel registers when the system goes live.', startedBy: ['AMUO'],
    start: 'Uploads the cleaned departmental registers through the import wizard as opening balances.', outcome: 'Assets are on the register with their opening cost and accumulated depreciation at the cut-over date.' },
  { code: 'TIN', name: 'Receive an asset by transfer or donation', module: 'assets', prefix: 'assets.registration', group: A, steps: [daco, amu],
    description: 'An asset arrives from another entity or a donor.', startedBy: ['DASO'],
    start: 'Records the asset at fair value with the donor or giving entity and the supporting documents.', outcome: 'The asset is registered at fair value with the donor recorded.' },
  { code: 'MOV', name: 'Move an asset within a department', module: 'assets', prefix: 'assets.movement', group: A, steps: [daco],
    description: 'Changing the room, building or station of an asset in the same department.', startedBy: ['DASO'],
    start: 'Scans or picks the asset, names the new location and the reason.', outcome: 'The asset shows its new location; the old one stays in its history.' },
  {
    code: 'TRF', name: 'Transfer an asset to another department', module: 'assets', prefix: 'assets.transfer', group: A,
    description: 'Passing an asset from one department to another.', startedBy: ['DASO'],
    start: 'In the sending department, picks the assets, the receiving department, the reason and the moving date.',
    outcome: 'The receiving department becomes the custodian and the location and custodian change. The asset keeps its code and its full history.',
    steps: [
      { name: 'Sending department release', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 },
      { name: 'Receiving department acceptance', roles: ['DACO'], scope: 'receiving_department', kind: 'accept', sla: 48 },
      { ...amu, name: 'AMU validation' },
    ],
  },
  { code: 'HOV', name: 'Hand over assets when a staff member leaves', module: 'assets', prefix: 'assets.custody', group: A, steps: [daco],
    description: 'Moving every asset held by a leaving or redeployed officer to someone else.', startedBy: ['DASO'],
    start: 'Lists the assets held by the outgoing officer and names the receiving officer.', outcome: 'Custody moves to the receiving officer and exit clearance can be released.' },
  { code: 'MNT', name: 'Major maintenance or refurbishment', module: 'assets', prefix: 'assets.registration', group: A, steps: [daco, facc('Finance endorsement', 'endorse')],
    description: 'Spending on an asset that adds to its value or extends its life.', startedBy: ['DASO'],
    start: 'Opens the maintenance record for the asset and records the spend.', outcome: 'The part that adds value is added to the asset cost; the rest is expensed.' },
  { code: 'AMD', name: 'Correct an approved record', module: 'assets', prefix: 'assets.registration', group: A, steps: [daco, amu],
    description: 'Fixing descriptive details, a serial number or a document on an approved asset (never its value).', startedBy: ['DASO', 'AMUO'],
    start: 'Proposes the change with the reason and the evidence.', outcome: 'The record is corrected; the before and after values are kept.' },
  { code: 'RCL', name: 'Reclassify an asset', module: 'assets', prefix: 'assets.registration', group: A, steps: [hamu()],
    description: 'Moving an asset to another class, category or useful life.', startedBy: ['AMUO'],
    start: 'Proposes the new class or useful life with the reason.', outcome: 'The new class applies from now on; depreciation is re-based going forward.' },
  { code: 'OWN', name: 'Change the owning department', module: 'assets', prefix: 'assets.transfer', group: A,
    steps: [
      { name: 'Current owner release', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 },
      { name: 'New owner acceptance', roles: ['DACO'], scope: 'receiving_department', kind: 'accept', sla: 48 },
      hamu(),
    ],
    description: 'Changing which department owns an asset (the asset code does not change).', startedBy: ['AMUO'],
    start: 'Proposes the change of ownership with the reason.', outcome: 'The owning department changes; the asset keeps its original code.' },
  { code: 'FND', name: 'Record a recovered asset', module: 'assets', prefix: 'assets.registration', group: A, steps: [daco, amu],
    description: 'An asset marked missing or written off turns up.', startedBy: ['DASO'],
    start: 'Records where and when it was found, with photos.', outcome: 'The missing or written-off status is reversed.' },
  { code: 'TAG', name: 'Issue or replace a tag', module: 'assets', prefix: 'assets.tag', group: A, steps: [{ name: 'AMU approval', roles: ['AMUO', 'HAMU'], scope: 'county', kind: 'approve', sla: 24 }],
    description: 'Printing a new QR label or replacing a damaged one.', startedBy: ['AMUO', 'DASO'],
    start: 'Asks for a new or replacement label for an asset.', outcome: 'The label is printed and the old one is voided.' },
  {
    code: 'DSP', name: 'Dispose of an asset', module: 'assets', prefix: 'assets.disposal', group: A,
    description: 'Selling, scrapping or giving away an asset through the legal disposal process.', startedBy: ['DASO'],
    start: 'Requests disposal with the reason, a condition assessment and the board-of-survey report.',
    outcome: 'The asset is marked disposed with the proceeds and method recorded, and the gain or loss against its book value is calculated.',
    steps: [
      { name: 'Departmental endorsement', roles: ['DACO'], scope: 'initiator_department', kind: 'endorse', sla: 48 },
      { ...amu, name: 'AMU file validation', kind: 'validate' },
      { name: 'Disposal Committee / statutory approval', roles: ['PROC'], scope: 'county', kind: 'statutory_approve', sla: 120 },
      { ...amu, name: 'AMU records completion and accounting update', kind: 'validate' },
    ],
  },
  { code: 'LOS', name: 'Report a loss, theft or damage', module: 'assets', prefix: 'assets.loss', group: A, steps: [daco, { ...amu, name: 'AMU validation' }, facc('Losses delegation approval')],
    description: 'An asset is lost, stolen, destroyed or badly damaged and must be written off.', startedBy: ['DASO', 'CUST'],
    start: 'Reports what happened, with the police abstract for theft and any investigation file.', outcome: 'The asset is written off at its book value and appears in the losses register.' },
  { code: 'LSE', name: 'Lease an asset in or out', module: 'registers', prefix: 'registers.legal', group: R, steps: [hamu()],
    description: 'Recording a lease the county takes or grants.', startedBy: ['AMUO', 'FACC'],
    start: 'Records the lease terms, lessor and repayment schedule.', outcome: 'The lease and its payment schedule are on the register.' },
  { code: 'DEP', name: 'Monthly depreciation run', module: 'valuation', prefix: 'valuation.depreciation', group: V, startedBy: 'system',
    steps: [{ name: 'AMU Officer review', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 24 }, hamu('Head of AMU posting')],
    description: 'Charging depreciation on every asset for the closed month.', start: 'Runs by itself on the first working day for the month just closed and prepares the charges.',
    outcome: 'Each asset’s accumulated depreciation and book value are updated for the month.' },
  { code: 'RTE', name: 'Set depreciation rates and useful lives', module: 'valuation', prefix: 'valuation.rate', group: V, startedBy: ['VAL'],
    steps: [{ name: 'Head of AMU approval', roles: ['HAMU'], scope: 'county', kind: 'approve', sla: 72 }],
    description: 'Deciding how fast each class of asset loses value.', start: 'The Valuer proposes the depreciation method, rate and useful life for a class, with a simulation of the effect.',
    outcome: 'The new rate applies from its start date to future months; months already posted are not changed.' },
  { code: 'RVL', name: 'Revalue assets', module: 'valuation', prefix: 'valuation.revaluation', group: V, startedBy: ['VAL'],
    steps: [{ name: 'AMU Officer review', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 48 }, hamu('Head of AMU posting')],
    description: 'Putting a new value on an asset or a whole class.', start: 'The Valuer records the new valued amount with the valuation report.',
    outcome: 'The asset carries its new value; the surplus or deficit is posted and depreciation is re-based.' },
  { code: 'IMP', name: 'Impair assets', module: 'valuation', prefix: 'valuation.revaluation', group: V, startedBy: ['VAL', 'AMUO'], steps: [hamu()],
    description: 'Reducing an asset’s value because it is damaged or no longer useful.', start: 'Records the assessment of what the asset is now worth to the county.',
    outcome: 'The impairment loss is posted and the book value falls.' },
  { code: 'CAP', name: 'Capitalise a project into assets', module: 'projects', prefix: 'projects.capitalisation', group: P, steps: [facc('Finance approval'), hamu('HAMU posting')], startedBy: ['AMUO'],
    description: 'A finished (or partly finished) project becomes one or more assets.', start: 'Shares the project cost between the new assets and picks their classes.',
    outcome: 'The assets are created with their codes and QR tags; depreciation starts from the commissioning date.' },
  { code: 'WOP', name: 'Open a project', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco, amu], startedBy: ['DASO'],
    description: 'Setting up a construction or development project to track its cost.', start: 'Enters the project, contractor, contract sum, budget and funding.', outcome: 'The project is open and can receive costs.' },
  { code: 'WCO', name: 'Record project costs', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco, facc('Finance approval')], startedBy: ['DASO'],
    description: 'Adding a certificate or other cost to a project.', start: 'Enters the certificate or invoice against the project.', outcome: 'The project cost grows and the funder’s available balance falls.' },
  { code: 'WMI', name: 'Issue materials to a project', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco], startedBy: ['DSK'],
    description: 'Stock leaves a store for a project.', start: 'The storekeeper issues the items against the project.', outcome: 'Stock falls at its average cost and the same value is added to the project.' },
  { code: 'WVR', name: 'Vary a contract', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco, hamu()], startedBy: ['DASO'],
    description: 'Changing the contract sum or time.', start: 'Records the variation and the reason.', outcome: 'The contract sum and commitments are revised.' },
  { code: 'WST', name: 'Mark a project stalled', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco], startedBy: ['DASO'],
    description: 'Work on a project has stopped.', start: 'Records why work stopped.', outcome: 'The project shows as stalled and the stall clock starts.' },
  { code: 'WRS', name: 'Resume a stalled project', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco], startedBy: ['DASO'],
    description: 'Work on a stalled project restarts.', start: 'Records the restart.', outcome: 'The project is ongoing again.' },
  { code: 'WRL', name: 'Release retention', module: 'projects', prefix: 'projects.wip', group: P, steps: [daco, facc('Finance approval')], startedBy: ['DASO'],
    description: 'Paying the retention money held back from a contractor.', start: 'Requests release of the retention.', outcome: 'The retention liability is cleared.' },
  { code: 'WIM', name: 'Write off an abandoned project', module: 'projects', prefix: 'projects.wip', group: P, steps: [hamu()], startedBy: ['VAL'],
    description: 'A project will never be finished.', start: 'The Valuer assesses the project and recommends the write-off.', outcome: 'The project balance is reduced and the loss recorded.' },
  { code: 'WTR', name: 'Move costs between projects', module: 'projects', prefix: 'projects.wip', group: P, steps: [hamu()], startedBy: ['AMUO'],
    description: 'Correcting costs booked to the wrong project.', start: 'Names the cost, the wrong project and the right one.', outcome: 'The cost moves with a link to the original.' },
  { code: 'WPR', name: 'Record project progress', module: 'projects', prefix: 'projects.wip', group: P, steps: [], startedBy: ['DASO'],
    description: 'Updating how far a project has got (no approval needed).', start: 'Enters the percentage complete, photos and site report.', outcome: 'Physical progress is updated; no value changes.' },
  // Stores (the Procurement and Stores guide §5 was not available: Dev C refines these routes)
  { code: 'OPB', name: 'Load opening stock', module: 'inventory', prefix: 'inventory.grn', group: S, steps: [hamu()], startedBy: ['AMUO'],
    description: 'Loading what each store holds when the system goes live.', start: 'Uploads the stock sheets per store.', outcome: 'Each store starts with its quantities and values.' },
  { code: 'GRN', name: 'Receive goods into a store', module: 'inventory', prefix: 'inventory.grn', group: S, steps: [{ name: 'Inspection and acceptance', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }],
    // Main County Store receipts belong to no department, so no Departmental Accounting Officer applies: Procurement accepts them.
    variants: [{ name: 'Main store receipt', conditions: { no_department: true }, steps: [{ name: 'Inspection and acceptance', roles: ['PROC'], scope: 'county', kind: 'approve', sla: 48 }] }],
    startedBy: ['MSK', 'DSK'],
    description: 'Goods are delivered and checked in.', start: 'The storekeeper records the delivery against the purchase order.', outcome: 'Stock goes up and the average cost is recalculated. Items above the capitalisation threshold become draft assets.' },
  { code: 'REQ', name: 'Request stock from a store', module: 'inventory', prefix: 'inventory.requisition', group: S, steps: [{ name: 'Requisition review', roles: ['MSK'], scope: 'role_only', kind: 'approve', sla: 24 }], startedBy: ['DSK'],
    description: 'A department asks the Main Store for stock.', start: 'Lists the items and quantities needed.', outcome: 'The Main Store can issue the stock.' },
  { code: 'ADJ', name: 'Adjust stock', module: 'inventory', prefix: 'inventory.adjustment', group: S, steps: [{ name: 'Departmental approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }], startedBy: ['MSK', 'DSK'],
    description: 'Correcting a stock quantity.', start: 'Records the correction and the reason.', outcome: 'The quantity is corrected with the reason on record.' },
  { code: 'STK', name: 'Approve a stock-take', module: 'inventory', prefix: 'inventory.stocktake', group: S, steps: [{ name: 'Variance approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }], startedBy: ['MSK', 'DSK'],
    description: 'Accepting the differences found in a physical count.', start: 'Counts the items and records the differences.', outcome: 'Stock is corrected to the count.' },
  { code: 'REV', name: 'Reverse a posted transaction', module: 'assets', prefix: 'assets.registration', group: A, steps: [hamu('Head of AMU approval of reversal')], startedBy: ['AMUO'],
    description: 'Undoing something already posted, with equal and opposite entries.', start: 'Names the posted transaction and the reason.', outcome: 'Equal and opposite entries are posted in the current open period; the original stays visible.' },
  { code: 'EXP', name: 'Download a report', module: 'reporting', prefix: 'reporting.export', group: R,
    steps: [{ name: 'Approval of the download', roles: ['DACO', 'HAMU'], scope: 'initiator_department', kind: 'approve', sla: 24, esign: false }],
    variants: [{ name: 'no department', conditions: { no_department: true }, steps: [{ name: 'AMU approval of the download', roles: ['HAMU', 'AMUO'], scope: 'county', kind: 'approve', sla: 24, esign: false }] }],
    description: 'Taking records out of the system as an Excel, CSV or PDF file.', startedBy: ['HAMU', 'AMUO', 'DACO', 'DASO', 'VAL', 'MSK', 'DSK', 'CUST', 'PROC', 'FACC', 'IA'],
    start: 'Filters a report, previews it, says why the file is needed and requests the download. Downloads covered by a download rule skip approval.',
    outcome: 'The requester can download that exact file for 24 hours. Each download is recorded.' },
];
