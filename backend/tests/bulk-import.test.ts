/**
 * Integration tests for the bulk-import feature (PR #53).
 *
 * Covers:
 *   - 13 new importers: one committed row each, with full upload → dry-run →
 *     commit flow.  STOCK_LOSS and REVALUATION_LINE need pre-seeded data that
 *     other tests in this file create first; tests therefore run in order.
 *   - 18 new datasets: POST /reporting/query must return 200 for each one.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { db, DEMO, loginAs, prepare } from './helpers.js';
import type { Agent } from './helpers.js';

import { registerCoreImporters } from '../src/modules/imports/core.importer.js';
import { registerInventoryImporters } from '../src/modules/imports/inventory.importer.js';
import { registerValuationImporters } from '../src/modules/imports/valuation.importer.js';
import { registerFinanceImporters } from '../src/modules/imports/finance.importer.js';
import { registerLegalImporters } from '../src/modules/imports/legal.importer.js';
import { registerProjectImporters } from '../src/modules/imports/projects.importer.js';

import { registerInventoryDatasets } from '../src/modules/inventory/datasets.js';
import { registerFinanceDatasets } from '../src/modules/finance_registers/datasets.js';
import { registerLegalDatasets } from '../src/modules/legal_registers/datasets.js';
import { registerProjectDatasets } from '../src/modules/projects/datasets.js';

// ── helpers ──────────────────────────────────────────────────────────────────

/** Build an in-memory xlsx buffer with one sheet. */
const xlsxBuf = async (build: (wb: ExcelJS.Workbook) => void): Promise<Buffer> => {
  const wb = new ExcelJS.Workbook();
  build(wb);
  return Buffer.from(await wb.xlsx.writeBuffer());
};

/** Add one sheet with a header row + data rows to an existing workbook. */
const addSheet = (wb: ExcelJS.Workbook, name: string, headers: string[], rows: unknown[][]): void => {
  const ws = wb.addWorksheet(name);
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
};

/**
 * Upload a file, run dry-run (asserting zero errors), then commit.
 * Returns the committed batch.
 */
async function runImport(agent: Agent, buf: Buffer, filename: string) {
  const up = await agent.post('/api/v1/imports').attach('files', buf, filename);
  expect(up.status, `${filename}: upload failed`).toBe(201);

  const dry = await agent.post(`/api/v1/imports/${up.body.id}/dry-run`).send({});
  expect(dry.status, `${filename}: dry-run failed`).toBe(200);
  if (dry.body.error !== 0) {
    // Collect the first few issues to make failures readable
    const firstSheet = up.body.sheets?.[0];
    const issues = firstSheet
      ? (await agent.get(`/api/v1/imports/${up.body.id}/sheets/${firstSheet.id}/issues`)).body
      : {};
    expect(dry.body.error, `${filename}: unexpected dry-run errors — ${JSON.stringify(issues)}`).toBe(0);
  }

  const done = await agent.post(`/api/v1/imports/${up.body.id}/commit`).send({});
  expect(done.status, `${filename}: commit failed`).toBe(200);
  expect(done.body.committed, `${filename}: nothing committed`).toBeGreaterThan(0);
  return { batchId: up.body.id as string, batchNo: up.body.batchNo as string, committed: done.body.committed as number };
}

// ── test suite ────────────────────────────────────────────────────────────────

