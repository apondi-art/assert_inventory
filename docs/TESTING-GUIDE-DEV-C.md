# IAMRS — Full System End-to-End Testing Guide

Covers the complete system built by **Developer A** (Platform & Security), **Developer B** (Assets & Valuation), and **Developer C** (Inventory, WIP Projects, Financial Registers, Legal Registers, Treasury Pack).

All tests assume a **fresh demo seed** (`SEED=demo`). Every password is `Demo@Kisumu#2026`.

Run tests in the order shown. Later parts depend on data created in earlier parts.

---

## Part 0 — Environment Startup

### 0.1 — Start the system

```bash
docker compose up          # first time
docker compose up -d       # background after first run
```

| Service | URL |
|---|---|
| Application | http://localhost:3000 |
| Mail catcher | http://localhost:8025 |
| API docs | http://localhost:3000/api/docs |

### 0.2 — Health checks

```bash
curl http://localhost:4000/health     # → {"status":"ok"}
curl http://localhost:4000/ready      # → {"db":"ok","storage":"ok"}
```

If `ready` returns an error, check that the Postgres container is running: `docker compose ps`.

### 0.3 — Demo accounts summary

All demo accounts share the password `Demo@Kisumu#2026`.

| Email | Role | Scope | Primary use |
|---|---|---|---|
| `hamu@demo.kisumu.go.ke` | HAMU | County-wide | Full access; validates and posts |
| `amuo@demo.kisumu.go.ke` | AMUO | County-wide | Most create/edit actions |
| `daco.health@demo.kisumu.go.ke` | DACO | Health dept | Approves GRNs, costs, stock-takes |
| `daco.infra@demo.kisumu.go.ke` | DACO | Infrastructure | Approves WIP projects |
| `daso.health@demo.kisumu.go.ke` | DASO | Health dept | Raises requisitions, WIP projects |
| `msk@demo.kisumu.go.ke` | MSK | County-wide | GRN, issues, store transfers, stock-takes |
| `facc@demo.kisumu.go.ke` | FACC | County-wide | Finance & legal registers, treasury packs |
| `ia@demo.kisumu.go.ke` | IA | County-wide | Read-only audit across all modules |
| `df@demo.kisumu.go.ke` | DF | County-wide | Read-only |
| `proc@demo.kisumu.go.ke` | PROC | County-wide | Create WIP projects |
| `daco.water@demo.kisumu.go.ke` | DACO | Water dept | Used to verify dept scoping |

---

## Part A — Platform Foundations (Developer A)

### A.1 — Authentication

#### Login

Go to http://localhost:3000. You should see the sign-in page with the Kisumu County crest.

Sign in as **`hamu@demo.kisumu.go.ke`** / `Demo@Kisumu#2026`.

**Verify:**
- Redirect to dashboard
- Sidebar shows all modules (HAMU sees everything)
- Username shown in top-right corner

#### Invalid credentials

Try logging in with the correct email but wrong password.

**Verify:** Generic error message — "Invalid email or password" (no hint about which field is wrong).

After 5 failed attempts:

**Verify:** Account is locked. Wait 15 minutes or ask HAMU to unlock from **Admin → Users**.

#### Session timeout

Leave the browser idle for 15 minutes (or in a test environment, manually expire the session in the DB).

**Verify:** Next navigation redirects to the sign-in page.

#### Sign out

Click the user avatar → **Sign out**.

**Verify:** Redirected to sign-in. Attempting to navigate directly to `/registers` redirects back to sign-in.

### A.2 — User Management

Sign in as **`hamu@demo.kisumu.go.ke`**.

Go to **Admin → Users**.

**Create a new user:**

Click **New user**.
- Email: `testuser@demo.kisumu.go.ke`
- Full name: `Test Officer`
- Role: `DASO`
- Department scope: `Health`
- Temporary password shown — note it

Click **Create**.

**Verify:**
- User appears in the list
- Signing in as the new user forces a password change on first login

**Edit role scope:**

Open the user → click **Edit role** → change scope to `Infrastructure` → Save.

**Verify:** User now sees Infrastructure resources only, not Health.

**Deactivate a user:**

Open any demo user → click **Deactivate**.

**Verify:** That user can no longer sign in (session rejected with "Account deactivated").

Reactivate before continuing.

### A.3 — Organisation Structure

Go to **Setup → Organisation**.

**Verify:**
- County of Kisumu at the top level
- Departments: Health, Infrastructure, Finance, Water, Agriculture, etc.
- Each department has a unique code (e.g. `HEALTH`, `INFRA`)

**Create a sub-unit:**

Open `Health` department → click **Add sub-unit**.
- Name: `Kisumu East Sub-County Health`
- Code: `HEALTH-EAST`
- Type: `Sub-county`

Click **Save**.

**Verify:** Sub-unit appears nested under Health.

### A.4 — Code Tables

Go to **Setup → Code tables**.

**Verify these tables are populated:**

| Table | Example entry |
|---|---|
| Asset conditions | Excellent, Good, Fair, Poor, Condemned |
| Sources of funds | GoK, Donor, Own-Source Revenue, Loan |
| Modes of acquisition | Purchase, Donation, Transfer, Constructed |
| Disposal methods | Public auction, Trade-in, Scrapping, Donation |
| Currencies | KES, USD, EUR |

**Add a new condition:**

Go to **Conditions → New entry** → name `Obsolete`, colour = orange → Save.

**Verify:** Condition appears in asset registration dropdowns.

### A.5 — Financial Periods

Go to **Setup → Financial periods**.

**Verify:**
- Financial year `2026/27` exists (Jul 2026 – Jun 2027)
- 12 monthly periods are listed
- Current month's period is `open`

**Close then reopen a period:**

Click the current period → **Soft-close** → confirm.

**Verify:** Creating a new GRN for today's date returns: `400 No financial period covers this date`.

Click the period → **Reopen** → confirm.

