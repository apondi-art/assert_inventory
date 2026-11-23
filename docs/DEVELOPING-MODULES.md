# Developing a module (Developers B and C)

First time here? Run it locally with [GETTING-STARTED.md](GETTING-STARTED.md) (`npm run setup`, then `npm run dev`).

Start from `backend/src/modules/_template/example.ts` — every hook is shown there, type-checked on each build.

1. **Migration** in `backend/src/modules/<module>/migrations/<timestamp>_<module>_<what>.ts`. One schema per module, uuid keys, `numeric(18,2)` money, `row_version`, `created_*` columns. Call `enableDeptRls(knex, 'schema.table', 'department_id')` on department-scoped tables. Never edit a merged migration. Never write another module's tables.
2. **Permissions**: add keys to `backend/src/contracts/permissions.ts` (`GRANTS`). A new key is seeded with its default roles. If a later release changes the default of a key that already exists, the change is raised as one change request ("Release update") for the Head of AMU / AMU Officer to approve or reject, so edits made by the Head of AMU always survive. Statutory approvals are separate keys.
3. **Workflow**: `registerDocumentType({ code, load, post, onState, reverse })`. Add `describe(trx, id)` so the approval screen shows what is being approved (`details`, `lines`) and the real document number once `post()` assigns it. `post()` runs when the last approver approves, inside a savepoint; throw to return it to that approver. Default routes live in `contracts/workflow-defaults.ts` (or call `saveRoute`). Who qualifies for a step comes from its `scope`: `initiator_department` (the department on the document, set by your `load()` as `departmentId`), `receiving_department`, `county`, `named_user`, or `role_only` (anyone holding the role, whatever their scope; use it for store-scoped roles such as the Main County Storekeeper, which `county` never matches). Set `departmentId` in `load()`: with none, a department step finds no approver and the document goes to the exception queue. Extra routes chosen by conditions go in `variants` (`conditions`: `amount_gte`, `amount_lt`, `department`, `asset_class`, `store`, `no_department`); the most specific matching route wins, then the newest version, then the id. Careful with `role_only`: it accepts anyone holding the role at ANY store or department (for example every store-scoped Storekeeper), so use it only for a role that is meant to act county-wide; direct permission grants keep their own scope check.
4. **Posting**: in `post()` call `assertPeriodOpen`, `nextNumber`, write append-only ledger entries and update projections in the same transaction.
5. **Lists / search / export**: `registerDataset`, `registerSearchProvider`; on the front end `<DataList dataset="…" />` and a line in `frontend/lib/nav.ts`.
6. **Import**: `registerImporter` per Excel register (see `docs/` column lists in the guide Appendix A). Computed columns (`computed: true`) are outputs.
7. **Routes**: `api('/module')` + `get/post/…({ permission, body, query, params, handler })`; mount with `mountModule()` in `platform/app.ts`.
8. **Tests**: Vitest + Supertest against a real database (`tests/helpers.ts`: `loginAs`, `ctxFor`, `stepUp`). Cover permission × scope, state, SoD, posting and reversal.
9. **Money & dates**: `money()`, `addMoney()`, `D()` from `utils/conventions`; dates UTC, `date` columns for dates.
10. **Reviews**: A reviews B and C for security/permissions; B reviews C for calculations; C reviews A for exports and templates.

Replace the PR #1 stubs' behaviour, not their signatures: `canX(user)`, `submitDocument`, `approveStep` … still work.
