# Developer C — Implementation Plan

Owns: `inventory`, `projects`, `finance_registers`, `legal_registers`, Treasury templates, migration scripts.
Branch: `platform/dev-c` off `develop`.
Build one item at a time. Each item below has a definition, the files to create, and how to test it before moving on.

---

## Progress Status (updated 2026-11-21)

| Phase | Description | Status |
|---|---|---|
| Phase 1 — Inventory & Stores | Item master, GRN, Requisition & Issue, Store Transfers, Stock-take | **COMPLETE** |
| Phase 2 — WIP Projects | WIP project record, cost postings, capitalisation, progress alerts | **COMPLETE** |
| Phase 3 — Financial Registers | Imprest, Payables, Receivables, Cash, Bank, Investments, Loans, Pensions, Contingent Liabilities, Accruals | **COMPLETE** |
| Phase 4 — Legal Registers | Leases, Guarantees, Litigation, Stock Losses | **COMPLETE** |
| Phase 5 — Treasury Templates | Excel templates in County format, Quarterly Treasury Pack ZIP | **COMPLETE** |

### Phase 1 — What was built (fully production-ready)

- **1.1 Item master** — categories, items, variants (with capitalisation flag + threshold), stores, stock balances
- **1.2 GRN** — draft → DACO approval → posted; Moving Average Cost (MAC) recalculated on every receipt; auto-creates draft asset registrations for capitalisable items; file attachments (delivery note, invoice)
- **1.3 Requisition & Issue** — DASO raises REQ → MSK approves → MSK issues stock in one or more partial issues (REQ state: open → partial → fulfilled); each issue reduces stock at MAC and writes an ISS ledger entry
- **1.4 Store Transfers** — MSK moves stock between stores (direct-post, no workflow); MAC carries over from source store; insufficient-stock check on posting
- **1.5 Stock-take** — MSK opens count (snapshots current balances) → enters physically counted quantities → submits variance to DACO/FACC for approval → on approval, ADJ ledger entries written and stock balances corrected
- **Permissions** — all 20 inventory permission keys present in `GRANTS` including the three `.view` keys (`inventory.grn.view`, `inventory.requisition.view`, `inventory.stocktake.view`) that gate sidebar visibility
- **Reports** — four datasets registered (`inventory_grns`, `inventory_requisitions`, `inventory_items`, `inventory_stock`); period-range filter (`between periods`) works on all date fields
- **Testing guide** — full end-to-end walkthrough with demo accounts and expected stock balances at every step documented in this file above

### Resume point — Phase 2 starts here

Next session begins at **Phase 2.1 — WIP Project Record** (line below the separator). The plan is already written; just start coding.

---

## Inventory Module — Role Access Reference

All inventory pages sit under **Registers → (Inventory section)** in the sidebar. What a user sees and can do depends entirely on their role. This table shows the full picture.

### Who can see inventory pages

| Page | URL | Roles that can see it (permission) |
|---|---|---|
| Stock items | `/registers/inventory/items` | HAMU, AMUO, DACO, DASO, MSK, DSK, PROC, FACC, IA (`inventory.item.view`) |
| Stores | `/registers/inventory/stores` | HAMU, AMUO, DACO, DASO, MSK, DSK, PROC, FACC, IA (`inventory.store.view`) |
| Goods Received Notes | `/registers/inventory/grn` | HAMU, AMUO, DACO, DASO, MSK, DSK, PROC, FACC, IA (`inventory.grn.view`) |
| Requisitions & Issues | `/registers/inventory/requisitions` | HAMU, AMUO, DACO, DASO, MSK, DSK, PROC, FACC, IA (`inventory.requisition.view`) |
| Store Transfers | `/registers/inventory/transfers` | HAMU, AMUO, DACO, DASO, MSK, DSK, PROC, FACC, IA (`inventory.store.view`) |
| Stock-take | `/registers/inventory/stocktakes` | HAMU, AMUO, DACO, DASO, MSK, DSK, FACC, IA (`inventory.stocktake.view`) |

> **What "can see" means:** the sidebar link appears and the list page loads. Read-only roles (IA, FACC, DF) see the data but no create/edit buttons appear.

### Who can create and update (action buttons appear for these roles only)