**Verify:** GRN creation works again.

### A.6 — Number Series

Go to **Setup → Number series**.

**Verify these series exist:**

| Code | Used for | Format example |
|---|---|---|
| `GRN` | Goods Received Notes | `GRN/MAINSTORE/2526/000001` |
| `REQ` | Requisitions | `REQ/HEALTH/2526/000001` |
| `ISS` | Stock issues | `ISS/2526/000001` |
| `STK` | Stock-takes | `STK/2526/000001` |
| `WOP` | WIP project documents | `WOP/HEALTH/2526/000001` |
| `WCO` | WIP cost certificates | `WCO/HEALTH/2526/000001` |
| `TPACK` | Treasury pack numbers | `TPACK/2526/000001` |

**Gap-free test:** Post two documents of the same type back-to-back. Confirm sequence numbers increment by exactly 1 with no gaps.

### A.7 — Workflow Engine

The workflow engine is exercised throughout the later parts. Run this quick sanity check now.

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Go to **Approvals** in the top nav.

**Verify:** The inbox is empty at the start (no pending items yet). The inbox shows columns: Document no., Type, Initiator, Submitted, Amount, Age (days).

Sign in as **`hamu@demo.kisumu.go.ke`** → Go to **Setup → Workflow routes**.

**Verify:** Routes exist for at least: `GRN`, `REQ`, `STK`, `WOP`, `WCO`.

Each route shows steps (e.g. GRN: Initiator → DACO approval → AMU validate-post).

### A.8 — Audit Trail

Go to **Audit → Events**.

**Verify:** Login events for every sign-in you've done appear, with IP, user, timestamp, and action.

After creating any record later in the guide, return here and confirm:
- `create` event appears with the full JSON payload (before/after diff)
- `approve` event appears when a workflow action is taken
- `export` event appears when a user downloads a report

### A.9 — Notifications

Go to **Notifications → Templates** (Admin section).

**Verify templates exist for:**
- `approval_waiting`
- `export_ready`
- `project_financial_ahead`
- `project_progress_idle`

Go to **Notifications → My preferences**.

Opt out of `export_ready` notifications → Save.

Generate an export later in the guide → confirm no notification is received for that event.

Re-enable the preference before continuing.

---

## Part B — Asset Register (Developer B)

### Accounts Used in Part B

| Email | Role | Action |
|---|---|---|
| `amuo@demo.kisumu.go.ke` | AMUO | Register assets, moves, disposals |
| `daco.health@demo.kisumu.go.ke` | DACO | Approve registrations |
| `hamu@demo.kisumu.go.ke` | HAMU | Validate and post |
| `ia@demo.kisumu.go.ke` | IA | Read-only audit |

### B.1 — Asset Registration (REG)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → New registration**.

Fill in:
- Document type: `REG` (new asset)
- Owning department: `Health`
- Asset class: `Office Equipment` (class code `OEQ`)
- Description: `HP LaserJet Pro M404dn Printer`
- Serial no.: `VNBKJ12345`
- Year of purchase: `2026`
- Acquisition date: `2026-07-15`
- Mode of acquisition: `Purchase`
- Source of funds: `Own-Source Revenue`
- Acquisition cost (KES): `85000`
- Condition: `Excellent`

Click **Create**.

**Verify:**
- Registration document created with state = `draft`
- Doc no. shows as `Draft` (no REG number yet)

**Submit for approval:**

Click **Submit** → state = `submitted`.

Sign in as **`daco.health@demo.kisumu.go.ke`** → **Approvals** → open the REG → click **Approve**.

Sign in as **`hamu@demo.kisumu.go.ke`** → **Approvals** → open the REG → click **Validate & post**.

**Verify:**
- Asset is now registered: state = `active`
- Asset number assigned (e.g. `KSM-OEQ-HEALTH-2526-000001`)
- Asset appears in **Registers → Assets** list
- Asset ledger shows one `REG` entry: cost = `KES 85,000.00`, net book value = `KES 85,000.00`

### B.2 — Opening Balance Registration (OPN)

For assets existing before the system go-live, use `OPN` (opening balance document).

Go to **Registers → Assets → New registration**.

Fill in:
- Document type: `OPN`
- Department: `Infrastructure`
- Class: `Motor Vehicles` (`MV`)
- Description: `Toyota Land Cruiser VX 200`
- Serial / Chassis no.: `JTMHV05J204148992`
- Year of purchase: `2021`
- Acquisition cost (KES): `12500000`
- Net book value at go-live (KES): `8750000`
- Condition: `Good`

Submit → DACO approves → HAMU posts.

**Verify:**
- Asset registered with NBV = `KES 8,750,000.00`
- Ledger shows `OPN` entry (not `REG`)

### B.3 — Movement (MOV)

An asset moves from one room/location to another within the same department.

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Movements → New movement**.

Fill in:
- Asset: `HP LaserJet Pro M404dn` (from B.1)
- Move to: `Health Records Office` (a sub-unit of Health)
- Date: today
- Reason: `Redeployment — printer needed in records office`

Click **Create & post** (movements are direct-post, no workflow).

**Verify:**
- Asset detail shows new location = `Health Records Office`
- Ledger shows `MOV` entry with from/to locations

### B.4 — Transfer (TRF)

An asset moves from one department to another — requires approval.

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Transfers → New transfer**.

Fill in:
- From department: `Health`
- To department: `Infrastructure`
- Asset: `HP LaserJet Pro M404dn`
- Transfer date: today
- Reason: `Surplus to requirements in Health; needed in Infrastructure office`

Click **Create** → **Submit**.

Sign in as **`hamu@demo.kisumu.go.ke`** → **Approvals** → open TRF → **Approve & post**.

**Verify:**
- Asset's owning department changed to `Infrastructure`
- Ledger shows `TRF` entry
- Health DACO can no longer see this asset (dept scoping — asset now belongs to Infrastructure)

### B.5 — Custody Change (ASG / HOV)

