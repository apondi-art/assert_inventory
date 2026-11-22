# Developer C — End-to-End Testing Guide

Covers **Phases 1–5** of the Dev-C scope:
Phase 1 — Inventory & Stores | Phase 2 — WIP Projects | Phase 3 — Financial Registers | Phase 4 — Legal Registers | Phase 5 — Treasury Templates & Pack

All tests assume a **fresh seed** (`SEED=demo` or `SEED=reference`). Every password is `Demo@Kisumu#2026`.

---

## Part A — System Setup (Do This Once Before Any Phase)

You must complete this section before any test scenario will work.

### A.1 — Sign in as Head of AMU

```
URL:   http://localhost:3000
Email: hamu@demo.kisumu.go.ke
```

### A.2 — Open a Financial Period

Go to **Setup → Financial periods**.

1. If no financial year exists, click **New financial year** → enter start year `2026` → Save.
2. Confirm a period covering today is `open`. If the period is `draft`, click **Open period**.

> **Why this matters:** Every posting — GRN, cost, imprest — requires an open period on its transaction date. Without this, all posting calls return `400 No financial period covers this date`.

### A.3 — Confirm Number Series

Go to **Setup → Number series**. Confirm these codes exist (created by reference seed):

| Code | Used for |
|---|---|
| `GRN` | Goods Received Notes |
| `REQ` | Requisitions |
| `ISS` | Stock issues |
| `STO` | Store transfers |
| `STK` | Stock-takes |
| `WOP` | WIP project documents |
| `WCO` | WIP cost certificates |
| `TPACK` | Treasury pack numbers |

If any are missing, click **New series**, fill in the code and a starting number of `1`.

### A.4 — Confirm Departments Exist

Go to **Setup → Organisation**. Confirm **Health** (`HEALTH`) and **Infrastructure** (`INFRA`) departments are present. These are created by the reference seed.

---

## Part B — User Accounts and Role Assignments

### B.1 — Demo Users (Pre-seeded)

All demo accounts are created by the seed. Use these throughout the guide.

| Email | Role code | Display name | Department scope | Can create |
|---|---|---|---|---|
| `hamu@demo.kisumu.go.ke` | HAMU | Head of AMU | County-wide | Everything |
| `amuo@demo.kisumu.go.ke` | AMUO | AMU Officer | County-wide | Most create/edit |
| `daco.health@demo.kisumu.go.ke` | DACO | DACO — Health | Health | Approve GRN, approve WIP costs, approve stock-takes |
| `daco.infra@demo.kisumu.go.ke` | DACO | DACO — Infra | Infrastructure | Approve WIP projects |
| `daso.health@demo.kisumu.go.ke` | DASO | DASO — Health | Health | Raise requisitions, raise WIP projects |
| `msk@demo.kisumu.go.ke` | MSK | Main Storekeeper | County-wide | GRN, issues, store transfers, stock-takes |
| `facc@demo.kisumu.go.ke` | FACC | Finance Accountant | County-wide | Finance & legal registers, treasury packs |
| `ia@demo.kisumu.go.ke` | IA | Internal Auditor | County-wide | Read-only across all modules |
| `df@demo.kisumu.go.ke` | DF | Director of Finance | County-wide | Read-only |
| `proc@demo.kisumu.go.ke` | PROC | Procurement Officer | County-wide | Create WIP projects |

> If a demo account is not in the seed, go to **Admin → Users → New user**, fill in the email, pick the role, set department scope, and use a temporary password. The user must change it on first login.

### B.2 — Creating a User Manually (If Needed)

Sign in as **`hamu@demo.kisumu.go.ke`**.

1. Go to **Admin → Users → New user**.
2. Fill: Email, Full name, Role, Department (for scoped roles: DACO, DASO, MSK, DSK).
3. Click **Create**. A temporary password is shown — share it with the user.
4. The user logs in and sets a new password.

### B.3 — Checking What a Role Can See

Sign in as the role in question, then:

- Look at the **sidebar** — only sections they can see are shown.
- On any list page — only the **buttons they are allowed** (New, Edit, Approve, Post) appear.
- If a button appears but should not, the permission matrix needs reviewing.

**Quick access check by role:**