| Action | Permission | Roles |
|---|---|---|
| Create item / variant / category | `inventory.item.create` | HAMU, AMUO, MSK |
| Create store | `inventory.store.create` | HAMU, AMUO |
| Create GRN, add/edit/remove lines | `inventory.grn.create` | HAMU, AMUO, MSK, DSK |
| Approve GRN (workflow) | `inventory.grn.approve` | DACO |
| Validate-post GRN (after DACO approves) | `inventory.grn.validate_post` | HAMU, AMUO, MSK |
| Raise a requisition, add lines | `inventory.requisition.create` | HAMU, AMUO, DASO, DSK |
| Approve requisition | `inventory.requisition.approve` | HAMU, AMUO, MSK, DSK |
| Issue stock against an approved requisition | `inventory.issue.create` | HAMU, AMUO, MSK, DSK |
| Create store transfer, add/remove lines, post | `inventory.store.create` | HAMU, AMUO |
| Open stock-take, enter counted quantities | `inventory.stocktake.create` | HAMU, AMUO, MSK, DSK |
| Approve stock-take variance (workflow) | `inventory.stocktake.approve` | HAMU, AMUO, FACC |

### Demo accounts (all use password `Demo@Kisumu#2026`)

| Email | Role | Use for |
|---|---|---|
| `msk@demo.kisumu.go.ke` | MSK — Main Storekeeper | Creating GRNs, issuing stock, store transfers, stock-takes |
| `daco.health@demo.kisumu.go.ke` | DACO — Health Dept Accounting Officer | Approving GRNs and stock-take variances |
| `daso.health@demo.kisumu.go.ke` | DASO — Health Dept Asset Officer | Raising requisitions |
| `facc@demo.kisumu.go.ke` | FACC — Finance Accountant | Read-only view; approving stock-take variances |
| `ia@demo.kisumu.go.ke` | IA — Internal Audit | Read-only view across all inventory |
| `hamu@demo.kisumu.go.ke` | HAMU — Head of AMU | Full access; can do everything |
| `daco.water@demo.kisumu.go.ke` | DACO — Water Dept | Scoped to Water; cannot see Health requisitions |

> **No DSK demo user is seeded.** DSK permissions are covered by MSK in demo testing. If you need a departmental storekeeper, create one manually via Admin → Users.

---

## Inventory Module — End-to-End Test Walkthrough

Run through these steps in order. Each step names the login to use and what to verify. By the end, the full transaction chain is proven: **setup → receive stock → requisition → partial issue → store transfer → stock-take with variance approval**.

The numbers after each account name are the **running stock balance** you should see after that step.

### Step 0 — Prerequisites (one-time setup)

Sign in as **`hamu@demo.kisumu.go.ke`**.

1. **Setup → Financial periods**: confirm a financial year exists and has an open period covering today. If not, create one (Setup → Financial periods → New financial year → enter current year start e.g. 2025 → Save). Without this, every posting will fail with "No financial period covers this date".

2. **Setup → Number series**: confirm `GRN`, `REQ`, `ISS`, `STO`, `STK` series exist. If this is a fresh seed they are already there. The series codes drive the document numbers (GRN/MAINSTORE/2526/000001 etc.).

3. **Registers → Stores**: confirm a store named **Main Store** (code `MAINSTORE`) exists. If not, create it: type = Main, no department. Create a second store: code `HEALTHSTORE`, name `Health Department Store`, type = Departmental, department = Health.

---

### Step 1 — Create the item catalogue

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Registers → Stock items**.

1. Click **New category** → name `Stationery` → Save.
2. Click **New item** → name `A4 Paper`, category = Stationery, unit = Reams → Save.
3. On the item detail page, click **Add variant** → name `Double A 80gsm 500 sheets`, code `PEN-DA80` → Save.
4. Click **Add variant** again → name `Burroughs 70gsm 500 sheets`, code `PEN-BU70` → Save.

Now create a capitalisable item:

5. Click **New item** → name `Laptop`, category = IT Consumables (create if needed), unit = Pieces → Save.
6. Add variant → name `HP EliteBook 840 G9 i5`, code `LAPTOP-HP840`, capitalisation flag = **Yes**, threshold = `85000` → Save.

**Verify:** The item list shows Stationery → A4 Paper with 2 variants. The Laptop variant shows capitalisation_flag = true.

**Access check:** Log in as `ia@demo.kisumu.go.ke` — you should see the item list (read-only). The "New item" button does **not** appear. Log in as `daco.health@demo.kisumu.go.ke` — same: list visible, no create button.

---

### Step 2 — Receive stock on a GRN

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Registers → Goods Received Notes → New GRN**.