Assign the printer to a named custodian.

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Custody changes → Assign asset**.

Fill in:
- Document type: `ASG`
- Asset: `HP LaserJet Pro M404dn`
- Assign to: `amuo@demo.kisumu.go.ke` (or any user in Infrastructure)
- Notes: `Assigned to Infrastructure IT officer`

Click **Create & post**.

**Verify:**
- Asset detail shows custodian name
- Ledger shows `ASG` entry

**Hand-over (HOV):** Repeat with type `HOV` to transfer custody to a different person.

### B.6 — Disposal Request (DSP)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Disposals → New disposal**.

Fill in:
- Asset: `Toyota Land Cruiser VX 200` (from B.2)
- Reason: damaged beyond economic repair
- Method: `Public auction`
- Board survey ref: `BSR/2526/004`
- Market value (KES): `2500000`
- Expected proceeds (KES): `2000000`
- Disposal date: `2026-11-30`

Click **Create**.

**Verify:** Disposal request created with state = `pending`.

Sign in as **`hamu@demo.kisumu.go.ke`** → **Approvals** → open DSP → **Approve**.

**Verify:** Asset lifecycle status changes to `disposed`. Asset is no longer in the active register.

### B.7 — Loss Report (LOS)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Register a second asset first (for this test only):

**New REG:** Description = `Samsung Galaxy Tab S8`, class = `IT Equipment`, cost = `75000`, dept = `Health`.

Submit → DACO approves → HAMU posts.

Go to **Registers → Assets → Losses → New loss**.

Fill in:
- Asset: `Samsung Galaxy Tab S8`
- Incident type: `Theft`
- Incident date: `2026-10-20`
- Police ref: `OB/KISUMU/2026/4421`
- Notes: `Stolen during field visit`

Click **Create & post**.

**Verify:**
- Asset status changes to `lost`
- Ledger shows `LOS` entry

### B.8 — Sign-Out / Return (SGO / SGI)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Sign-outs → New sign-out**.

Fill in:
- Asset: `HP LaserJet Pro M404dn`
- Borrower: `daco.infra@demo.kisumu.go.ke`
- Purpose: `Temporary use at Infrastructure annual meeting`
- Expected return: (date 7 days from today)

Click **Create**.

**Verify:** Sign-out record created. Asset detail shows current borrower.

**Record return:**

Open the sign-out → click **Record return**.
- Returned condition: `Good`
- Notes: `Returned in good condition`

**Verify:** Sign-out status = `returned`. Asset shows no current borrower.

**Overdue sign-out:** Create a sign-out with an expected return date in the past. 

**Verify:** Appears in **overdue sign-outs** list (or badge shows).

### B.9 — Maintenance Log (RMN)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Assets → Maintenance → New entry**.

Fill in:
- Asset: `HP LaserJet Pro M404dn`
- Maintenance date: `2026-10-05`
- Description: `Quarterly service — drum unit replaced`
- Cost (KES): `12500`
- Contractor: `Office Solutions Ltd`

Click **Create**.

**Verify:** Maintenance entry appears on the asset detail page. Total maintenance cost shown on asset.

### B.10 — Capitalisation from WIP (CAP)

> This step links Dev B and Dev C. Complete Part D (WIP Projects) first, then return here.

After a WIP project is complete (from Part D), go to **Registers → Assets → Capitalisations → New capitalisation**.

Fill in:
- Project ref: the WOP document number from Part D
- Capitalisation date: `2026-11-30`
- Lines:
  - Description: `Kisumu County Health Lab — Building`, class = `Buildings (BLD)`, amount = KES `9,000,000`
  - Description: `Kisumu County Health Lab — Generator`, class = `Plant & Machinery (PM)`, amount = KES `1,000,000`

Click **Create**.

Submit → HAMU approves & posts.

**Verify:**
- Two new assets created (`KSM-BLD-HEALTH-...` and `KSM-PM-HEALTH-...`)
- Each asset ledger shows `CAP` entry with respective amounts
- Go back to the WIP project (Part D) → call `POST /projects/:id/capitalise` with the capitalisation ID → project state = `capitalised`, WIP balance = `0`

### B.11 — Depreciation (DEP)

Sign in as **`hamu@demo.kisumu.go.ke`**.

**Step 1 — Set depreciation rates:**

Go to **Valuation → Depreciation rates → New rate**.

Fill in:
- Class: `Office Equipment`
- Method: `Straight line`
- Annual rate %: `20`
- Useful life (years): `5`
- Residual %: `5`
- Effective from: `2026-07-01`

Click **Create**.

**Verify:** Rate appears active for OEQ class.

**Step 2 — Prepare a depreciation run:**

Go to **Valuation → Depreciation runs → New run**.

- Period: select the current open period (e.g. October 2026)

Click **Prepare run**.

**Verify:**
- Run created with state = `draft`
- Lines show each depreciable asset with: opening NBV, depreciation charge, closing NBV
- HP LaserJet Pro: opening = `85,000`, charge = `85,000 × 20% ÷ 12` ≈ `KES 1,416.67`, closing ≈ `KES 83,583.33`

**Post the run:**

Click **Post run** (requires `valuation.depreciation.validate_post`).

**Verify:**
- Run state = `posted`
- Asset ledger shows `DEP` entry for each asset
- Asset NBV updated to closing value

### B.12 — Revaluation / Impairment (RVL / IMP)

Sign in as **`hamu@demo.kisumu.go.ke`**.

Go to **Valuation → Revaluations → New revaluation**.

Fill in:
- Document type: `RVL` (upward revaluation)
- Asset: `HP LaserJet Pro M404dn`
- Valuation date: `2026-10-31`
- Valuer: `Kisumu Valuers Ltd`
- Basis: `Market comparison`
- New value (KES): `90000`

Click **Create & post**.

**Verify:**
- Asset NBV updated to `KES 90,000`
- Ledger shows `RVL` entry: amount = revaluation surplus