| What they should NOT see | Role |
|---|---|
| "New Project" button | IA, DF, CECM, GOV, FACC (view only for WIP) |
| "New imprest" button | IA, DF, DACO, DASO (not in `registers.financial.create`) |
| "Approve guarantee" button | DACO, DASO, IA (only FACC approves legal) |
| "Generate Treasury pack" | DACO, DASO, IA (only FACC + HAMU/AMUO) |
| Health requisitions | `daco.water@demo.kisumu.go.ke` (dept scoping) |

---

## Part C — Phase 1: Inventory & Stores

> The full inventory walkthrough is documented in `PLAN-DEV-C.md` under **Inventory Module — End-to-End Test Walkthrough** (Steps 0–7). Follow that document for Phase 1. The summary below shows only the key outcomes to verify before moving on to Phase 2.

### Phase 1 — Minimum Verification Before Continuing

After running the Phase 1 walkthrough in PLAN-DEV-C.md, confirm:

| Check | Expected result |
|---|---|
| Main Store stock shows A4 Paper (Double A 80gsm) | Qty ≥ 100, MAC set |
| Requisition from DASO Health exists and was fulfilled | State = `partial` or `fulfilled` |
| A stock-take was opened, variance submitted, and approved | Stock balance corrected by ADJ ledger entry |
| `ia@demo.kisumu.go.ke` can see all lists but no create/approve buttons | Access correctly scoped |
| `daco.water@demo.kisumu.go.ke` cannot see Health requisitions | Dept scoping working |

---

## Part D — Phase 2: WIP Projects

### Accounts Used in Phase 2

| Email | Role | Action |
|---|---|---|
| `daso.health@demo.kisumu.go.ke` | DASO | Create project, add costs |
| `daco.health@demo.kisumu.go.ke` | DACO | Approve project (WOP) |
| `facc@demo.kisumu.go.ke` | FACC | Approve cost certificates (WCO) |
| `hamu@demo.kisumu.go.ke` | HAMU | Validate-post approved costs |
| `ia@demo.kisumu.go.ke` | IA | Read-only audit checks |

### D.1 — Create a WIP Project

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Go to **Registers → WIP Projects → New Project**.

Fill in:
- Project name: `Construction of Kisumu County Health Lab`
- Project type: `Building`
- Contractor name: `Mwangi & Sons Construction Ltd`
- Contract / LPO reference: `HEALTH/INFRA/2026/007`
- Contract amount (KES): `12500000`
- Start date: `2026-07-01`
- Expected completion: `2027-03-31`
- Description: `New diagnostic laboratory at the county referral hospital`

Click **Create project**.

**Verify:**
- Project appears in the list with state = `draft`
- Doc no shows as `Draft` (italic) — no WOP number yet
- Detail page shows all fields you entered

### D.2 — Submit the Project for Approval

On the project detail page, click **Submit for approval**.

**Verify:**
- State changes to `submitted`
- Approval queue shows a pending WOP item

Sign in as **`ia@demo.kisumu.go.ke`** → go to **Registers → WIP Projects** → open the project.

**Verify:** No "Submit" or "Edit" buttons visible — IA is read-only.

### D.3 — Approve the Project

Sign in as **`daco.health@demo.kisumu.go.ke`**.

Go to **Approvals** in the top nav. The WOP item appears.

1. Open it → review → click **Approve**.

**Verify:**
- Project state changes to `approved`
- A WOP document number is now assigned (e.g. `WOP/HEALTH/2526/000001`)
- Project is now ready to accept cost certificates

### D.4 — Add a Cost Certificate

Sign in as **`daso.health@demo.kisumu.go.ke`**.

Open the project → click **Add cost**.

Fill in:
- Certificate no.: `CERT/001/2026`
- Date: `2026-10-15`
- Amount (KES): `2500000`
- Description: `Substructure works — foundations completed`

Click **Add**.

**Verify:**
- Cost line appears on the project detail with state = `draft`
- Project WIP balance still `0.00` — cost is not yet posted

### D.5 — Submit the Cost for Approval

On the cost line, click **Submit cost** (or use the submit button for that cost row).

**Verify:**
- Cost state changes to `submitted`
- Approval queue shows a pending WCO item

### D.6 — Approve and Post the Cost

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Approvals** → open the WCO item → click **Approve**.