describe('importers — one committed row each', () => {
  let hamu: Agent;
  let val: Agent;

  // IDs shared between tests for STOCK_LOSS setup
  let testVariantId = '';
  let testStoreId = '';

  beforeAll(async () => {
    // Idempotent: Map.set overwrites if already registered
    registerCoreImporters();
    registerInventoryImporters();
    registerValuationImporters();
    registerFinanceImporters();
    registerLegalImporters();
    registerProjectImporters();
    registerInventoryDatasets();
    registerFinanceDatasets();
    registerLegalDatasets();
    registerProjectDatasets();

    await prepare();
    hamu = await loginAs(DEMO.hamu);
    val  = await loginAs(DEMO.val);
  });

  // ── core ──────────────────────────────────────────────────────────────────

  it('ORG_UNIT: imports a directorate under an existing department', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Org Units', ['Kind', 'Code', 'Name', 'Parent code'], [
        ['directorate', 'TST-DIR', 'Test Directorate', 'HEALTH'],
      ]),
    );
    await runImport(hamu, buf, 'org-units.xlsx');
    const row = await db('core.org_unit').where({ code: 'TST-DIR' }).first();
    expect(row).toBeDefined();
    expect(row.kind).toBe('directorate');
  });

  it('EXCHANGE_RATE: upserts a foreign-currency rate', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Exchange Rates', ['Currency', 'Rate date', 'Rate to KES', 'Source'], [
        ['JPY', '2026-12-01', '0.72', 'CBK'],
      ]),
    );
    await runImport(hamu, buf, 'exchange-rates.xlsx');
    const row = await db('core.exchange_rate').where({ currency: 'JPY', rate_date: '2026-12-01' }).first();
    expect(row).toBeDefined();
    expect(Number(row.rate)).toBeCloseTo(0.72);
  });

  // ── inventory ─────────────────────────────────────────────────────────────

  it('ITEM_CATEGORY + INVENTORY_ITEM + ITEM_VARIANT: single multi-sheet file', async () => {
    const buf = await xlsxBuf((wb) => {
      addSheet(wb, 'Item Categories', ['Category code', 'Category name'], [
        ['TESTCAT', 'Test Consumables'],
      ]);
      addSheet(wb, 'Items', ['Item code', 'Item name', 'Category code', 'Unit of measure'], [
        ['TESTITEM', 'Test Ballpoint Pen', 'TESTCAT', 'Each'],
      ]);
      addSheet(wb, 'Item Variants', ['Variant code', 'Variant name', 'Item code', 'Make', 'Model'], [
        ['TESTVAR-01', 'Bic Blue 1.0mm', 'TESTITEM', 'Bic', 'Cristal'],
      ]);
    });

    const { committed } = await runImport(hamu, buf, 'inventory-master.xlsx');
    expect(committed).toBe(3); // one row per sheet

    const cat  = await db('inventory.item_category').where({ code: 'TESTCAT' }).first();
    const item = await db('inventory.item').where({ code: 'TESTITEM' }).first();
    const v    = await db('inventory.item_variant').where({ code: 'TESTVAR-01' }).first();
    expect(cat).toBeDefined();
    expect(item).toBeDefined();
    expect(v).toBeDefined();
    testVariantId = v.id as string;
  });

  it('STORE: imports a departmental store', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Stores', ['Store code', 'Store name', 'Store type', 'Department code'], [
        ['TESTSTORE', 'Test Health Store', 'departmental', 'HEALTH'],
      ]),
    );
    await runImport(hamu, buf, 'stores.xlsx');
    const row = await db('inventory.store').where({ code: 'TESTSTORE' }).first();
    expect(row).toBeDefined();
    testStoreId = row.id as string;
  });

  // ── valuation ─────────────────────────────────────────────────────────────

  it('DEP_RATE: imports a straight-line depreciation rate (val user)', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Depreciation Rates',
        ['Asset class', 'Method', 'Annual rate (%)', 'Effective from'], [
        ['ICT', 'straight_line', '20', '2026-12-01'],
      ]),
    );
    await runImport(val, buf, 'dep-rates.xlsx');
    const row = await db('valuation.rate')
      .where({ class_code: 'ICT', method: 'straight_line' })
      .orderBy('created_at', 'desc')
      .first();
    expect(row).toBeDefined();
    expect(Number(row.annual_rate_pct)).toBe(20);
  });

  it('REVALUATION_LINE: imports an upward revaluation (pre-seeds one asset)', async () => {
    // Insert the minimum required columns; asset_no must be set so the importer
    // can find the record.
    await db('assets.asset').insert({
      asset_no: 'TST-RVL-001',
      class_code: 'MV',
      description: 'Test vehicle for revaluation import',
      acquisition_cost: 2_000_000,
      nbv: 1_500_000,
    }).onConflict('asset_no').ignore();

    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Revaluation', ['Type', 'Valuation date', 'Asset code', 'New value (KES)'], [
        ['RVL', '2026-12-01', 'TST-RVL-001', '2500000'],
      ]),
    );
    await runImport(val, buf, 'revaluation.xlsx');
    const rev = await db('valuation.revaluation').orderBy('created_at', 'desc').first();
    expect(rev).toBeDefined();
  });

  // ── finance ───────────────────────────────────────────────────────────────

  it('IMPREST: imports a staff cash advance without a system user id', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Imprests',
        ['Staff name', 'Staff no.', 'Amount (KES)', 'Purpose', 'Due by'], [
        ['John Doe Omondi', 'P10234', '50000', 'Field research Rarieda', '2027-01-31'],
      ]),
    );
    await runImport(hamu, buf, 'imprests.xlsx');
    const row = await db('finance.imprest').where({ staff_name: 'John Doe Omondi' }).first();
    expect(row).toBeDefined();
    expect(row.staff_id).toBeNull(); // staff_id is now nullable
  });

  it('PAYABLE: imports a supplier invoice', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Payables',
        ['Supplier name', 'Invoice ref.', 'Amount (KES)'], [
        ['Lake Stationers Ltd', 'INV-2026-0099', '120000'],
      ]),
    );
    await runImport(hamu, buf, 'payables.xlsx');
    const row = await db('finance.payable').where({ supplier_name: 'Lake Stationers Ltd' }).first();
    expect(row).toBeDefined();
    expect(Number(row.amount)).toBe(120_000);
  });

  it('RECEIVABLE: imports a debtor invoice', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Receivables',
        ['Debtor name', 'Amount (KES)'], [
        ['Kisumu County Revenue Board', '75000'],
      ]),
    );
    await runImport(hamu, buf, 'receivables.xlsx');
    const row = await db('finance.receivable').where({ debtor_name: 'Kisumu County Revenue Board' }).first();
    expect(row).toBeDefined();
    expect(Number(row.amount)).toBe(75_000);
  });

  // ── legal ─────────────────────────────────────────────────────────────────

  it('GUARANTEE: imports a performance guarantee', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Guarantees',
        ['Description', 'Beneficiary name', 'Amount (KES)', 'Start date', 'Expiry date'], [
        ['Performance bond for road construction', 'County Tender Board', '1000000', '2026-12-01', '2027-12-01'],
      ]),
    );
    await runImport(hamu, buf, 'guarantees.xlsx');
    const row = await db('legal.guarantee').where({ beneficiary_name: 'County Tender Board' }).first();
    expect(row).toBeDefined();
    expect(Number(row.amount)).toBe(1_000_000);
  });

  it('LITIGATION: imports a court case with a non-default status', async () => {
    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Litigation',
        ['Case ref.', 'Description', 'Plaintiff', 'Claim amount (KES)', 'Status'], [
        ['ELC/001/2026', 'Land boundary dispute Kisumu West', 'John Mwangi Ochieng', '2000000', 'settled'],
      ]),
    );
    await runImport(hamu, buf, 'litigation.xlsx');
    const row = await db('legal.litigation').where({ case_ref: 'ELC/001/2026' }).first();
    expect(row).toBeDefined();
    expect(row.status).toBe('settled'); // must not be silently dropped
  });

  it('STOCK_LOSS: imports a loss against existing stock (requires inventory tests above)', async () => {
    // Seed a stock balance so validate-row's on-hand check passes
    expect(testVariantId, 'testVariantId must be set by ITEM_VARIANT test').toBeTruthy();
    expect(testStoreId,   'testStoreId must be set by STORE test').toBeTruthy();
    await db('inventory.stock_balance')
      .insert({ variant_id: testVariantId, store_id: testStoreId, quantity: 100, unit_cost: 1000 })
      .onConflict(['variant_id', 'store_id']).merge();

    const buf = await xlsxBuf((wb) =>
      addSheet(wb, 'Stock Losses',
        ['Store code', 'Variant code', 'Loss type', 'Quantity', 'Unit cost (KES)', 'Loss date'], [
        ['TESTSTORE', 'TESTVAR-01', 'expiry', '5', '1000', '2026-12-01'],
      ]),
    );
    await runImport(hamu, buf, 'stock-losses.xlsx');
    const row = await db('legal.stock_loss').where({ store_id: testStoreId, variant_id: testVariantId }).first();
    expect(row).toBeDefined();
    expect(Number(row.quantity)).toBe(5);
    expect(Number(row.unit_cost)).toBe(1000);
  });

  // ── projects ──────────────────────────────────────────────────────────────

  it('WIP_PROJECT + WIP_COST: imports a project and its first cost certificate in one file', async () => {
    const buf = await xlsxBuf((wb) => {
      addSheet(wb, 'WIP Projects', ['Project name', 'Project type', 'Contract amount (KES)'], [
        ['Kisumu CBD Road Repair', 'road', '8000000'],
      ]);
      addSheet(wb, 'WIP Costs', ['Project name', 'Certificate no.', 'Amount (KES)', 'Description'], [
        ['Kisumu CBD Road Repair', 'IPC-01', '1500000', 'Site clearance and mobilisation'],
      ]);
    });

    const { committed } = await runImport(hamu, buf, 'wip.xlsx');
    expect(committed).toBe(2);

    const project = await db('projects.wip_project').where({ name: 'Kisumu CBD Road Repair' }).first();
    expect(project).toBeDefined();
    const cost = await db('projects.wip_cost').where({ project_id: project.id, certificate_no: 'IPC-01' }).first();
    expect(cost).toBeDefined();
    expect(Number(cost.amount)).toBe(1_500_000);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('datasets — POST /api/v1/reporting/query returns 200 for all 18', () => {
  let hamu: Agent;

  beforeAll(async () => {
    // Datasets were registered in the importers describe block above.
    // prepare() is idempotent so safe to call again.
    await prepare();
    hamu = await loginAs(DEMO.hamu);
  });

  async function queryDataset(agent: Agent, key: string) {
    const res = await agent.post('/api/v1/reporting/query').send({ dataset: key });
    expect(res.status, `dataset "${key}" returned ${res.status}: ${JSON.stringify(res.body)}`).toBe(200);
    expect(res.body, `dataset "${key}" missing rows array`).toHaveProperty('rows');
    return res.body;
  }

  it('inventory: inventory_items, item_variants, stores, stock_balances, grn_history, requisitions, stock_transfers, stock_takes', async () => {
    for (const key of ['inventory_items', 'item_variants', 'stores', 'stock_balances', 'grn_history', 'requisitions', 'stock_transfers', 'stock_takes']) {
      await queryDataset(hamu, key);
    }
  });

  it('finance: imprests, payables, payable_payments, receivables, receivable_receipts', async () => {
    for (const key of ['imprests', 'payables', 'payable_payments', 'receivables', 'receivable_receipts']) {
      await queryDataset(hamu, key);
    }
  });

  it('legal: guarantees, litigation, litigation_costs, stock_losses', async () => {
    for (const key of ['guarantees', 'litigation', 'litigation_costs', 'stock_losses']) {
      await queryDataset(hamu, key);
    }
  });

  it('projects: wip_projects, wip_costs', async () => {
    for (const key of ['wip_projects', 'wip_costs']) {
      await queryDataset(hamu, key);
    }
  });
});