1. Store = Main Store, Supplier = `Bidco Office Supplies Ltd`, LPO ref = `LPO/2526/0042`, Delivery note = `DN-7891` → Create.
2. On the GRN detail page, click **Add item**:
   - Variant = `Double A 80gsm 500 sheets`, Qty = `100`, Unit cost = `450` → Add.
3. Add another line:
   - Variant = `Burroughs 70gsm 500 sheets`, Qty = `50`, Unit cost = `380` → Add.
4. Add a laptop line:
   - Variant = `HP EliteBook 840 G9 i5`, Qty = `2`, Unit cost = `87500` → Add.
5. Click **Submit variances** → confirm. GRN state changes to `submitted`.

**Balances so far:** no stock yet — GRN is pending DACO approval.

---

### Step 3 — DACO approves the GRN

Sign in as **`daco.health@demo.kisumu.go.ke`**.

Go to **Approvals** in the top nav. The GRN from Step 2 appears in the queue.

1. Open it → review the lines → click **Approve**.

> The workflow engine posts the GRN: stock balances update, moving average cost (MAC) is set, and two draft asset registrations are created (one per laptop).

**Verify (still as DACO or switch back to MSK):**

Go to **Registers → Stores → Main Store → Stock** (or check the item detail page):

| Variant | Qty | MAC unit cost | Total value |
|---|---|---|---|
| Double A 80gsm | 100 reams | KES 450.00 | KES 45,000.00 |
| Burroughs 70gsm | 50 reams | KES 380.00 | KES 19,000.00 |
| HP EliteBook 840 G9 i5 | 2 | KES 87,500.00 | KES 175,000.00 |

Go to **Registers → Registrations** — confirm 2 draft REG transactions exist for the laptops, pre-filled with unit cost KES 87,500.

**MAC double-check (do a second GRN):**

Sign back in as **`msk@demo.kisumu.go.ke`**, create a second GRN:
- Same store, Variant = `Double A 80gsm`, Qty = `50`, Unit cost = `500`.
- Submit → DACO approves.

After posting: Qty = 150, MAC = (45,000 + 25,000) ÷ 150 = **KES 466.67**.

---

### Step 4 — Raise a requisition

Sign in as **`daso.health@demo.kisumu.go.ke`** (Health Asset Officer).

Go to **Registers → Requisitions & Issues → New requisition**.

1. Store = Main Store, Department = Health, Purpose = `Monthly stationery replenishment`, Required by = (pick a date one week from today) → Create.
2. Add line: Variant = `Double A 80gsm`, Qty requested = `30` → Add.
3. Add line: Variant = `Burroughs 70gsm`, Qty requested = `20` → Add.
4. Click **Submit** → state changes to `submitted`.

**Access check:** Log in as `msk@demo.kisumu.go.ke` — you can see the requisition but cannot approve it yet (approval button is for the requisition approver role). The MSK approves via the Approvals queue.

---

### Step 5 — Approve and partially issue the requisition

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Approvals** — the requisition appears. Click **Approve** → state changes to `open`.

Now issue stock — but only partially:

1. Open the requisition (Registers → Requisitions → open it).
2. Click **Issue stock**.
3. For `Double A 80gsm`: enter qty = `20` (not the full 30 — partial issue).
4. For `Burroughs 70gsm`: enter qty = `20` (full amount).
5. Click **Issue** → ISS note is created and posted immediately.

**Verify:**
- Requisition state = `partial` (not all lines fully fulfilled).
- Main Store A4 Double A balance = 150 − 20 = **130 reams**.
- Main Store Burroughs balance = 50 − 20 = **30 reams**.
- Issue value for Double A = 20 × KES 466.67 = **KES 9,333.40**.

**Issue the remaining qty:**

1. Click **Issue stock** again on the same requisition.
2. `Double A 80gsm`: enter qty = `10` (the remaining 10).
3. Click **Issue**.

**Verify:**
- Requisition state changes to `fulfilled` (all lines now fully issued).
- Main Store A4 Double A balance = 130 − 10 = **120 reams**.
- Requisition detail shows 2 ISS notes totalling 30 reams.

**Partial issue access check:** Log in as `ia@demo.kisumu.go.ke` — Requisitions page is visible (read-only). The Issue stock button does not appear.

---

### Step 6 — Store transfer

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Registers → Store Transfers → New transfer**.