Sign in as **`hamu@demo.kisumu.go.ke`**.

Go to **Approvals** → open the WCO item (now in `in_approval`) → click **Validate & post**.

**Verify:**
- Cost state = `posted`
- Project WIP balance = `KES 2,500,000.00`
- Project state changes to `active`
- WCO document number assigned (e.g. `WCO/HEALTH/2526/000001`)

### D.7 — Update Physical Progress

Sign in as **`daso.health@demo.kisumu.go.ke`**.

On the project detail page, click **Update progress**.
- Physical progress: `20`
- Notes: `Foundations 100% complete; walls at 20% overall progress`

Click **Save**.

**Verify:**
- Physical % column on the list page shows `20.0%`

### D.8 — Add a Second Cost and Verify Running Balance

Add another cost certificate:
- Certificate no.: `CERT/002/2026`
- Amount: `3750000`
- Description: `Superstructure works — walling to lintel level`

Submit → FACC approves → HAMU posts.

**Verify:**
- Project WIP balance = `KES 6,250,000.00` (2,500,000 + 3,750,000)
- Cost list shows 2 posted lines

### D.8b — Progress Alert: Financial Spend Ahead of Physical Progress

After posting the second cost certificate (WIP balance = KES 6,250,000 on a KES 12,500,000 contract = **50% financial**), update physical progress to `20%`:

Go to the project → click **Update progress** → Physical %: `20` → Save.

**Verify:** A notification is sent to the project creator and the logged-in user (check the bell icon in the top nav) with event type `project_financial_ahead`. The alert fires because financial % (50%) exceeds physical % (20%) by more than 15 points.

> If notifications are disabled in preferences, check the `notification.inbox` table directly: `SELECT * FROM notifications.notification WHERE event_type = 'project_financial_ahead' ORDER BY created_at DESC LIMIT 5`.

### D.9 — Capitalise a Completed Project (new route)

After all costs are posted and work is complete, the project can be capitalised (transferred to the fixed-asset register).

Sign in as **`facc@demo.kisumu.go.ke`**.

First create a placeholder asset registration in **Registers → Assets → New asset**:
- Name: `Kisumu County Health Lab`
- Acquisition mode: `Constructed`
- Note the asset ID from the URL (UUID format)

Then via the API (or the capitalise button once UI is wired):

```
POST /projects/{projectId}/capitalise
Body: { "capitalisationId": "<asset-uuid>" }
```

**Verify:**
- Project state = `capitalised`
- Project WIP balance = `0.00`

### D.10 — Access Control Checks

| Login | Expected |
|---|---|
| `ia@demo.kisumu.go.ke` | Sees projects + costs, no create/approve/post buttons |
| `daco.water@demo.kisumu.go.ke` (Water DACO) | Cannot see Health projects (dept scoping) |
| `df@demo.kisumu.go.ke` | Sees projects list, no actions |
| `proc@demo.kisumu.go.ke` | Can create a project (has `projects.wip.create`) |

### D.11 — Reporting Check

Go to **Reports → Datasets** → open `WIP project register`.

**Verify:**
- Your project appears with WIP balance and physical % columns
- Export to Excel downloads a valid spreadsheet

---

## Part E — Phase 3: Financial Registers

### Accounts Used in Phase 3

| Email | Role | Action |
|---|---|---|
| `facc@demo.kisumu.go.ke` | FACC | Create and manage all financial records |
| `hamu@demo.kisumu.go.ke` | HAMU | View, approve where needed |
| `ia@demo.kisumu.go.ke` | IA | Read-only audit |
| `daco.health@demo.kisumu.go.ke` | DACO | View only (scoped read) |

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

Click **Create**.

**Verify:** State = `issued`

**Record a surrender:**

Open the imprest → click **Record surrender**.
- Surrendered amount: `11500` (actual spend)
- Cash returned: `3500`
- Notes: `Balance returned to cashier on 15/10/2026`

**Verify:**
- State changes to `partially_surrendered` if surrendered + returned < issued amount, `surrendered` if equal
- With surrendered = 11500 and returned = 3500: total accounted = 15,000 → state = `surrendered`

**Overdue check:** Create a second imprest with due date in the past. Open it — should show an **overdue** badge.

