import { beforeAll, describe, expect, it } from 'vitest';
import { registerAssetDatasets } from '../src/modules/assets/datasets.js';
import { listDatasets } from '../src/modules/reporting/datasets.js';
import { registerPlatformDatasets } from '../src/modules/reporting/platform-datasets.js';
import { DEMO, loginAs, prepare } from './helpers.js';

beforeAll(async () => {
  registerPlatformDatasets();
  registerAssetDatasets();
  await prepare();
});

const VALUATION = ['dep_runs', 'dep_lines', 'dep_rates', 'revaluations'];

describe('Head of AMU sees every report', () => {
  it('lists and opens all of them, including the valuation reports', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const keys = (await hamu.get('/api/v1/reporting/datasets')).body.map((d: { key: string }) => d.key);
    expect(keys.sort()).toEqual(listDatasets().map((d) => d.key).sort());
    for (const dataset of VALUATION) {
      expect((await hamu.post('/api/v1/reporting/query').send({ dataset })).status, dataset).toBe(200);
      expect((await hamu.get(`/api/v1/reporting/datasets/${dataset}`)).status, dataset).toBe(200);
    }
    expect((await hamu.post('/api/v1/reporting/datasets/dep_rates/options').send({ column: 'state' })).status).toBe(200);
  });

  it('does not open valuation reports to roles that had no part in them', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    for (const dataset of VALUATION) expect((await daco.post('/api/v1/reporting/query').send({ dataset })).status, dataset).toBe(403);
  });
});

describe('Treasury packs', () => {
  it('are visible to the Head of AMU, who still cannot generate one', async () => {
    const hamu = await loginAs(DEMO.hamu);
    expect((await hamu.get('/api/v1/reporting/treasury/packs')).status).toBe(200);
    expect((await hamu.post('/api/v1/reporting/treasury/packs').send({ periodLabel: 'Q1 FY 2026/27', financialYear: '2026/27' })).status).toBe(403);
  });

  it('stay hidden from roles that can neither generate nor download them', async () => {
    expect((await (await loginAs(DEMO.dacoHealth)).get('/api/v1/reporting/treasury/packs')).status).toBe(403);
  });
});