**Impairment:** Repeat with type `IMP` and a lower value (e.g. `KES 70,000`).

**Verify:** Ledger shows `IMP` entry with negative amount.

### B.13 — Asset Tagging

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Tags → New tag request**.

Fill in:
- Asset: `HP LaserJet Pro M404dn`
- Replacement: No

Click **Create**.

Sign in as **`hamu@demo.kisumu.go.ke`** → approve the tag request.

**Verify:** A tag record is created with a unique tag code (e.g. `KSM-OEQ-000001`).

**Scan the tag:**

```
GET /tagging/tags/scan/KSM-OEQ-000001
```

**Verify:** Returns the asset detail JSON (asset no., description, class, owner, location).

### B.14 — Physical Verification

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Registers → Verifications → New verification**.

Fill in:
- Asset: `HP LaserJet Pro M404dn`
- Result: `found`
- Location found: `Infrastructure IT Office`
- Condition: `Good`
- Verification cycle: `Annual`

Click **Record**.

**Verify:** Verification appears on asset detail. "Last verified" date updated.

**Overdue verification:**

Go to **Registers → Verifications → Overdue**.

**Verify:** Assets not verified in the last 365 days appear in this list.

### B.15 — Access Control Checks (Part B)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Registers → Assets | List visible, no New/Edit/Submit buttons |
| `daco.health@demo.kisumu.go.ke` | Registers → Assets | Sees only Health assets (dept scoping) |
| `daco.water@demo.kisumu.go.ke` | Registers → Assets | No Health or Infrastructure assets visible |
| `facc@demo.kisumu.go.ke` | Valuation → Dep runs | Visible but no Post button |
| `amuo@demo.kisumu.go.ke` | Valuation → Depreciation rates | New rate button visible |

### B.16 — Asset Datasets

Go to **Reports → Datasets**. Confirm these datasets are listed:

| Dataset key | Description |
|---|---|
| `asset_register` | Full asset register |
| `asset_ledger` | All ledger entries |
| `asset_disposals` | Disposal documents |
| `dep_runs` | Depreciation runs |

Open `asset_register` → filter by `Class = Office Equipment` → verify HP printer appears. Export to Excel → confirm file downloads.

---

## Part C — Inventory & Stores (Developer C — Phase 1)

> The full inventory walkthrough is in `PLAN-DEV-C.md`. Follow Steps 0–9 there. The table below shows the minimum checks before continuing.

### Minimum Checks Before Part D

| Check | Expected result |
|---|---|
| Main Store stock shows A4 Paper (Double A 80gsm) | Qty ≥ 115, MAC ≈ KES 466.67 |
| A requisition from DASO Health was fulfilled | State = `fulfilled` |
| A stock-take was submitted and approved | ADJ ledger entry visible, balance corrected |
| `ia@demo.kisumu.go.ke` | Sees all lists, no create/approve buttons |
| `daco.water@demo.kisumu.go.ke` | Cannot see Health requisitions |

### C.1 — Item Master

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Registers → Stock items**.

1. Create category: `Stationery`
2. Create item: `A4 Paper`, unit = Reams
3. Add variant: `Double A 80gsm 500 sheets`, code `PEN-DA80`
4. Add variant: `Burroughs 70gsm 500 sheets`, code `PEN-BU70`
5. Create item: `Laptop`, category = `IT Consumables`
6. Add variant: `HP EliteBook 840 G9 i5`, code `LAPTOP-HP840`, capitalisation flag = **Yes**, threshold = `85000`

**Verify:** Item list shows both items; laptop variant shows `capitalisation_flag = true`.

### C.2 — Receive Stock (GRN)

Go to **Registers → Goods Received Notes → New GRN**.

- Store: `Main Store`, Supplier: `Bidco Office Supplies Ltd`, LPO ref: `LPO/2526/0042`

Add lines:
- `Double A 80gsm`: qty = `100`, unit cost = `450`
- `Burroughs 70gsm`: qty = `50`, unit cost = `380`
- `HP EliteBook 840 G9 i5`: qty = `2`, unit cost = `87500`

Submit → sign in as `daco.health@demo.kisumu.go.ke` → **Approvals** → Approve.

**Verify:**

| Variant | Qty | MAC |
|---|---|---|
| Double A 80gsm | 100 | KES 450.00 |
| Burroughs 70gsm | 50 | KES 380.00 |
| HP EliteBook 840 G9 i5 | 2 | KES 87,500.00 |

Go to **Registers → Registrations** — 2 draft asset registrations exist for the laptops.

**Second GRN (MAC update):** Create a GRN — Double A 80gsm, qty = `50`, unit cost = `500`. Submit → approve.

After posting: Qty = 150, MAC = (45,000 + 25,000) ÷ 150 = **KES 466.67**.

### C.3 — Requisition & Issue (REQ / ISS)

Sign in as **`daso.health@demo.kisumu.go.ke`**.

**New requisition** → Store: Main Store, Department: Health.

Add lines: `Double A 80gsm` qty = `30`, `Burroughs 70gsm` qty = `20`. Submit.

Sign in as `msk@demo.kisumu.go.ke` → **Approvals** → Approve → state = `open`.

**Issue (partial):** Issue 20 of 30 Double A, all 20 Burroughs.

**Verify:** State = `partial`. Main Store A4 balance = **130**.

**Issue remaining:** Issue 10 more Double A.

**Verify:** State = `fulfilled`. Main Store A4 balance = **120**.

### C.4 — Store Transfer

Sign in as **`msk@demo.kisumu.go.ke`**.

**New transfer** → From: Main Store, To: Health Department Store.

Add: `Burroughs 70gsm` qty = `15`. Post.

**Verify:**
- Main Store Burroughs: 30 − 15 = **15 reams**
- Health Store Burroughs: **15 reams**, MAC = KES 380.00

### C.5 — Stock-take