**Double-issue block (new guard):**

While Janet Akinyi's first imprest is still in state `issued` (not yet surrendered), try to create another imprest for the same staff member:

Go to **Registers → Finance → Imprest → New imprest**, fill in the same `Staff no.: KSM/HEALTH/087`, any amount, click **Create**.

**Verify:** The request is rejected with an error message like _"This staff member already has an outstanding imprest — the previous one must be surrendered before a new one can be issued"_.

Surrender the first imprest (as above), then try again.

**Verify:** The second imprest is created successfully once the first is surrendered.

### E.2 — Payables

Go to **Registers → Finance → Payables → New payable**.

Fill in:
- Supplier: `Bidco Office Supplies Ltd`
- Invoice ref: `INV/2026/0442`
- Invoice date: `2026-09-30`
- Due date: `2026-10-30`
- Amount (KES): `450000`
- Department: `Health`

Click **Create**. State = `outstanding`.

**Record a partial payment:**

Open the payable → click **Record payment**.
- Payment date: `2026-10-15`
- Payment ref: `PV/2526/00891`
- Amount paid: `200000`

**Verify:** State = `partial`, Amount paid = `200,000.00`

**Record the final payment:**
- Payment date: `2026-10-28`
- Amount paid: `250000`

**Verify:** State = `paid`, Amount paid = `450,000.00`

### E.3 — Receivables

Go to **Registers → Finance → Receivables → New receivable**.

Fill in:
- Debtor name: `Kisumu Urban Transit SACCO`
- Invoice ref: `REC/2526/0011`
- Invoice date: `2026-09-01`
- Due date: `2026-11-30`
- Amount: `320000`
- Description: `Market stall rental arrears — Obunga Market`

Click **Create**. State = `outstanding`.

**Record a receipt:**

Open → click **Record receipt** → amount = `320000`, receipt ref = `BNK/RCP/0044`.

**Verify:** State = `collected`

### E.4 — Cash Float

Go to **Registers → Finance → Cash Floats → New cash float**.

Fill in:
- Float name: `Petty Cash — Finance Office`
- Custodian: `Mary Odhiambo`
- Authorised amount: `50000`
- Department: `Finance`

Click **Create**.

**Record a payment:**

Open → click **Record payment** → amount = `1200`, payee = `Stationery Shop`, purpose = `Printer cartridge`.

**Verify:** Cash float running balance shown on the detail page.

**Cash count:**

Click **Record cash count**.
- Count date: today
- Counted amount: `48800`
- Notes: `1,200 paid out for cartridge`

**Verify:** Count appears on the detail page with variance = 0 (if balance is correctly tracked).

### E.5 — Bank Account and Statement

Go to **Registers → Finance → Bank Accounts → New bank account**.

Fill in:
- Account name: `County Revenue Fund — KCB`
- Bank: `KCB`
- Branch: `Kisumu Main`
- Account no.: `1157890234`
- Currency: `KES`
- Department: `Finance`

Click **Create**.

**Upload a bank statement:**

Open the account → click **New statement**.
- Statement date: `2026-10-31`
- Opening balance: `4500000`
- Closing balance: `6200000`
- Notes: `October 2026 — reconciled with cashbook`

**Verify:** Statement appears with reconciliation difference = 0 (if opening and closing match the system).

### E.6 — Investments

Go to **Registers → Finance → Investments → New investment**.

Fill in:
- Description: `CBK Treasury Bill — 91 days`
- Institution: `Central Bank of Kenya`
- Reference: `TBL/2026/Q4`
- Principal amount: `10000000`
- Interest rate (%): `9.5`
- Start date: `2026-10-01`
- Maturity date: `2026-12-31`
- Currency: `KES`

Click **Create**.

**Verify:**
- Expected interest = `10,000,000 × 9.5% × (91/365)` ≈ `KES 236,849.32` shown on detail page
- State = `active`

### E.7 — Loans Receivable

Go to **Registers → Finance → Loans Receivable → New loan receivable**.

Fill in:
- Borrower name: `Kisumu County Housing Fund`
- Loan ref: `LR/2526/001`
- Principal: `5000000`
- Interest rate: `8`
- Disbursed on: `2026-07-01`
- Due date: `2027-06-30`
- Purpose: `Staff housing scheme revolving fund`