1. From = Main Store, To = Health Department Store, Reason = `Monthly health replenishment` → Create.
2. Add item: Variant = `Burroughs 70gsm`, Qty = `15` → Add.
3. Click **Post transfer** → confirm.

**Verify:**
- Main Store Burroughs 70gsm: 30 − 15 = **15 reams**.
- Health Department Store Burroughs 70gsm: **15 reams** (new balance; MAC = KES 380.00 carried over from source).

**What you cannot do:** Try to post a transfer of 50 reams when only 15 are available — the system returns an error "Insufficient stock in source store".

---

### Step 7 — Stock-take

Sign in as **`msk@demo.kisumu.go.ke`**.

Go to **Registers → Stock-take → New stock-take**.

1. Store = Main Store, Count date = today → Open stock-take.

The count sheet opens showing all variants with their **system quantities** (the snapshot taken at the moment you opened the stock-take):

| Variant | System qty |
|---|---|
| Double A 80gsm | 120 |
| Burroughs 70gsm | 15 |
| HP EliteBook 840 G9 i5 | 2 |

2. Enter counted quantities:
   - `Double A 80gsm`: type `115` (counted 5 short — represents a physical loss).
   - `Burroughs 70gsm`: type `15` (matches — no variance).
   - `HP EliteBook 840 G9 i5`: type `2` (matches — no variance).
3. Click outside the field — it auto-saves. The variance column shows `−5` in red for A4 paper.
4. Click **Submit variances** → confirm. State changes to `submitted`.

**Variance approval:**

Sign in as **`facc@demo.kisumu.go.ke`** (Finance Accountant).

Go to **Approvals** — the stock-take variance appears. Click **Approve**.

**Verify after approval:**
- Stock-take state = `posted`.
- Main Store Double A 80gsm balance = **115 reams** (adjusted down by 5).
- An ADJ entry appears in the stock ledger: qty = −5, value = −5 × KES 466.67 = **−KES 2,333.35**.

---

### Step 8 — Read-only access verification

Sign in as **`ia@demo.kisumu.go.ke`** (Internal Audit).

Confirm all of these:
- Sidebar shows: Stock items, Stores, Goods Received Notes, Requisitions & Issues, Store Transfers, Stock-take — all visible.
- Open any page — data loads.
- No "New GRN", "New requisition", "Issue stock", "Post transfer", "Open stock-take" buttons appear anywhere.
- Approvals page — empty (IA has no approval actions in inventory).

Sign in as **`daco.water@demo.kisumu.go.ke`** (DACO, Water dept).

- Approvals queue shows only Water department documents (not Health requisitions).
- Can approve GRNs (not scoped to department — GRNs are county-wide).

---

### Step 9 — Reports: filter by period

Sign in as **`ia@demo.kisumu.go.ke`** or any role with `reporting.report.view`.

1. Go to **Reports** → select **Goods Received Notes** dataset.
2. Click **Filter** → Column = `Date received` → Condition = `between periods`.
3. From financial year → pick current FY. From period → pick Period 1 (July).
4. To financial year → same FY. To period → pick the current month.
5. Click **Add filter** → the GRN list filters to only show GRNs received in that period range.
6. Click **Export → Excel** → verify the file downloads with the correct rows.

---

### Full transaction chain summary

```
SETUP (HAMU)
  → Create FY + number series + stores

ITEM MASTER (MSK)
  → Category → Item → Variants (including capitalisable laptop)

GRN — RECEIVE STOCK (MSK submits → DACO approves)
  → Stock balance created at MAC
  → 2 draft asset registrations auto-created for laptops

REQUISITION (DASO raises → MSK approves → MSK issues)
  → Partial issue 1: 20 of 30 A4 reams → state = partial
  → Partial issue 2: 10 of 10 remaining → state = fulfilled
  → Running balance: 120 reams A4 in Main Store

STORE TRANSFER (MSK posts directly)
  → 15 Burroughs reams moved Main Store → Health Store
  → MAC carries over unchanged

STOCK-TAKE (MSK enters counts → FACC approves variance)
  → −5 A4 ream variance
  → ADJ ledger entry written
  → Final balance: 115 reams A4 in Main Store
```

---

## Phase 1 — Inventory & Stores

### 1.1 Item Master
**What:** A catalogue of every stock item the County holds (paper, fuel, medicine, equipment).

The structure has three levels:

```
Category: Stationery
  └── Item: Pens
        ├── Variant: Bic Cristal Blue 1.0mm
        ├── Variant: Bic Cristal Red 1.0mm
        ├── Variant: Staedtler Ballpoint Black
        └── Variant: Pilot G2 Blue 0.7mm

Category: IT Consumables
  └── Item: Laptop
        ├── Variant: HP EliteBook 840 G9 (i5, 8GB, 256GB)
        └── Variant: Dell Latitude 5430 (i7, 16GB, 512GB)

Category: Cleaning Supplies
  └── Item: Disinfectant
        ├── Variant: Dettol 500ml
        └── Variant: JIK 1 Litre
```

- **Category** — groups items (Stationery, Cleaning, Medical Supplies, Fuel, IT Consumables, Furniture etc.)
- **Item** — the generic product e.g. "Pen", "Laptop", "Disinfectant"
- **Variant** — the specific type/brand/spec. Each variant has its own stock balance, moving average cost, reorder level and unit of measure.

**Asset link:** Variants flagged `capitalisation_flag = true` with a `threshold` amount automatically create a draft asset registration in the asset register when received on a GRN (see 1.6).

```
Variant: HP EliteBook 840 G9
  capitalisation_flag = true
  threshold          = KES 50,000
  → receiving 3 units on a GRN creates 3 draft REG transactions in the asset register
```

**Files to create:**
- `backend/src/modules/inventory/migrations/20261201_1000_inventory_init.ts` — schema `inventory`, tables `item_category`, `item`, `item_variant`, `store`
- `backend/src/modules/inventory/inventory.service.ts` — CRUD for categories, items, variants and stores
- `backend/src/modules/inventory/routes.ts` — REST endpoints
- `frontend/app/(app)/registers/inventory/items/page.tsx` — item list with category filter
- `frontend/app/(app)/registers/inventory/items/[id]/page.tsx` — item detail showing all variants and their stock balances per store

**How to test:**
1. Log in as `msk@demo.kisumu.go.ke` (Main Storekeeper)
2. Create category: Stationery
3. Create item: "Pens", category = Stationery
4. Create 3 variants: "Bic Cristal Blue", "Bic Cristal Red", "Staedtler Black" — all unit = Pieces, reorder = 100
5. Create item: "Laptop", category = IT Consumables
6. Create variant: "HP EliteBook 840 G9", unit = Pieces, capitalisation_flag = true, threshold = KES 85,000
7. Confirm all variants appear under their item on the detail page
8. Confirm a DASO from Health cannot create or edit items (read-only for them)
9. Run `npm test` — add unit tests:
   - Creating a variant with a duplicate code returns a validation error
   - Capitalisation flag requires threshold > 0

---

### 1.2 Goods Received Note (GRN)
**What:** Supplier delivers goods → storekeeper creates a GRN → DACO approves → stock balance increases at Moving Average Cost (MAC).

**Files to create:**
- `backend/src/modules/inventory/migrations/20261201_1100_inventory_grn.ts` — tables `grn`, `grn_line`, `stock_ledger`, `stock_balance`
- `backend/src/modules/inventory/grn.service.ts` — draft, submit, post logic; MAC calculation
- `backend/src/contracts/permissions.ts` — add `inventory.grn.create`, `inventory.grn.approve`
- `backend/src/contracts/workflow-defaults.ts` — add GRN route: DSK/MSK → DACO
- `frontend/app/(app)/registers/inventory/grn/page.tsx`
- `frontend/app/(app)/registers/inventory/grn/[id]/page.tsx`

**How to test:**
1. Log in as `msk@demo.kisumu.go.ke`
2. Create GRN: 100 reams of A4 paper, unit cost KES 450
3. Submit → log in as `daco.health@...` → Approve
4. Check stock balance = 100 reams, unit cost = KES 450.00, total value = KES 45,000.00
5. Create a second GRN: 50 reams at KES 500
6. After approval, stock balance = 150, MAC = (45,000 + 25,000) ÷ 150 = **KES 466.67**
7. Run `npm test` — add test: MAC recalculates correctly on second receipt

---

### 1.3 Requisition & Issue (REQ / ISS)
**What:** Department requests items from store. Storekeeper issues against an approved requisition. Stock decreases at MAC.