Sign in as **`msk@demo.kisumu.go.ke`**.

**New stock-take** → Store: Main Store. Open.

Enter counted quantities:
- `Double A 80gsm`: `115` (system: 120 → variance = −5)
- `Burroughs 70gsm`: `15` (matches)
- `HP EliteBook`: `2` (matches)

Submit variances.

Sign in as **`facc@demo.kisumu.go.ke`** → **Approvals** → Approve.

**Verify:**
- Main Store A4 balance = **115 reams**
- ADJ ledger: qty = −5, value = −5 × KES 466.67 = **−KES 2,333.35**

### C.6 — Inventory Reports

Go to **Reports → Datasets** → open `Goods Received Notes`.

Filter: `Date received between` → current FY, Period 1 to current period. Export to Excel.

**Verify:** Only GRNs in that period appear; file downloads correctly.

---

## Part D — WIP Projects (Developer C — Phase 2)

### Accounts Used in Part D

| Email | Role | Action |
|---|---|---|
| `daso.health@demo.kisumu.go.ke` | DASO | Create project, add costs, update progress |
| `daco.health@demo.kisumu.go.ke` | DACO | Approve project (WOP) |
| `facc@demo.kisumu.go.ke` | FACC | Approve cost certificates (WCO) |
| `hamu@demo.kisumu.go.ke` | HAMU | Validate & post |
| `ia@demo.kisumu.go.ke` | IA | Read-only |

### D.1 — Create a WIP Project

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Go to **Registers → WIP Projects → New Project**.

Fill in:
- Project name: `Construction of Kisumu County Health Lab`
- Project type: `Building`
- Contractor: `Mwangi & Sons Construction Ltd`
- Contract ref: `HEALTH/INFRA/2026/007`
- Contract amount (KES): `12500000`
- Start date: `2026-07-01`
- Expected completion: `2027-03-31`

Click **Create**. State = `draft`.

### D.2 — Submit and Approve (WOP)

Click **Submit** → state = `submitted`.

Sign in as **`daco.health@demo.kisumu.go.ke`** → **Approvals** → Approve WOP.

**Verify:**
- Project state = `approved`
- WOP document number assigned (e.g. `WOP/HEALTH/2526/000001`)

### D.3 — Add and Post a Cost Certificate (WCO)

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Open project → **Add cost**:
- Certificate no.: `CERT/001/2026`
- Date: `2026-10-15`
- Amount (KES): `2500000`
- Description: `Substructure — foundations completed`

Submit cost → `facc@demo.kisumu.go.ke` approves → `hamu@demo.kisumu.go.ke` posts.

**Verify:**
- Cost state = `posted`
- Project WIP balance = **KES 2,500,000**
- Project state = `active`
- WCO number assigned

**Add a second cost:**

- Certificate no.: `CERT/002/2026`, Amount: `KES 3,750,000`, Description: `Superstructure — walling to lintel`.

Submit → approve → post.

**Verify:** WIP balance = **KES 6,250,000**

### D.4 — Update Physical Progress

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Click **Update progress** → Physical %: `20`, Notes: `Foundations 100%; walls 20% overall`.

**Verify:** Physical % = `20.0%` on the list page.

**Progress alert check:**

Financial spend = KES 6.25M ÷ KES 12.5M = **50%**. Physical = 20%. Gap = 30 points (> 15 threshold).

**Verify:** A `project_financial_ahead` notification appears in the bell icon for HAMU and the DASO.

> If UI notifications are off, check directly:
> ```sql
> SELECT * FROM notifications.notification WHERE event_type = 'project_financial_ahead' ORDER BY created_at DESC LIMIT 5;
> ```

### D.5 — Capitalise the Project

After all work is complete, the project is capitalised into the asset register.

Go to Part B.10 — create a capitalisation document from these costs.

Then call:
```
POST /projects/{projectId}/capitalise
Body: { "capitalisationId": "<CAP document UUID from B.10>" }
```

**Verify:**
- Project state = `capitalised`
- WIP balance = `KES 0.00`

### D.6 — Access Control Checks (Part D)

| Login | Expected |
|---|---|
| `ia@demo.kisumu.go.ke` | Sees projects + costs, no create/approve/post buttons |
| `daco.water@demo.kisumu.go.ke` | Cannot see Health projects (dept scoping) |
| `df@demo.kisumu.go.ke` | Sees projects list, no actions |
| `proc@demo.kisumu.go.ke` | Can create a project |

---

## Part E — Financial Registers (Developer C — Phase 3)

### Accounts Used in Part E

| Email | Role | Action |
|---|---|---|
| `facc@demo.kisumu.go.ke` | FACC | Create and manage all financial records |
| `hamu@demo.kisumu.go.ke` | HAMU | View, approve where needed |
| `ia@demo.kisumu.go.ke` | IA | Read-only audit |

### E.1 — Imprest

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Registers → Finance → Imprest → New imprest**.

Fill in:
- Staff name: `Janet Akinyi`
- Staff no.: `KSM/HEALTH/087`
- Amount (KES): `15000`
- Purpose: `Field visit to Muhoroni Sub-County Health Facilities`
- Issued on: `2026-10-01`
- Due by: `2026-10-15`
- Department: `Health`

Click **Create**. State = `issued`.

**Double-issue block (guard):**

While Janet's imprest is still `issued`, try to create another imprest with the same staff no. `KSM/HEALTH/087`.

**Verify:** Rejected — _"This staff member already has an outstanding imprest — the previous one must be surrendered before a new one can be issued"_.

**Record surrender:**

Open the imprest → **Record surrender**.
- Surrendered: `11500`, Cash returned: `3500`, Notes: `Balance returned to cashier on 15/10/2026`

**Verify:** Total = 15,000 → state = `surrendered`

**Now try creating the second imprest again.**

**Verify:** Succeeds this time.

**Overdue check:** Create an imprest with due date in the past → open it → confirm overdue badge appears.