Click **Create**.

**Record a repayment:**

Open → click **Record repayment**.
- Repayment date: `2026-09-30`
- Principal repaid: `500000`
- Interest paid: `33333`

**Verify:** Outstanding principal = `4,500,000.00`

### E.8 — Loans Payable

Go to **Registers → Finance → Loans Payable → New loan payable**.

Fill in:
- Lender name: `World Bank Group`
- Loan ref: `IDA/KSM/2024/01`
- Principal: `150000000`
- Interest rate: `1.25`
- Disbursed on: `2024-01-15`
- Due date: `2044-01-15`
- Purpose: `Urban infrastructure development project`

Click **Create**.

**Record a repayment:**
- Principal repaid: `3000000`
- Interest paid: `156250`

**Verify:** Loan appears in the loans payable dataset.

### E.9 — Pensions

Go to **Registers → Finance → Pensions → New pension**.

Fill in:
- Scheme name: `County Pension Scheme — LAPFUND`
- Reference: `LAP/KSM/2026`
- Month: `October 2026`
- Employer contribution: `2800000`
- Employee contribution: `1400000`
- Notes: `October 2026 payroll deductions`

Click **Create**.

**Record a payment:**

Open → click **Record payment** → payment date = `2026-10-30`, ref = `EFT/2526/0912`.

**Verify:** State = `paid`

### E.10 — Contingent Liabilities

Go to **Registers → Finance → Contingent Liabilities → New entry**.

Fill in:
- Description: `Pending supplier claim — Mwangi Engineers vs County`
- Counterparty: `Mwangi Engineers Ltd`
- Reference: `CL/2026/003`
- Estimated amount: `8000000`
- Probability: `probable`
- Due date: `2027-06-30`
- Notes: `Arbitration in progress; likely settlement Q4 FY2027`

Click **Create**. Verify it appears in the contingent liabilities list.

**Crystallise it (new flow):**

Open the contingent liability → click **Crystallise** → confirm.

**Verify (two things must happen):**
1. Contingent liability state changes to `crystallised`
2. Go to **Registers → Finance → Payables** — a new payable is auto-created with:
   - Supplier name = `Mwangi Engineers Ltd`
   - Invoice ref starting with `CL-`
   - Amount = `8,000,000.00`
   - Notes = `Auto-created from crystallised contingent liability`

### E.11 — Accruals

Go to **Registers → Finance → Accruals → New accrual**.

Fill in:
- Description: `Q2 audit fees — PricewaterhouseCoopers`
- Amount: `1200000`
- Accrual date: `2026-09-30`
- Expected payment date: `2026-11-15`
- Department: `Finance`

Click **Create**.

**Record utilisation:**

Open → click **Record utilisation**.
- Amount: `800000`
- Notes: `Q2 partial utilisation`

**Verify:** State = `partial`, utilised amount = `800,000.00`

**Utilisation cap check (new guard):**

Click **Record utilisation** again.
- Amount: `600000` (this would bring total to `1,400,000` — over the `1,200,000` accrual amount)

**Verify:** Request is rejected with an error like _"Utilisation of 1400000 would exceed the accrual amount of 1200000"_. The accrual balance is unchanged.

**Reverse it:**

Open → click **Reverse**. Confirm.

**Verify:** State = `reversed`

### E.12 — Access Control Checks (Phase 3)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Registers → Finance → Imprest | List visible, no create button |
| `daco.health@demo.kisumu.go.ke` | Registers → Finance → Payables | List visible, no create/edit buttons |
| `daso.health@demo.kisumu.go.ke` | Registers → Finance | Sidebar section visible (view permission) |
| `amuo@demo.kisumu.go.ke` | Registers → Finance → New imprest | Create button visible (AMUO has `registers.financial.create`) |

### E.13 — Reporting Check

Go to **Reports → Datasets**. Confirm these datasets are listed:
`imprest_register`, `payables`, `receivables`, `investments`, `loans_receivable`, `loans_payable`, `pensions`, `contingent_liabilities`, `accruals`

Open `payables` → verify your Bidco payable appears with state = `paid`.

---

## Part F — Phase 4: Legal Registers

