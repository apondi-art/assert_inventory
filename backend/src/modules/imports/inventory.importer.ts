import { registerImporter } from './registry.js';
import { ASSET_CLASSES } from '../assets/assets.service.js';
import { createCategory, createItem, createVariant, createStore } from '../inventory/inventory.service.js';

const ASSET_CLASS_VALUES = [...ASSET_CLASSES] as string[];
const STORE_TYPES = ['main', 'departmental'] as const;

/**
 * Bulk importers for the inventory module.
 *
 * Load order matters — ITEM_CATEGORY must be processed before INVENTORY_ITEM,
 * and INVENTORY_ITEM before ITEM_VARIANT. STORE is independent.
 *
 *   ITEM_CATEGORY → INVENTORY_ITEM → ITEM_VARIANT
 *   STORE (independent)
 */
export function registerInventoryImporters(): void {
  // ── 1. Item Categories ───────────────────────────────────────────────────

  registerImporter({
    register: 'ITEM_CATEGORY',
    label: 'Item categories',
    module: 'inventory',
    sheetNames: ['Item Categories', 'Categories', 'Stock Categories', 'Inventory Categories'],
    permission: 'inventory.item.create',

    columns: [
      { key: 'code', label: 'Category code', aliases: ['Code', 'Cat code', 'Category'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Category name', aliases: ['Name', 'Description', 'Category name'], type: 'text', required: true },
      { key: 'description', label: 'Description', aliases: ['Notes', 'Remarks', 'Details'], type: 'text' },
    ],

    async validateRow(trx, row) {
      const issues = [];

      const code = String(row.code ?? '').trim().toUpperCase();
      if (code.length < 2 || code.length > 20) {
        issues.push({ col: 'Category code', severity: 'error' as const, message: 'Code must be 2–20 characters' });
      }
      if (code && await trx('inventory.item_category').whereRaw('UPPER(code) = ?', [code]).first('id')) {
        issues.push({ col: 'Category code', severity: 'error' as const, message: `Category code "${code}" already exists` });
      }
      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Category name', severity: 'error' as const, message: 'Name is too short (minimum 2 characters)' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const cat = await createCategory(
        trx as never,
        {
          code: String(row.code).trim().toUpperCase(),
          name: String(row.name).trim(),
          description: row.description ? String(row.description).trim() : null,
        },
        env.ctx.user.id,
      );
      return cat.id as string;
    },

    async cancel(trx, ids) {
      await trx('inventory.item_category').whereIn('id', ids).update({ active: false });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Category code', 'Yes', 'Unique code, 2–20 characters (e.g. CONS, ELEC, FURN)'],
      ['Category name', 'Yes', 'Full descriptive name (e.g. Consumables, Electronics, Furniture)'],
      ['Description', 'No', 'Optional additional details about this category'],
    ],
  });

  // ── 2. Inventory Items ───────────────────────────────────────────────────

  registerImporter({
    register: 'INVENTORY_ITEM',
    label: 'Inventory items',
    module: 'inventory',
    sheetNames: ['Items', 'Inventory Items', 'Stock Items', 'Item Master', 'Item Register'],
    permission: 'inventory.item.create',
    dependsOn: ['ITEM_CATEGORY'],

    columns: [
      { key: 'code', label: 'Item code', aliases: ['Code', 'Item code', 'Stock code'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Item name', aliases: ['Name', 'Description', 'Item', 'Item name', 'Item description'], type: 'text', required: true },
      { key: 'category_code', label: 'Category code', aliases: ['Category', 'Cat code', 'Category code'], type: 'text', required: true },
      { key: 'unit_of_measure', label: 'Unit of measure', aliases: ['UoM', 'Unit', 'UOM', 'Unit of measure', 'Measure'], type: 'text', required: true },
      { key: 'description', label: 'Description', aliases: ['Notes', 'Remarks', 'Details'], type: 'text' },
    ],

    async validateRow(trx, row, env) {
      const issues = [];

      const code = String(row.code ?? '').trim().toUpperCase();
      if (code.length < 2 || code.length > 30) {
        issues.push({ col: 'Item code', severity: 'error' as const, message: 'Code must be 2–30 characters' });
      }
      if (code && await trx('inventory.item').whereRaw('UPPER(code) = ?', [code]).first('id')) {
        issues.push({ col: 'Item code', severity: 'error' as const, message: `Item code "${code}" already exists` });
      }

      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Item name', severity: 'error' as const, message: 'Name is too short (minimum 2 characters)' });
      }

      // Category must exist in DB or already seen in this batch (ITEM_CATEGORY sheet)
      const catCode = String(row.category_code ?? '').trim().toUpperCase();
      if (catCode) {
        const inDb = await trx('inventory.item_category')
          .whereRaw('UPPER(code) = ?', [catCode])
          .where({ active: true })
          .first('id');
        const inBatch = env.batchValues.get('ITEM_CATEGORY.code')?.has(catCode.toLowerCase());
        if (!inDb && !inBatch) {
          issues.push({
            col: 'Category code',
            severity: 'error' as const,
            message: `Category "${catCode}" not found — add it in this file's ITEM_CATEGORY sheet or create it first`,
          });
        }
      }

      if (String(row.unit_of_measure ?? '').trim().length < 1) {
        issues.push({ col: 'Unit of measure', severity: 'error' as const, message: 'Unit of measure is required (e.g. Each, Box, Litre, Kg)' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const catCode = String(row.category_code).trim().toUpperCase();
      const cat = await trx('inventory.item_category')
        .whereRaw('UPPER(code) = ?', [catCode])
        .where({ active: true })
        .first('id');
      if (!cat) throw new Error(`Category "${catCode}" not found`);

      const item = await createItem(
        trx as never,
        {
          code: String(row.code).trim().toUpperCase(),
          name: String(row.name).trim(),
          categoryId: cat.id as string,
          unitOfMeasure: String(row.unit_of_measure).trim(),
          description: row.description ? String(row.description).trim() : null,
        },
        env.ctx.user.id,
      );
      return item.id as string;
    },

    async cancel(trx, ids) {
      await trx('inventory.item').whereIn('id', ids).update({ active: false });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Item code', 'Yes', 'Unique code, 2–30 characters (e.g. PEN-BIC, LAPTOP-14)'],
      ['Item name', 'Yes', 'Generic name without brand/spec (e.g. Ballpoint pen, Laptop computer)'],
      ['Category code', 'Yes', 'Must match a code in the ITEM_CATEGORY sheet or an existing category'],
      ['Unit of measure', 'Yes', 'e.g. Each, Box, Ream, Litre, Kg, Pair'],
      ['Description', 'No', 'Optional additional details'],
    ],
  });

  // ── 3. Item Variants (SKUs) ──────────────────────────────────────────────

  registerImporter({
    register: 'ITEM_VARIANT',
    label: 'Item variants',
    module: 'inventory',
    sheetNames: ['Item Variants', 'Variants', 'SKUs', 'Stock Variants', 'Item SKUs'],
    permission: 'inventory.item.create',
    dependsOn: ['INVENTORY_ITEM'],

    columns: [
      { key: 'code', label: 'Variant code', aliases: ['Code', 'SKU', 'Variant code', 'SKU code'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Variant name', aliases: ['Name', 'Description', 'Variant', 'Variant name'], type: 'text', required: true },
      { key: 'item_code', label: 'Item code', aliases: ['Item', 'Item code', 'Parent item', 'Stock code'], type: 'text', required: true },
      { key: 'make', label: 'Make', aliases: ['Brand', 'Manufacturer', 'Make'], type: 'text' },
      { key: 'model', label: 'Model', aliases: ['Model', 'Model no', 'Model number'], type: 'text' },
      { key: 'specification', label: 'Specification', aliases: ['Spec', 'Specs', 'Specification', 'Details'], type: 'text' },
      { key: 'reorder_level', label: 'Reorder level', aliases: ['Reorder', 'Min stock', 'Reorder level', 'Minimum qty'], type: 'number' },
      { key: 'capitalisation_flag', label: 'Capitalise?', aliases: ['Capitalise', 'Capitalize', 'Capital item', 'Cap flag'], type: 'boolean' },
      { key: 'capitalisation_threshold', label: 'Capitalisation threshold (KES)', aliases: ['Cap threshold', 'Threshold', 'Capitalisation threshold'], type: 'money' },
      { key: 'asset_class_code', label: 'Asset class', aliases: ['Asset class', 'Class code', 'FA class'], type: 'enum', enumValues: ASSET_CLASS_VALUES },
    ],

    async validateRow(trx, row, env) {
      const issues = [];

      const code = String(row.code ?? '').trim().toUpperCase();
      if (code.length < 2 || code.length > 40) {
        issues.push({ col: 'Variant code', severity: 'error' as const, message: 'Code must be 2–40 characters' });
      }
      if (code && await trx('inventory.item_variant').whereRaw('UPPER(code) = ?', [code]).first('id')) {
        issues.push({ col: 'Variant code', severity: 'error' as const, message: `Variant code "${code}" already exists` });
      }

      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Variant name', severity: 'error' as const, message: 'Name is too short (minimum 2 characters)' });
      }

      // Item must exist in DB or already seen in this batch (INVENTORY_ITEM sheet)
      const itemCode = String(row.item_code ?? '').trim().toUpperCase();
      if (itemCode) {
        const inDb = await trx('inventory.item')
          .whereRaw('UPPER(code) = ?', [itemCode])
          .where({ active: true })
          .first('id');
        const inBatch = env.batchValues.get('INVENTORY_ITEM.code')?.has(itemCode.toLowerCase());
        if (!inDb && !inBatch) {
          issues.push({
            col: 'Item code',
            severity: 'error' as const,
            message: `Item "${itemCode}" not found — add it in this file's INVENTORY_ITEM sheet or create it first`,
          });
        }
      }

      const capFlag = Boolean(row.capitalisation_flag);
      const capThreshold = row.capitalisation_threshold != null ? Number(row.capitalisation_threshold) : null;
      if (capFlag && (!capThreshold || capThreshold <= 0)) {
        issues.push({
          col: 'Capitalisation threshold (KES)',
          severity: 'error' as const,
          message: 'Capitalisation threshold is required and must be positive when "Capitalise?" is Yes',
        });
      }

      if (capFlag && !row.asset_class_code) {
        issues.push({
          col: 'Asset class',
          severity: 'error' as const,
          message: 'Asset class is required when "Capitalise?" is Yes',
        });
      }

      if (row.asset_class_code) {
        const cls = String(row.asset_class_code).trim().toUpperCase();
        if (!ASSET_CLASS_VALUES.includes(cls)) {
          issues.push({
            col: 'Asset class',
            severity: 'error' as const,
            message: `Unknown asset class "${cls}". Allowed: ${ASSET_CLASS_VALUES.join(', ')}`,
          });
        }
      }

      if (row.reorder_level != null && Number(row.reorder_level) < 0) {
        issues.push({ col: 'Reorder level', severity: 'error' as const, message: 'Reorder level cannot be negative' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const itemCode = String(row.item_code).trim().toUpperCase();
      const item = await trx('inventory.item')
        .whereRaw('UPPER(code) = ?', [itemCode])
        .where({ active: true })
        .first('id');
      if (!item) throw new Error(`Item "${itemCode}" not found`);

      const variant = await createVariant(
        trx as never,
        {
          code: String(row.code).trim().toUpperCase(),
          name: String(row.name).trim(),
          itemId: item.id as string,
          make: row.make ? String(row.make).trim() : null,
          model: row.model ? String(row.model).trim() : null,
          specification: row.specification ? String(row.specification).trim() : null,
          reorderLevel: row.reorder_level != null ? Number(row.reorder_level) : 0,
          capitalisationFlag: Boolean(row.capitalisation_flag),
          capitalisationThreshold: row.capitalisation_threshold != null ? Number(row.capitalisation_threshold) : null,
          assetClassCode: row.asset_class_code ? String(row.asset_class_code).trim().toUpperCase() : null,
        },
        env.ctx.user.id,
      );
      return variant.id as string;
    },

    async cancel(trx, ids) {
      await trx('inventory.item_variant').whereIn('id', ids).update({ active: false });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Variant code', 'Yes', 'Unique SKU code, 2–40 characters (e.g. PEN-BIC-BLUE-10)'],
      ['Variant name', 'Yes', 'Full name with brand and spec (e.g. Bic Blue Ballpoint 1.0mm)'],
      ['Item code', 'Yes', 'Must match a code in the INVENTORY_ITEM sheet or an existing item'],
      ['Make', 'No', 'Brand or manufacturer (e.g. Bic, HP, Samsung)'],
      ['Model', 'No', 'Model number or name'],
      ['Specification', 'No', 'Technical details (e.g. 1.0mm, 500ml, A4 80gsm)'],
      ['Reorder level', 'No', 'Minimum stock quantity before reorder is triggered (default: 0)'],
      ['Capitalise?', 'No', 'Yes or No — whether purchases of this variant are capitalised as fixed assets'],
      ['Capitalisation threshold (KES)', 'No', 'Required if Capitalise? is Yes — minimum unit cost to capitalise'],
      ['Asset class', 'No', `Required if Capitalise? is Yes — one of: ${ASSET_CLASS_VALUES.join(', ')}`],
    ],
  });

  // ── 4. Stores ────────────────────────────────────────────────────────────

  registerImporter({
    register: 'STORE',
    label: 'Stores',
    module: 'inventory',
    sheetNames: ['Stores', 'Store Register', 'Warehouses', 'Store Directory'],
    permission: 'inventory.store.create',

    columns: [
      { key: 'code', label: 'Store code', aliases: ['Code', 'Store code', 'Store no'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Store name', aliases: ['Name', 'Store', 'Store name', 'Warehouse'], type: 'text', required: true },
      { key: 'store_type', label: 'Store type', aliases: ['Type', 'Store type', 'Kind'], type: 'enum', enumValues: [...STORE_TYPES], required: true },
      { key: 'department_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'location', label: 'Location', aliases: ['Location', 'Address', 'Building', 'Room'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.department_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      const code = String(row.code ?? '').trim().toUpperCase();
      if (code.length < 2 || code.length > 20) {
        issues.push({ col: 'Store code', severity: 'error' as const, message: 'Code must be 2–20 characters' });
      }
      if (code && await trx('inventory.store').whereRaw('UPPER(code) = ?', [code]).first('id')) {
        issues.push({ col: 'Store code', severity: 'error' as const, message: `Store code "${code}" already exists` });
      }

      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Store name', severity: 'error' as const, message: 'Name is too short (minimum 2 characters)' });
      }

      const storeType = String(row.store_type ?? '').trim().toLowerCase();
      if (!STORE_TYPES.includes(storeType as typeof STORE_TYPES[number])) {
        issues.push({ col: 'Store type', severity: 'error' as const, message: `Store type must be one of: ${STORE_TYPES.join(', ')}` });
      }

      const deptCode = row.department_code ? String(row.department_code).trim().toUpperCase() : null;
      if (storeType === 'departmental' && !deptCode) {
        issues.push({ col: 'Department code', severity: 'error' as const, message: 'Department code is required for departmental stores' });
      }
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) {
          issues.push({ col: 'Department code', severity: 'error' as const, message: `Department "${deptCode}" not found in the organisation chart` });
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const deptCode = row.department_code ? String(row.department_code).trim().toUpperCase() : null;
      let departmentId: string | null = null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) throw new Error(`Department "${deptCode}" not found`);
        departmentId = unit.id as string;
      }

      const store = await createStore(
        trx as never,
        {
          code: String(row.code).trim().toUpperCase(),
          name: String(row.name).trim(),
          storeType: String(row.store_type).trim().toLowerCase() as 'main' | 'departmental',
          departmentId,
          location: row.location ? String(row.location).trim() : null,
        },
        env.ctx.user.id,
      );
      return store.id as string;
    },

    async cancel(trx, ids) {
      await trx('inventory.store').whereIn('id', ids).update({ active: false });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Store code', 'Yes', 'Unique code, 2–20 characters (e.g. MAIN, FIN-STORE, HLT-STORE)'],
      ['Store name', 'Yes', 'Full name of the store (e.g. Main County Store, Finance Dept Store)'],
      ['Store type', 'Yes', '"main" for the central county store, "departmental" for department stores'],
      ['Department code', 'No*', 'Required for departmental stores — the org-unit code (e.g. FIN, HLT-GEN)'],
      ['Location', 'No', 'Physical location, room or building (e.g. Block A, Room 12)'],
    ],
  });
}