### E.2 — Payables

Go to **Registers → Finance → Payables → New payable**.

- Supplier: `Bidco Office Supplies Ltd`, Invoice ref: `INV/2026/0442`, Invoice date: `2026-09-30`, Due: `2026-10-30`, Amount: `450000`, Dept: `Health`

State = `outstanding`.

**Partial payment:** Record payment `200000`, ref `PV/2526/00891`.

**Verify:** State = `partial`, paid = KES 200,000.

**Final payment:** Record `250000`.

**Verify:** State = `paid`, total paid = KES 450,000.

### E.3 — Receivables

**New receivable** → Debtor: `Kisumu Urban Transit SACCO`, Invoice ref: `REC/2526/0011`, Amount: `320000`, Due: `2026-11-30`.

**Record receipt:** Amount = `320000`, ref = `BNK/RCP/0044`.

**Verify:** State = `collected`.

### E.4 — Cash Float

**New cash float** → Name: `Petty Cash — Finance Office`, Custodian: `Mary Odhiambo`, Authorised: `50000`, Dept: `Finance`.

**Record payment:** Amount = `1200`, payee = `Stationery Shop`, purpose = `Printer cartridge`.

**Cash count:** Count = `48800`. Variance = 0 (matches running balance).

### E.5 — Bank Account and Statement

**New bank account** → Name: `County Revenue Fund — KCB`, Bank: `KCB`, Branch: `Kisumu Main`, Account no.: `1157890234`.

**New statement:**
- Statement date: `2026-10-31`, Opening balance: `4500000`, Closing balance: `6200000`

**Verify:** Statement saved. `register_balance` on the account record updated to `6200000`.

### E.6 — Investments

**New investment** → Description: `CBK Treasury Bill — 91 days`, Institution: `CBK`, Ref: `TBL/2026/Q4`, Principal: `10000000`, Rate: `9.5%`, Start: `2026-10-01`, Maturity: `2026-12-31`.

**Verify:** Expected interest ≈ `10,000,000 × 9.5% × 91 / 365` ≈ **KES 236,849**. State = `active`.

### E.7 — Loans Receivable

**New loan** → Borrower: `Kisumu County Housing Fund`, Ref: `LR/2526/001`, Principal: `5000000`, Rate: `8%`, Disbursed: `2026-07-01`.

**Repayment:** Date: `2026-09-30`, Principal: `500000`, Interest: `33333`.

**Verify:** Outstanding principal = `KES 4,500,000`.

### E.8 — Loans Payable

**New loan payable** → Lender: `World Bank Group`, Ref: `IDA/KSM/2024/01`, Principal: `150000000`, Rate: `1.25%`.

**Repayment:** Principal: `3000000`, Interest: `156250`.

**Verify:** Loan appears in loans payable dataset.

### E.9 — Pensions

**New pension** → Scheme: `LAPFUND`, Month: `October 2026`, Employer: `2800000`, Employee: `1400000`.

**Record payment:** Date: `2026-10-30`, ref: `EFT/2526/0912`.

**Verify:** State = `paid`.

### E.10 — Contingent Liabilities

**New contingent liability** → Description: `Pending supplier claim — Mwangi Engineers vs County`, Counterparty: `Mwangi Engineers Ltd`, Ref: `CL/2026/003`, Estimated: `8000000`, Probability: `probable`.

**Crystallise (new flow):**

Open → click **Crystallise** → confirm.

**Verify (two things):**
1. Contingent liability state = `crystallised`
2. Go to **Registers → Finance → Payables** — a new payable auto-created:
   - Supplier = `Mwangi Engineers Ltd`
   - Invoice ref starts with `CL-`
   - Amount = `KES 8,000,000`
   - Notes = `Auto-created from crystallised contingent liability`

### E.11 — Accruals

**New accrual** → Description: `Q2 audit fees — PricewaterhouseCoopers`, Amount: `1200000`, Due: `2026-11-15`, Dept: `Finance`.

**Partial utilisation:**

Open → **Record utilisation** → Amount: `800000`, Notes: `Q2 partial`.

**Verify:** State = `partial`, utilised = KES 800,000.

**Utilisation cap (guard):**

**Record utilisation** again → Amount: `600000` (would total 1,400,000 > 1,200,000).

**Verify:** Rejected — _"Utilisation of 1400000 would exceed the accrual amount of 1200000"_. Balance unchanged.

**Reverse:**

Open → **Reverse** → confirm.

**Verify:** State = `reversed`.

### E.12 — Access Control Checks (Part E)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Finance → Imprest | List visible, no create button |
| `daco.health@demo.kisumu.go.ke` | Finance → Payables | List visible, no create/edit buttons |
| `amuo@demo.kisumu.go.ke` | Finance → New imprest | Create button visible |

### E.13 — Reporting Check

Go to **Reports → Datasets**. Confirm all Finance datasets load:

`imprest_register`, `payables`, `receivables`, `investments`, `loans_receivable`, `loans_payable`, `pensions`, `contingent_liabilities`, `accruals`

Open `payables` → verify the Bidco payable shows state = `paid`.

---

## Part F — Legal Registers (Developer C — Phase 4)

### Accounts Used in Part F

| Email | Role | Action |
|---|---|---|
| `facc@demo.kisumu.go.ke` | FACC | Create guarantees, litigation, stock losses |
| `msk@demo.kisumu.go.ke` | MSK | Provides inventory context for stock loss |
| `ia@demo.kisumu.go.ke` | IA | Read-only |

### F.1 — Leases

> Leases are created via **Registers → Assets → Leases** (Part B). The legal register pulls the same records with payment schedules.

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Registers → Legal → Leases**.

If a lease exists from Part B, open it. If not, create one:

Go to **Registers → Assets → Leases → New lease**:
- Lease type: `in` (County leasing space from a landlord)
- Description: `County Offices — Mega Plaza, 5th Floor`
- Lessor: `Mega Properties Ltd`
- Start: `2026-01-01`, End: `2028-12-31`
- Annual rent (KES): `2400000`