### Accounts Used in Phase 4

| Email | Role | Action |
|---|---|---|
| `facc@demo.kisumu.go.ke` | FACC | Create guarantees, litigation, stock losses; approve stock losses |
| `hamu@demo.kisumu.go.ke` | HAMU | View leases (from asset register), approve where needed |
| `msk@demo.kisumu.go.ke` | MSK | Provides inventory context for stock loss |
| `ia@demo.kisumu.go.ke` | IA | Read-only audit |

### F.1 — Leases

> Leases are linked to the **asset register** (`assets.lease` table). The legal register shows the same records with payment schedules.

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Registers → Legal → Leases**.

If a leased asset already exists (from Phase 1 or Dev-B testing), it appears here. If not:

1. First create a leased asset in the asset register (Registers → Assets → New asset, acquisition mode = Lease).
2. Return here — the lease record is auto-created.

**Generate a payment schedule:**

Open a lease → click **Generate payment schedule**.

**Verify:**
- Monthly payment rows appear from start date to end date
- Each row shows due date, amount, and state = `pending`

**Record a payment:**

On the first payment row, click **Record payment**.
- Paid on: `2026-10-01`
- Payment ref: `EFT/2526/0101`

**Verify:** Row state = `paid`

### F.2 — Guarantees

Go to **Registers → Legal → Guarantees → New guarantee**.

Fill in:
- Description: `Performance bond — road construction contract`
- Beneficiary: `Ministry of Transport`
- Guarantee ref: `BND/2526/004`
- Amount: `1250000`
- Rate (%): `10`
- Start date: `2026-07-01`
- Expiry date: `2027-06-30`

Click **Create**.

**Verify:**
- Current amount = `1,250,000.00` (rate applied to principal)
- State = `active`

**Call the guarantee:**

Open → click **Record call**.
- Called amount: `625000`
- Call date: `2026-10-20`
- Ref: `CALL/001`

**Verify:** State = `called`, called amount recorded.

**Expire it (after expiry date has passed):**

Click **Mark expired** → confirm.

**Verify:** State = `expired`

### F.3 — Litigation

Go to **Registers → Legal → Litigation → New litigation**.

Fill in:
- Case title: `Omondi vs Kisumu County Government — wrongful dismissal`
- Court: `Employment and Labour Relations Court — Kisumu`
- Case no.: `ELRC/KSM/2026/0082`
- Filed on: `2026-08-15`
- Claimant: `Peter Omondi`
- Claim type: `employment`
- Amount claimed: `4500000`
- Description: `Claimant alleges unfair termination in July 2025`

Click **Create**. State = `active`.

**Add a hearing:**

Open the litigation → click **Add hearing**.
- Hearing date: `2026-11-10`
- Hearing type: `mention`
- Outcome: `Mention — parties to file responses by 15/11/2026`

**Verify:** Hearing appears in the hearings list.

**Record legal costs:**

Click **Record cost**.
- Amount: `75000`
- Cost date: `2026-10-05`
- Description: `Legal counsel retainer — Q4 2026`

**Verify:** `Legal costs to date` on the detail page = `75,000.00`

**Settle the case:**

Click **Record settlement**.
- Settlement date: `2026-12-01`
- Settlement amount: `1800000`
- Notes: `Out-of-court settlement agreed`

**Verify:** State = `settled`, settlement amount recorded.

### F.4 — Stock Losses (Legal Write-off)

> This test requires inventory stock to exist from Phase 1. If inventory was not set up, go back and do Part C (Step 2 at minimum) first.

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Registers → Legal → Stock Losses → New stock loss**.

Fill in:
- Store: `Main Store`
- Item variant: `Double A 80gsm 500 sheets` (from Phase 1)
- Quantity lost: `10`
- Loss date: `2026-10-25`
- Reason: `Fire damage in store annex`
- Reference: `SL/2526/001`
- Notes: `Ten reams destroyed in a small fire in the store annex; police abstract obtained`

Click **Create**. State = `draft`.

**Approve the stock loss:**

Click **Approve write-off**.

**Verify (critical — this posts to inventory):**
- Stock loss state = `approved`
- Go to **Registers → Stock items → Double A 80gsm → Main Store** — quantity reduced by exactly 10 reams
- A `WOF` (write-off) entry appears in the stock ledger for that variant