**Files to create:**
- `backend/src/modules/inventory/migrations/20261201_1200_inventory_req.ts` — tables `requisition`, `requisition_line`, `issue`, `issue_line`
- `backend/src/modules/inventory/requisition.service.ts`
- `backend/src/contracts/permissions.ts` — add `inventory.requisition.create`, `inventory.issue.post`
- `frontend/app/(app)/registers/inventory/requisitions/page.tsx`
- `frontend/app/(app)/registers/inventory/issues/page.tsx`

**How to test:**
1. Log in as `daso.health@...` → raise REQ for 20 reams of A4 paper
2. Log in as `daco.health@...` → approve REQ
3. Log in as `msk@...` → create ISS against the REQ → post
4. Stock balance drops from 150 to 130 reams
5. Issue value = 20 × KES 466.67 = KES 9,333.40
6. Run `npm test` — test: issuing more than available stock is blocked

---

### 1.4 Store Transfers (TRO / TRI)
**What:** Move stock from Main Store to a departmental store or between stores.

**Files to create:**
- `backend/src/modules/inventory/migrations/20261201_1300_inventory_transfer.ts`
- `backend/src/modules/inventory/transfer.service.ts`
- `frontend/app/(app)/registers/inventory/transfers/page.tsx`

**How to test:**
1. Transfer 30 reams from Main Store to Health Store
2. Main Store balance drops by 30; Health Store balance increases by 30
3. MAC carries over unchanged to the receiving store

---

### 1.5 Stock-take
**What:** Physical count of all items in a store. Variance between counted and system quantity is approved by FACC then written off or adjusted.

**Files to create:**
- `backend/src/modules/inventory/migrations/20261201_1400_inventory_stocktake.ts` — tables `stock_take`, `stock_take_line`
- `backend/src/modules/inventory/stocktake.service.ts`
- `frontend/app/(app)/registers/inventory/stock-take/page.tsx`

**How to test:**
1. Log in as `msk@...` → open a stock-take for Main Store
2. Count A4 paper as 125 (system shows 130) → variance = -5 reams
3. Submit → log in as `facc@...` → approve variance write-off
4. Stock balance updates to 125
5. Run `npm test` — test: a storekeeper cannot approve their own stock-take

---

### 1.6 Auto-create Asset from GRN
**What:** When a GRN line is for an item above the capitalisation threshold, posting the GRN automatically creates a draft REG transaction in the assets module.

**Files to create:**
- Logic inside `grn.service.ts` post function — call `assets.createDraftRegistration()`

**How to test:**
1. Create an item: "HP Laptop", capitalisation flag = YES, threshold = KES 50,000
2. Create GRN: 2 laptops at KES 85,000 each
3. After GRN approval, go to Registers → Registrations
4. Confirm 2 draft REG transactions exist, one per laptop, pre-filled from the GRN

---

## Phase 2 — Work In Progress (Projects)

### 2.1 WIP Project Record
**What:** Tracks cost of assets being built (roads, buildings, boreholes) until they are ready and capitalised.

**Files to create:**
- `backend/src/modules/projects/migrations/20261208_1000_projects_init.ts` — schema `projects`, table `wip_project`
- `backend/src/modules/projects/projects.service.ts`
- `backend/src/modules/projects/routes.ts`
- `frontend/app/(app)/registers/projects/page.tsx`
- `frontend/app/(app)/registers/projects/[id]/page.tsx`

**How to test:**
1. Log in as `daso.health@...` → create WIP project: "Kombewa Health Centre", budget KES 10M, contractor "ABC Ltd"
2. Submit → DACO approves → AMU validates
3. Project appears in WIP register with status = Ongoing, WIP balance = 0

---

### 2.2 Cost Postings (WCO)
**What:** Contractor submits interim certificate → DACO approves → WIP balance increases.

**Files to create:**
- `backend/src/modules/projects/migrations/20261208_1100_projects_costs.ts` — table `wip_cost`
- Logic in `projects.service.ts`

**How to test:**
1. Post 3 certificates: KES 3M, KES 4M, KES 2M
2. WIP balance = KES 9M
3. Financial progress = 9M ÷ 10M = 90%
4. Run `npm test` — test: WIP balance = sum of all posted cost lines

---

### 2.3 Capitalisation (CAP)
**What:** Building is complete → AMUO capitalises WIP → one or more new assets created in the asset register → depreciation starts.

**Files to create:**
- Logic calls Dev B's asset registration service