**Generate payment schedule** → 36 monthly rows of KES 200,000.

**Record a payment:** Row 1 → **Record payment** → Paid on: `2026-10-01`, ref: `EFT/2526/0101`.

**Verify:** Row state = `paid`.

### F.2 — Guarantees

Go to **Registers → Legal → Guarantees → New guarantee**.

- Description: `Performance bond — road construction`, Beneficiary: `Ministry of Transport`, Ref: `BND/2526/004`, Amount: `1250000`, Rate: `10%`, Start: `2026-07-01`, Expiry: `2027-06-30`

State = `active`.

**Record call:** Called amount: `625000`, Date: `2026-10-20`.

**Verify:** State = `called`.

**Mark expired:** Click **Mark expired** → confirm. State = `expired`.

### F.3 — Litigation

Go to **Registers → Legal → Litigation → New litigation**.

- Case: `Omondi vs Kisumu County Government`, Court: `ELRC Kisumu`, Case no.: `ELRC/KSM/2026/0082`, Claim type: `employment`, Amount claimed: `4500000`

State = `active`.

**Add hearing:** Date: `2026-11-10`, type: `mention`, outcome: `Parties to file responses by 15/11/2026`.

**Record legal costs:** Amount: `75000`, Date: `2026-10-05`, Description: `Legal counsel retainer Q4`.

**Verify:** Legal costs to date = `KES 75,000`.

**Record settlement:** Date: `2026-12-01`, amount: `1800000`.

**Verify:** State = `settled`.

### F.4 — Stock Losses

> Requires inventory stock from Part C.

Go to **Registers → Legal → Stock Losses → New stock loss**.

- Store: `Main Store`, Variant: `Double A 80gsm`, Qty lost: `10`, Date: `2026-10-25`, Reason: `Fire damage in store annex`, Ref: `SL/2526/001`

State = `draft`.

**Approve write-off:**

Click **Approve**.

**Verify:**
- Stock loss state = `approved`
- Main Store A4 balance reduced by exactly 10 (115 − 10 = **105 reams**)
- `WOF` ledger entry visible for that variant

### F.5 — Access Control Checks (Part F)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Legal → Litigation | Visible, no create/edit |
| `daco.health@demo.kisumu.go.ke` | Legal → Guarantees | List visible (has `registers.legal.view`) |
| `daso.health@demo.kisumu.go.ke` | Legal → Stock Losses | Sees list; no approve button |
| `facc@demo.kisumu.go.ke` | Stock loss | Approve button visible |

### F.6 — Dept Scoping on Legal Registers

Sign in as **`daco.health@demo.kisumu.go.ke`**.

**Verify:** Can see guarantees, litigation, and stock losses for Health department only. Items belonging to other departments are not visible.

Sign in as **`daco.water@demo.kisumu.go.ke`**.

**Verify:** Cannot see Health department legal records.

### F.7 — Reporting Check

Go to **Reports → Datasets**: `leases`, `guarantees`, `litigations`, `stock_losses`.

Open `stock_losses` → verify the 10-ream write-off appears.

---

## Part G — Treasury Templates & Pack (Developer C — Phase 5)

### Accounts Used in Part G

| Email | Role | Action |
|---|---|---|
| `amuo@demo.kisumu.go.ke` | AMUO | Manage templates, create packs |
| `facc@demo.kisumu.go.ke` | FACC | Create and download packs |
| `hamu@demo.kisumu.go.ke` | HAMU | Download packs |
| `ia@demo.kisumu.go.ke` | IA | No access to generate |

### G.1 — Configure a Treasury Template Layout

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Admin → Treasury templates**.

Find row `wip_projects` → **Configure layout**:
- First data row: `5`
- Sheet name: `WIP Projects`
- Columns: `doc_no`, `name`, `project_type`, `contract_amount`, `wip_balance`, `physical_progress_pct`, `state`

Click **Save layout**.

**Verify:** Layout saved. `has_file` = `No`.

### G.2 — Upload a Template File

On the same row → **Upload template** → select any `.xlsx` file → Upload.

The upload is sent as `multipart/form-data` to `POST /reporting/treasury/templates/wip_projects/upload` with the file in the `file` field.

**Verify:** `has_file` changes to `Yes`.

> Direct API test: `curl -X POST http://localhost:4000/reporting/treasury/templates/wip_projects/upload -H "Authorization: Bearer <token>" -F "file=@template.xlsx"` → expects `204 No Content`.

### G.3 — Generate a Single-Register Treasury Export

Go to **Reports → Datasets → WIP project register** → **Export** → format: `Excel (Treasury template)`.

**Verify:** Download starts; `.xlsx` contains WIP projects in the configured layout with the sign-off block at the bottom.

### G.4 — Generate a Quarterly Treasury Pack

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Reports → Treasury packs → Generate pack**.

- Period label: `Q2 FY2026/27`
- Financial year: `2026/27`
- Scope: `County-wide`

Click **Generate**.

**Verify:**
- Pack row appears: status `pending` → `generating` → `ready`
- Pack number assigned (e.g. `TPACK/2526/000001`)

**Download:**

Once `ready` → click **Download ZIP**.

**Verify:**
- ZIP downloads
- Unzip: one folder per register, each with `.xlsx` and `.pdf`
- `CERTIFICATION.txt` in root shows: pack number, period, financial year, generator name, registers OK count

### G.5 — Department-Scoped Pack

Sign in as **`facc@demo.kisumu.go.ke`**.

**Generate pack** → Scope: `Department`, Department: `Health`.

**Verify:** Pack only contains Health department data (not county-wide).

Sign in as **`daco.water@demo.kisumu.go.ke`** → try to download the Health pack.

**Verify:** Rejected — forbidden (pack is for Health, not Water).