Sign in as **`ia@demo.kisumu.go.ke`** → go to **Registers → Legal → Stock Losses**.

**Verify:** Sees the stock loss, no approve/create buttons.

### F.5 — Access Control Checks (Phase 4)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Registers → Legal → Litigation | List visible, no create/edit |
| `daco.health@demo.kisumu.go.ke` | Registers → Legal → Guarantees | List visible (has `registers.legal.view`) |
| `daso.health@demo.kisumu.go.ke` | Registers → Legal → Stock Losses | Sees list; no approve button |
| `facc@demo.kisumu.go.ke` | Stock loss approve | Approve button visible |

### F.6 — Reporting Check

Go to **Reports → Datasets**. Confirm: `leases`, `guarantees`, `litigations`, `stock_losses`.

Open `stock_losses` → verify your 10-ream write-off appears.

---

## Part G — Phase 5: Treasury Templates & Pack

### Accounts Used in Phase 5

| Email | Role | Action |
|---|---|---|
| `amuo@demo.kisumu.go.ke` | AMUO | Manage templates, create packs |
| `facc@demo.kisumu.go.ke` | FACC | Create and download packs |
| `hamu@demo.kisumu.go.ke` | HAMU | Approve packs |
| `ia@demo.kisumu.go.ke` | IA | Read-only |

### G.1 — Configure a Treasury Template

Sign in as **`amuo@demo.kisumu.go.ke`**.

Go to **Admin → Treasury templates**.

**Verify:** A list of register codes appears (one row per asset class + financial register).

**Configure a template layout:**

Find row `wip_projects` → click **Configure layout**.

Fill in:
- First data row: `5` (Excel row where data starts in the county template)
- Sheet name: `WIP Projects`
- Columns mapping (in order): `doc_no`, `name`, `project_type`, `contract_amount`, `wip_balance`, `physical_progress_pct`, `state`

Click **Save layout**.

**Verify:** The row shows the saved layout. The `has_file` column shows `No` — no Excel template uploaded yet.

**Upload a template file (new multipart route):**

Click **Upload template** on the same row → select any `.xlsx` file (a blank one will do for testing) → Upload.

The upload is sent as `multipart/form-data` to `POST /reporting/treasury/templates/{code}/upload` with the file in the `file` field.

**Verify:** `has_file` changes to `Yes`.

> To test via curl: `curl -X POST http://localhost:4000/reporting/treasury/templates/wip_projects/upload -H "Authorization: Bearer <token>" -F "file=@template.xlsx"` → expects `204 No Content`.

### G.2 — Generate a Treasury Export for One Register

Go to **Reports → Datasets** → open `WIP project register` → click **Export**.

Select format: `Excel (Treasury template)` → click Export.

**Verify:**
- Download starts immediately
- The `.xlsx` file contains the WIP projects from the system in the configured layout

### G.3 — Generate a Quarterly Treasury Pack

Sign in as **`facc@demo.kisumu.go.ke`**.

Go to **Reports → Treasury packs → Generate pack**.

Fill in:
- Period label: `Q2 FY2026/27`
- Financial year: `2026/27`
- Scope: `County-wide`

Click **Generate**.

**Verify:**
- A new pack row appears in the list with status = `pending` → then `generating` → then `ready`
- The page auto-refreshes until `ready`
- Pack number is assigned (e.g. `TPACK/2526/000001`)

> The generation runs as a background job. It iterates every visible dataset, builds Excel + PDF for each, then zips everything into a single `TPACK-Q2-FY2026-27.zip`.

**Download the pack:**

Once status = `ready`, click **Download ZIP**.

**Verify:**
- ZIP file downloads successfully
- Unzipping reveals one folder per module, each containing `.xlsx` and `.pdf` files
- A `CERTIFICATION.txt` file is in the root of the ZIP

### G.4 — Failed Pack (Error Scenario)

Sign in as **`amuo@demo.kisumu.go.ke`**.

Temporarily close the financial period: **Setup → Financial periods → soft-close current period**.

Go to **Reports → Treasury packs → Generate pack** → generate another pack.

**Verify:** Pack status changes to `failed`. The error message is shown on hover or in the detail view.