**How to test:**
1. Log in as `amuo@...` → capitalise Kombewa Health Centre
2. Assign KES 8.5M to BLDG asset, KES 0.5M to PM (generator)
3. Two new assets appear in asset register: BLDG and PM
4. WIP balance = 0, project status = Capitalised
5. Run `npm test` — test: capitalisation amount cannot exceed WIP balance

---

### 2.4 Progress Updates & Alerts
**What:** DASO updates physical % complete. System flags when financial progress is ahead of physical progress by more than 15 points or project is idle for 90 days.

**How to test:**
1. Post costs of 60% of budget but set physical progress to 30%
2. Confirm alert appears: "Progress gap 30 points — review required"
3. Set last update date to 91 days ago → confirm idle alert fires

---

## Phase 3 — Financial Registers

### 3.1 Imprest
**What:** Cash advance to staff for official use. Must be surrendered within a set period. Blocks new imprest and exit clearance while outstanding.

**Files to create:**
- `backend/src/modules/finance_registers/migrations/20261215_1000_imprest.ts`
- `backend/src/modules/finance_registers/imprest.service.ts`
- `frontend/app/(app)/registers/finance/imprest/page.tsx`

**How to test:**
1. Log in as `facc@...` → issue imprest KES 50,000 to a staff member, due in 14 days
2. Try to issue a second imprest to the same staff → system blocks it
3. Record surrender: KES 42,000 receipts + KES 8,000 cash → balance = 0 → clearance released
4. Set surrender date to past due → confirm overdue alert fires
5. Run `npm test` — test: balance = issued amount − surrendered amount

---

### 3.2 Accounts Payable
**What:** Invoices the County owes to suppliers. Tracks due dates and ageing.

**Files to create:**
- `backend/src/modules/finance_registers/migrations/20261215_1100_payables.ts`
- `backend/src/modules/finance_registers/payables.service.ts`
- `frontend/app/(app)/registers/finance/payables/page.tsx`

**How to test:**
1. Create invoice: supplier "XYZ Ltd", KES 200,000, due in 30 days
2. After 35 days → shows in 31–60 days overdue bucket
3. Record payment KES 200,000 → balance = 0, invoice closed
4. Export to Excel → confirm Treasury column order matches

---

### 3.3 Accounts Receivable
**What:** Money owed to the County. Tracks invoices issued and receipts.

**How to test:** Same pattern as payables — create invoice, record receipt, check ageing, export.

---

### 3.4 Cash Register
**What:** Petty cash floats. Balance = float issued − payments − counted variance.

**How to test:**
1. Issue float KES 10,000
2. Record 3 payments: KES 2,000, KES 1,500, KES 3,000
3. Balance = KES 3,500
4. Record cash count KES 3,400 → variance KES 100 → approve write-off

---

### 3.5 Bank Register
**What:** Bank accounts with monthly statement balances and reconciliation.

**How to test:**
1. Create bank account: Equity Bank, account 0012345678
2. Enter statement balance KES 5,200,000
3. System shows reconciliation difference vs register balance

---

### 3.6 Investments
**What:** Fixed deposits, treasury bills. Tracks maturity and expected interest.

**How to test:**
1. Create: KES 2M fixed deposit, 91 days, rate 12%
2. Expected interest = 2,000,000 × 12% × 91 ÷ 365 = KES 59,836.olean
3. Set maturity date to 7 days from now → confirm maturity alert

---

### 3.7 Loans Receivable
**What:** Money the County has lent to other entities. Tracks repayments and outstanding balance.

**How to test:**
1. Create loan: KES 500,000 lent, rate 10%, 12 months
2. Record 3 monthly repayments of KES 45,000
3. Outstanding = 500,000 − (3 × 45,000) = KES 365,000
4. Confirm overdue alert fires when instalment date passes unpaid

---

### 3.8 Loans Payable
**What:** Borrowings by the County. Tracks repayments to lenders.

**How to test:** Same pattern as loans receivable but from the County's side.

---

### 3.9 Pensions Payable
**What:** Monthly pension payments to retired staff.

**How to test:**
1. Create pension record: staff retired, eligible, annual pay KES 480,000
2. Confirm system computes monthly pension from formula
3. Record 3 monthly payments
4. Outstanding = total due − total paid

---

### 3.10 Contingent Liabilities
**What:** Possible future payments (e.g. a court case the County may lose).

**How to test:**
1. Create: estimated KES 1M, expected payment date 6 months away
2. When date passes → confirm alert fires
3. "Crystallise" → moves to accounts payable

---

