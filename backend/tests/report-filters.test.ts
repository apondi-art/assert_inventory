import { beforeAll, describe, expect, it } from 'vitest';
import { registerPlatformDatasets } from '../src/modules/reporting/platform-datasets.js';
import { registerAssetDatasets } from '../src/modules/assets/datasets.js';
import { filterKind, getDataset, listDatasets, mainFilters } from '../src/modules/reporting/datasets.js';
import { db, DEMO, loginAs, prepare, type Agent } from './helpers.js';

beforeAll(async () => {
  registerPlatformDatasets();
  registerAssetDatasets(); // the other modules register theirs when helpers.js mounts them
  await prepare();
});

const options = (agent: Agent, body: Record<string, unknown>, dataset = 'users') => agent.post(`/api/v1/reporting/datasets/${dataset}/options`).send(body);
const values = (r: { body: { options: { value: string }[] } }) => r.body.options.map((o) => o.value);

describe('filter choices', () => {
  it('lists a column\'s values with how many records have each', async () => {
    const r = await options(await loginAs(DEMO.hamu), { column: 'department' });
    expect(r.status).toBe(200);
    expect(values(r)).toContain((await db('core.org_unit').where({ code: 'HEALTH' }).first('name')).name);
    expect(r.body.options.every((o: { count: number }) => o.count > 0)).toBe(true);
    expect(values(r)).toEqual([...values(r)].sort((a, b) => a.localeCompare(b)));
    expect(r.body.more).toBe(false);
  });

  it('narrows by typed text and by the other filters, but not by the column\'s own filter', async () => {
    const a = await loginAs(DEMO.hamu);
    const all = await options(a, { column: 'department' });
    const typed = await options(a, { column: 'department', search: 'water' });
    expect(values(typed).length).toBeGreaterThan(0);
    expect(values(typed).every((v) => /water/i.test(v))).toBe(true);
    const own = await options(a, { column: 'department', query: { filters: [{ field: 'department', op: 'in', value: [values(typed)[0]] }] } });
    expect(values(own)).toEqual(values(all));
    const other = await options(a, { column: 'department', query: { filters: [{ field: 'email', op: 'eq', value: DEMO.dasoWater }] } });
    expect(other.body.options).toEqual([{ value: values(typed)[0], count: 1 }]);
  });

  it('caps the list and says when there are more', async () => {
    const r = await options(await loginAs(DEMO.hamu), { column: 'full_name', limit: 3 });
    expect(r.body.options).toHaveLength(3);
    expect(r.body.more).toBe(true);
  });

  it('only offers values from records the user may see', async () => {
    const r = await options(await loginAs(DEMO.dacoHealth), { column: 'full_name', limit: 100 });
    const water = (await db('iam.users').where({ email: DEMO.dasoWater }).first('full_name')).full_name;
    expect(values(r).length).toBeGreaterThan(0);
    expect(values(r)).not.toContain(water);
  });

  it('refuses datasets, columns and personal data the user may not use', async () => {
    expect((await options(await loginAs(DEMO.ict), { column: 'state' }, 'approvals')).status).toBe(403);
    expect((await options(await loginAs(DEMO.hamu), { column: 'nope' })).status).toBe(400);
    expect((await options(await loginAs(DEMO.dacoHealth), { column: 'personal_no' })).status).toBe(403);
    // not even for someone who may see them unmasked: a tick list of personal data would leave no audit trail
    expect((await options(await loginAs(DEMO.ia), { column: 'personal_no' })).status).toBe(403);
    expect((await options(await loginAs(DEMO.ict), { column: 'status' })).status).toBe(403); // no report access at all
  });

  it('tells the screen how to filter each column and which filters to show first', async () => {
    const d = await (await loginAs(DEMO.hamu)).get('/api/v1/reporting/datasets/users');
    const kinds = Object.fromEntries(d.body.columns.map((c: { key: string; filterKind: string }) => [c.key, c.filterKind]));
    expect(kinds).toMatchObject({ department: 'choices', status: 'choices', email: 'text', roles: 'text', created_at: 'date' });
    expect(d.body.mainFilters.slice(0, 2)).toEqual(['department', 'status']);
    const masked = await (await loginAs(DEMO.dacoHealth)).get('/api/v1/reporting/datasets/users');
    expect(masked.body.columns.find((c: { key: string }) => c.key === 'personal_no').filterKind).toBe('text');
  });

  it('works out filter kinds from the column when a dataset does not say', () => {
    const col = (key: string, type: 'text' | 'money' | 'enum') => ({ key, label: key, type, sql: key });
    expect(filterKind(col('owner_dept', 'text'))).toBe('choices');
    expect(filterKind(col('class_code', 'text'))).toBe('choices');
    expect(filterKind(col('asset_no', 'text'))).toBe('text');
    expect(filterKind(col('invoice_ref', 'text'))).toBe('text');
    for (const key of ['code', 'item_code', 'serial', 'ip']) expect(filterKind(col(key, 'text')), key).toBe('text');
    expect(filterKind({ ...col('personal_no', 'enum'), mask: 'pii' })).toBe('text');
    expect(filterKind(col('description', 'text'))).toBe('text');
    expect(filterKind(col('amount', 'money'))).toBe('range');
    expect(mainFilters(getDataset('approvals')!).length).toBeLessThanOrEqual(4);
  });
});

describe('every report', () => {
  it('can load the values of each of its tick-list filters', async () => {
    const a = await loginAs(DEMO.hamu);
    const failed: string[] = [];
    let checked = 0;
    for (const d of listDatasets()) {
      const def = await a.get(`/api/v1/reporting/datasets/${d.key}`);
      if (def.status !== 200) continue; // not a report the Head of AMU can open
      for (const c of def.body.columns.filter((x: { filterKind: string }) => x.filterKind === 'choices')) {
        const r = await options(a, { column: c.key, search: 'a' }, d.key);
        checked++;
        if (r.status !== 200) failed.push(`${d.key}.${c.key}: ${r.status}`);
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(failed).toEqual([]);
  });
});