Reopen the period and generate again — it should succeed.

### G.5 — Access Control Checks (Phase 5)

| Login | Go to | Expected |
|---|---|---|
| `ia@demo.kisumu.go.ke` | Admin → Treasury templates | No access (not in `reporting.treasury.create`) |
| `daco.health@demo.kisumu.go.ke` | Reports → Treasury packs | No generate button |
| `facc@demo.kisumu.go.ke` | Reports → Treasury packs | Generate button visible |
| `amuo@demo.kisumu.go.ke` | Admin → Treasury templates | Configure/upload buttons visible |

---

## Part H — Cross-Phase Regression Checks

Run these after completing all phases to confirm nothing is broken.

### H.1 — Dept Scoping Still Works

| Login | Check | Expected |
|---|---|---|
| `daco.water@demo.kisumu.go.ke` | Registers → WIP Projects | Only Water dept projects (or empty if none created) |
| `daco.health@demo.kisumu.go.ke` | Registers → Inventory → Requisitions | Only Health requisitions |
| `daco.health@demo.kisumu.go.ke` | Registers → Finance → Imprest | Imprest for Health dept only |

### H.2 — Number Series Continuity

Go to **Setup → Number series**. Check that:
- `WOP` series counter incremented by the number of projects submitted
- `WCO` series counter incremented by the number of cost certificates posted
- `TPACK` counter incremented by the number of packs generated

### H.3 — Audit Trail

Sign in as **`hamu@demo.kisumu.go.ke`**.

Go to **Audit → Events**.

**Verify:** Events are logged for:
- Each project submitted and approved
- Each cost certificate posted
- Each imprest created and surrendered
- Each stock loss approved (with the WOF write-off)
- Each treasury pack generated

### H.4 — Reporting Datasets — All Visible

Go to **Reports → Datasets**. Confirm all Dev-C datasets appear:

| Dataset key | Phase |
|---|---|
| `inventory_grns` | Phase 1 |
| `inventory_requisitions` | Phase 1 |
| `inventory_items` | Phase 1 |
| `inventory_stock` | Phase 1 |
| `wip_projects` | Phase 2 |
| `wip_costs` | Phase 2 |
| `imprest_register` | Phase 3 |
| `payables` | Phase 3 |
| `receivables` | Phase 3 |
| `investments` | Phase 3 |
| `loans_receivable` | Phase 3 |
| `loans_payable` | Phase 3 |
| `pensions` | Phase 3 |
| `contingent_liabilities` | Phase 3 |
| `accruals` | Phase 3 |
| `leases` | Phase 4 |
| `guarantees` | Phase 4 |
| `litigations` | Phase 4 |
| `stock_losses` | Phase 4 |

Each dataset should: load without error, support column sorting, support date range filtering where date fields are present, and export to Excel successfully.

---

## Part I — Backend Compilation Check

Before raising a PR, run from the `backend/` directory:

```bash
npx tsc --noEmit
```

Expected output: **no output** (zero errors, zero warnings).

```bash
npm test
```

Review any test failures — none of the Dev-C modules should introduce test regressions in Phase 1 inventory tests.

---

## Quick Reference — Permission Keys by Phase

| Permission | Roles | Phase |
|---|---|---|
| `projects.wip.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF, CECM, GOV | 2 |
| `projects.wip.create` | HAMU, AMUO, DASO, PROC | 2 |
| `projects.wip.approve` | DACO, FACC | 2 |
| `projects.wip.validate_post` | HAMU, AMUO | 2 |
| `projects.capitalisation.approve` | FACC | 2 |
| `registers.financial.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF, CECM, GOV | 3 |
| `registers.financial.create` | HAMU, AMUO, FACC | 3 |
| `registers.financial.approve` | FACC | 3 |
| `registers.legal.view` | HAMU, AMUO, DACO, DASO, FACC, IA, DF, CECM, GOV | 4 |
| `registers.legal.create` | HAMU, AMUO, FACC | 4 |
| `registers.legal.approve` | FACC | 4 |
| `reporting.treasury.create` | AMUO, FACC | 5 |
| `reporting.treasury.approve` | HAMU, AMUO | 5 |
| `reporting.treasury.export` | HAMU, AMUO, FACC | 5 |
