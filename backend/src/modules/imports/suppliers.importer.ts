import { registerImporter } from './registry.js';

/** Built-in importer: suppliers (a code table). Exercises the whole framework and is genuinely needed at go-live. */
export function registerPlatformImporters(): void {
  registerImporter({
    register: 'SUPPLIER', label: 'Suppliers', module: 'core', sheetNames: ['Supplier list', 'Suppliers register'], permission: 'core.code_table.create',
    columns: [
      { key: 'code', label: 'Supplier code', aliases: ['Code', 'Supplier no', 'Vendor code'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Supplier name', aliases: ['Name', 'Vendor', 'Supplier'], type: 'text', required: true },
      { key: 'pin', label: 'KRA PIN', aliases: ['PIN', 'Tax PIN', 'KRA PIN No'], type: 'text' },
      { key: 'email', label: 'Email', aliases: ['E-mail'], type: 'text' },
      { key: 'phone', label: 'Phone', aliases: ['Telephone', 'Mobile', 'Tel'], type: 'text' },
      { key: 'registered_on', label: 'Registration date', aliases: ['Date registered'], type: 'date' },
    ],
    async validateRow(trx, row) {
      const issues = [];
      const code = String(row.code ?? '').toUpperCase();
      if (code && (await trx('core.code_value').where({ set_code: 'supplier', code }).first('id'))) issues.push({ col: 'Supplier code', severity: 'error' as const, message: `Supplier ${code} already exists` });
      if (row.pin && !/^[AP]\d{9}[A-Z]$/i.test(String(row.pin))) issues.push({ col: 'KRA PIN', severity: 'warning' as const, message: 'KRA PIN looks unusual (expected like A123456789Z)' });
      if (row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(row.email))) issues.push({ col: 'Email', severity: 'error' as const, message: 'Not a valid email address' });
      return issues;
    },
    async toDraft(trx, row, env) {
      const [v] = await trx('core.code_value').insert({
        set_code: 'supplier', code: String(row.code).toUpperCase(), name: String(row.name), created_by: env.ctx.user.id,
        attrs: JSON.stringify({ pin: row.pin ?? null, email: row.email ?? null, phone: row.phone ?? null, registeredOn: row.registered_on ?? null, importBatch: env.batch.batchNo }),
      }).returning('id');
      return v.id as string;
    },
    async cancel(trx, ids) {
      await trx('core.code_value').whereIn('id', ids).update({ active: false }); // nothing is deleted
    },
  });
}