### G.6 — Access Control Checks (Part G)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Admin → Treasury templates | No access |
| `daco.health@demo.kisumu.go.ke` | Reports → Treasury packs | No generate button |
| `facc@demo.kisumu.go.ke` | Reports → Treasury packs | Generate button visible |
| `amuo@demo.kisumu.go.ke` | Admin → Treasury templates | Configure/upload visible |

---

## Part H — Cross-System Regression Checks

Run these after completing all parts to confirm nothing is broken between modules.

### H.1 — Full Asset Lifecycle

Confirm this chain is traceable:

```
GRN (Part C.2)
  → Draft REG auto-created for HP EliteBook
     → REG submitted → DACO approves → HAMU posts
        → Asset active in register (B.1 flow)
           → Movement recorded (B.3)
              → Transfer to other dept (B.4)
                 → Depreciation run charges the asset (B.11)
                    → Physical verification recorded (B.14)
```

### H.2 — WIP → Asset Bridge

Confirm:

```
WIP Project opened (D.2)
  → Costs posted → WIP balance grows (D.3)
     → Capitalisation document created (B.10)
        → POST /projects/:id/capitalise → project state = capitalised
           → New assets appear in asset register with CAP ledger entries
```

### H.3 — Inventory → Legal Bridge

Confirm:

```
Stock received on GRN (C.2)
  → Stock issued on REQ (C.3)
     → Stock-take reveals variance (C.5)
        → Stock loss reported (F.4)
           → Write-off reduces balance and writes WOF ledger entry
```

### H.4 — Dept Scoping Across All Modules

| Login | Module | Expected |
|---|---|---|
| `daco.water@demo.kisumu.go.ke` | WIP Projects | No Health projects |
| `daco.water@demo.kisumu.go.ke` | Financial Registers | No Health imprest/payables |
| `daco.water@demo.kisumu.go.ke` | Legal Registers | No Health litigation/guarantees |
| `daco.health@demo.kisumu.go.ke` | Asset Register | Health assets only |
| `daco.health@demo.kisumu.go.ke` | Requisitions | Health requisitions only |

### H.5 — Number Series Continuity

Go to **Setup → Number series**. Verify:

| Code | Counter | Expected |
|---|---|---|
| `GRN` | ≥ 2 | (two GRNs posted in C.2) |
| `REQ` | ≥ 1 | (one requisition in C.3) |
| `WOP` | ≥ 1 | (one project in D.2) |
| `WCO` | ≥ 2 | (two cost certs in D.3) |
| `TPACK` | ≥ 1 | (one pack in G.4) |

No gaps in sequence. No duplicates.

### H.6 — Audit Trail Coverage

Go to **Audit → Events**. Confirm events exist for:

- Every user login
- Each GRN created, approved, posted
- Each asset registered and approved
- Each cost certificate posted
- Each imprest created and surrendered
- Each stock loss approved
- Each treasury pack generated
- Each report exported

### H.7 — All Reporting Datasets Load

Go to **Reports → Datasets**. Confirm all datasets appear and return data without error:

| Dataset key | Phase |
|---|---|
| `asset_register` | B |
| `asset_ledger` | B |
| `dep_runs` | B |
| `inventory_grns` | C |
| `inventory_requisitions` | C |
| `inventory_items` | C |
| `inventory_stock` | C |
| `wip_projects` | D |
| `wip_costs` | D |
| `imprest_register` | E |
| `payables` | E |
| `receivables` | E |
| `investments` | E |
| `loans_receivable` | E |
| `loans_payable` | E |
| `pensions` | E |
| `contingent_liabilities` | E |
| `accruals` | E |
| `leases` | F |
| `guarantees` | F |
| `litigations` | F |
| `stock_losses` | F |

Each dataset should: load without error, sort by any column, support date range filtering on date fields, and export to Excel.

### H.8 — Global Search

In the search bar (top nav), type `Bidco`.

**Verify:** Results show the GRN, the payable, and any other records mentioning Bidco — grouped by type.

Type a tag code (e.g. `KSM-OEQ-000001`).

**Verify:** Jumps directly to the asset detail page.

---

## Part I — Backend Compilation and Tests

Before raising any PR, run from the `backend/` directory:

```bash
# TypeScript — must produce zero output (no errors)
npx tsc --noEmit

# Tests — must all pass
npm test

# Lint — must produce zero errors
npm run lint

# All three together (what CI runs)
npm run check
```

**Expected:** All pass. No test failures, no type errors, no lint errors.

---

## Quick Reference — Permission Keys by Module

| Permission | Roles | Module |
|---|---|---|
| `assets.asset.view` | All | B |
| `assets.registration.create` | HAMU, AMUO, DASO | B |
| `assets.transfer.create` | HAMU, AMUO | B |
| `assets.disposal.create` | HAMU, AMUO | B |
| `valuation.depreciation.validate_post` | HAMU, AMUO | B |
| `valuation.revaluation.create` | HAMU, AMUO, VAL | B |
| `assets.tag.create` | HAMU, AMUO | B |
| `assets.verification.create` | HAMU, AMUO, DASO | B |
| `inventory.grn.create` | HAMU, AMUO, MSK, DSK | C |
| `inventory.grn.approve` | DACO | C |
| `inventory.requisition.create` | HAMU, AMUO, DASO, DSK | C |
| `inventory.issue.create` | HAMU, AMUO, MSK, DSK | C |
| `inventory.stocktake.approve` | HAMU, AMUO, FACC | C |
| `projects.wip.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF | D |
| `projects.wip.create` | HAMU, AMUO, DASO, PROC | D |
| `registers.financial.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF | E |
| `registers.financial.create` | HAMU, AMUO, FACC | E |
| `registers.legal.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF | F |
| `registers.legal.create` | HAMU, AMUO, FACC | F |
| `reporting.treasury.create` | AMUO, FACC | G |
| `reporting.treasury.export` | HAMU, AMUO, FACC | G |
