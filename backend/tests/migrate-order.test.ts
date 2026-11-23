import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { migrationFiles, outOfOrderMigrations } from '../src/platform/migrate.js';

describe('migrations: run in one order on fresh and upgraded databases', () => {
  it('flags a pending migration that sorts before the newest applied one', () => {
    const applied = ['20261120_1000_core', '20261230_1100_core_abbreviations'];
    expect(outOfOrderMigrations(applied, ['20261124_1000_new'])).toEqual(['20261124_1000_new']);
    expect(outOfOrderMigrations(applied, ['20261230_1200_new', '20270101_0000_later'])).toEqual([]);
  });

  it('allows anything on a fresh database', () => {
    expect(outOfOrderMigrations([], ['20261124_1000_new'])).toEqual([]);
  });

  it('every migration file name starts with a sortable timestamp and is unique', () => {
    const names = migrationFiles().map((f) => path.basename(f));
    for (const n of names) expect(n).toMatch(/^\d{8}_\d{4}_[a-z0-9_]+\.(ts|js)$/);
    expect(new Set(names).size).toBe(names.length);
  });
});
