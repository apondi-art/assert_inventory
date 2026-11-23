import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Knex } from 'knex';

/**
 * Migrations live next to their module: src/modules/<module>/migrations/*.ts, plus
 * shared ones in src/migrations. All are merged and ordered by file name, so every
 * file name MUST start with a sortable timestamp: 20261120_1000_core_org.ts
 * Each module owner (A, B, C) only touches their own folder, so no merge conflicts.
 *
 * A new migration's name must sort after every existing one, not just carry
 * today's date (some existing files are dated ahead). migrateLatest refuses to
 * run otherwise, and CI checks it on pull requests (scripts/check-migration-order.sh).
 */
const root = path.resolve(import.meta.dirname, '..');

function listDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts') && !f.endsWith('.test.ts'))
    .map((f) => path.join(dir, f));
}

export function migrationFiles(): string[] {
  const dirs = [path.join(root, 'migrations')];
  const modulesDir = path.join(root, 'modules');
  if (fs.existsSync(modulesDir)) {
    for (const m of fs.readdirSync(modulesDir)) dirs.push(path.join(modulesDir, m, 'migrations'));
  }
  return dirs
    .flatMap(listDir)
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

const source: Knex.MigrationSource<string> = {
  getMigrations: () => Promise.resolve(migrationFiles()),
  getMigrationName: (file) => path.basename(file).replace(/\.(ts|js)$/, ''),
  getMigration: async (file) => (await import(pathToFileURL(file).href)) as Knex.Migration,
};

const nameOf = (m: unknown): string =>
  typeof m === 'string' ? path.basename(m).replace(/\.(ts|js)$/, '') : String((m as { name?: string; file?: string }).name ?? (m as { file?: string }).file);

/**
 * Pending migrations that sort before the newest applied one. knex would run
 * them anyway, so a fresh database and an upgraded one would apply migrations
 * in different orders. Name a new migration after the newest existing file.
 */
export function outOfOrderMigrations(applied: string[], pending: string[]): string[] {
  if (!applied.length) return [];
  const newest = [...applied].sort((a, b) => a.localeCompare(b)).at(-1)!;
  return pending.filter((p) => p.localeCompare(newest) < 0);
}

export async function migrateLatest(knex: Knex): Promise<string[]> {
  const [done, pending] = (await knex.migrate.list({ migrationSource: source })) as [unknown[], unknown[]];
  const bad = outOfOrderMigrations(done.map(nameOf), pending.map(nameOf));
  if (bad.length) {
    throw new Error(
      `Refusing to migrate: ${bad.join(', ')} sort${bad.length === 1 ? 's' : ''} before the newest applied migration. ` +
      'Rename so the file name sorts after every existing migration.',
    );
  }
  const [, log] = (await knex.migrate.latest({ migrationSource: source })) as [number, string[]];
  return log;
}

export async function migrateRollback(knex: Knex, all = false): Promise<string[]> {
  const [, log] = (await knex.migrate.rollback({ migrationSource: source }, all)) as [number, string[]];
  return log;
}

export async function migrateStatus(knex: Knex): Promise<{ done: number; pending: number }> {
  const [done, pending] = (await knex.migrate.list({ migrationSource: source })) as [unknown[], unknown[]];
  return { done: done.length, pending: pending.length };
}
