# Demo script (10 minutes)
1. `docker compose up --build` (or open the Codespace). Sign in as `hamu@demo.kisumu.go.ke` / `Demo@Kisumu#2026`.
2. **Roles & permissions**: Admin → Permissions: tick a box, propose, then sign in as `amuo@…` and approve (the proposer cannot).
3. **Scope**: sign in as `daco.health@…` — Users shows only Health. `daco.water@…` sees Water.
4. **Approvals**: Admin → Workflows shows the default chains; the Workflow engine is exercised by the document modules (B/C) — see `backend/tests/workflow.test.ts` for the registration → DACO → AMU walk-through.
5. **Reports**: Reports → Users / Audit trail: filter, save a view, then *Preview & download*: say why, request it, approve it as another user and collect it under Reports → My downloads. Exceptions to approval are under Administration → Download rules.
6. **Imports**: Admin → Imports → download the Suppliers template, upload it, map, dry-run, save, cancel.
7. **Audit**: Admin → Audit trail → Verify integrity.