### 3.11 Accruals & Provisions
**What:** Expenses incurred but not yet invoiced or paid.

**How to test:**
1. Raise accrual: KES 80,000 electricity, due end of month
2. After due date → shows overdue
3. Utilise: invoice arrives → links to payable → accrual closed

---

## Phase 4 — Legal Registers

### 4.1 Leases
**What:** Land or buildings the County leases in or out. Tracks payment schedule and present value.

**Files to create:**
- `backend/src/modules/legal_registers/migrations/20261222_1000_leases.ts`
- `backend/src/modules/legal_registers/leases.service.ts`
- `frontend/app/(app)/registers/legal/leases/page.tsx`

**How to test:**
1. Create lease: office space, KES 120,000/month, 3 years, rate 10%
2. System generates full payment schedule (36 rows)
3. Confirm PV of payments is calculated correctly
4. Set expiry to 30 days from now → confirm expiry alert fires

---

### 4.2 Guarantees & Indemnities
**What:** Financial guarantees the County has given on behalf of others.

**How to test:**
1. Create guarantee: KES 500,000, expiry 1 year
2. Record interest accrual each month
3. Current amount increases
4. Set expiry to 90 days → confirm alert fires

---

### 4.3 Litigation
**What:** Court cases the County is party to. Tracks hearings, costs and status.

**How to test:**
1. Create case: "Omondi vs County", claim KES 2M, next hearing in 14 days
2. Confirm hearing reminder fires 7 days before
3. Record hearing → update status → record legal costs KES 50,000
4. Confirm total costs to date = KES 50,000

---

### 4.4 Losses Register (stock side)
**What:** Stock items lost, damaged or expired. Links to the inventory module.

**How to test:**
1. Record loss: 10 reams of A4 paper, reason = water damage
2. Loss value = 10 × MAC = 10 × KES 466.67 = KES 4,666.70
3. Stock balance decreases by 10
4. Submit → FACC with losses delegation approves

---

## Phase 5 — Treasury Templates & Quarterly Pack

### 5.1 Excel Treasury Templates
**What:** Every register exported in the exact column order and layout of the County's Excel workbook, including the "Prepared by / Checked by / Authorized by" block.

**Files to create:**
- `backend/src/modules/reporting/templates/` — one template config per register
- Extend `backend/src/modules/reporting/exports.ts` to support template-based export

**How to test:**
1. Export Imprest register as Excel
2. Open in Excel — compare column by column against the County's master workbook
3. Confirm "Prepared by / Checked by / Authorized by" block appears at the bottom
4. Confirm computed columns (balance, days outstanding) are values not formulas

---

### 5.2 Quarterly Treasury Pack
**What:** One ZIP file containing all registers (Excel + PDF) for all departments, plus a reconciliation sheet and a certification page. Generated by HAMU, locked and numbered.

**How to test:**
1. Log in as `hamu@...` → generate Q1 Treasury pack
2. Download ZIP → open → confirm all register files are present
3. Confirm certification page shows department, period, HAMU name and date
4. Confirm the pack is locked (cannot be regenerated with the same number)
5. Confirm a DASO cannot generate the county-wide pack (scope check)

---

## Running All Tests

```bash
# Backend tests
npm test

# TypeScript check
npm run typecheck

# Lint
npm run lint

# Everything CI runs
npm run check
```

Each section above has specific test cases. Add them to `backend/tests/` as you complete each module. Follow the pattern in `backend/tests/workflow.test.ts` and `backend/tests/imports.test.ts`.

---

## Work Order Summary

| # | Item | Depends on |
|---|---|---|
| 1.1 | Item master | Nothing |
| 1.2 | GRN + MAC | 1.1 |
| 1.3 | REQ + ISS | 1.2 |
| 1.4 | Store transfers | 1.2 |
| 1.5 | Stock-take | 1.2 |
| 1.6 | Auto-create asset from GRN | 1.2 + Dev B REG |
| 2.1 | WIP project record | Nothing |
| 2.2 | Cost postings | 2.1 |
| 2.3 | Capitalisation | 2.2 + Dev B REG |
| 2.4 | Progress alerts | 2.2 |
| 3.1 | Imprest | Nothing |
| 3.2–3.11 | Other financial registers | Nothing (each independent) |
| 4.1–4.4 | Legal registers | Nothing (each independent) |
| 5.1 | Treasury templates | All registers done |
| 5.2 | Quarterly pack | 5.1 |
