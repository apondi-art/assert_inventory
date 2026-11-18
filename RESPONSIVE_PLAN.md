# Responsiveness Plan — KatIMS Dashboard

## Principles

- **Mobile-first.** Start from the smallest viewport and layer up.
- **Breakpoints:** `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
- **Tables → Cards on mobile.** Any table with more than 3–4 columns gets a card-list fallback below `md`.
- **Grids collapse.** Multi-column grids go to 1 col on mobile unless the content is naturally compact (e.g. KPI cards).
- **No horizontal scroll.** Pages should never overflow the viewport width.
- **Touch-friendly.** Interactive targets (buttons, links, dropdowns) min 44px tall on mobile.

---

## Shared Infrastructure (do first)

These apply globally and unblock all page work.

| Item | What to do |
|---|---|
| **Dashboard layout** | Verify the sidebar overlay closes on nav on mobile; ensure `main` content doesn't overflow with long words/URLs |
| **KPI card grid** | Standardise to `grid-cols-2 lg:grid-cols-4` (already close) — confirm spacing is consistent across all pages |
| **Table wrapper utility** | Add a shared `<ResponsiveTable>` wrapper or a `.table-scroll` CSS class (`overflow-x-auto w-full`) used everywhere |
| **Filter bars** | Wrap filter controls in `flex flex-wrap gap-2` so they stack naturally; full-width inputs on mobile |
| **Dialog / modal width** | Cap at `max-w-lg w-full mx-4` on mobile so modals don't overflow |
| **Export / action button groups** | Stack or collapse into a single dropdown on `sm` screens |

---

## Admin Pages

### 1. Admin Homepage (`/dashboard/admin`)

| Element | Current | Fix |
|---|---|---|
| KPI cards grid | `grid-cols-2 lg:grid-cols-4` | Already good — verify gap and card min-height on 320px |
| Alert banner | Full-width text | Ensure text wraps and pulse dot stays aligned on narrow screens |
| Two-column middle section (Pipeline + Delayed list) | `grid-cols-2` | Change to `grid-cols-1 lg:grid-cols-2` |
| Project Pipeline bars | Fixed widths | Use `w-full` flex bars, ensure label text truncates with `truncate` |
| Quick Actions grid | `grid-cols-2 sm:grid-cols-4` | Already close — confirm icon + text stack correctly at 320px |
| PaymentActionsWidget | Unknown | Audit separately — ensure it doesn't overflow |

---

### 2. Projects (`/dashboard/admin/projects`)

| Element | Current | Fix |
|---|---|---|
| Header action buttons | Inline row | Wrap in `flex flex-wrap gap-2`; on `sm` collapse PDF/Excel/CSV into an "Export" dropdown |
| KPI cards | Row of 3 | `grid-cols-1 sm:grid-cols-3` |
| Pending Cancellations KPI | Separate card | Stack below KPIs on mobile |
| ProjectTable | Full-width table | Add card-list fallback for `< md`: each row becomes a card showing project number, title, status badge, end date, and an Actions menu |

**ProjectTable mobile card layout:**
```
┌─────────────────────────────────┐
│ PRJ-001  [In Progress badge]    │
│ Project Title                   │
│ Dept • Manager                  │
│ End: 12 Mar 2026                │
│                    [View →]     │
└─────────────────────────────────┘
```

---

### 3. Project Detail (`/dashboard/admin/projects/[id]`)

Rendered by shared `ProjectDetail` component — covered under **Shared Components** section below.

---

### 4. Requisitions (`/dashboard/admin/requisitions`)

| Element | Current | Fix |
|---|---|---|
| KPI cards | Row of 3 | `grid-cols-1 sm:grid-cols-3` |
| RequisitionTable | Full table | Card-list fallback `< md`: show requisition number, description (truncated), status badge, department, and action buttons |
| ApproveModal / RequisitionForm | Dialog | Ensure `max-w-lg w-full mx-4`; stacked form fields on mobile |

**RequisitionTable mobile card layout:**
```
┌─────────────────────────────────┐
│ REQ-042  [Pending badge]        │
│ "Office chairs and desks..."    │
│ Finance Dept                    │
│ 10 Mar 2026                     │
│              [View] [Approve]   │
└─────────────────────────────────┘
```

---

### 5. Complaints (`/dashboard/admin/complaints`)

| Element | Current | Fix |
|---|---|---|
| Header | Export dropdown + Manage Categories | Wrap in `flex flex-wrap gap-2` |
| Filter bar | 5 dropdowns inline | `flex flex-wrap gap-2`; each dropdown `flex-1 min-w-[140px]` |
| Active filter tags | Inline row | Already wrappable — confirm on mobile |
| Desktop table | Shown `>= md` | Already has mobile card fallback — audit card layout for spacing and readability |
| Mobile cards | Card list | Ensure full-width, comfortable tap targets, status badge prominent |

---

### 6. Complaint Detail (`/dashboard/admin/complaints/[id]`)

Covered under shared `ComplaintDetail` component below.

---

### 7. Reports (`/dashboard/admin/reports`)

| Element | Current | Fix |
|---|---|---|
| Tab bar (3 tabs) | Horizontal | `flex overflow-x-auto` with `shrink-0` tabs; or full-width stacked tabs on `sm` |
| Export buttons per tab | Inline row | Stack to `flex-col sm:flex-row` on mobile |
| Department Summary table | Full table | Card-list fallback `< md` showing dept name, project count, total budget |
| Projects report table | Full table | Card-list fallback `< md` showing project number, status, progress % |
| Payments report table | Full table | Card-list fallback `< md` showing project name, total paid, balance |
| Timeline progress bars | Horizontal bars | Already percentage-based — verify they don't overflow |

---

### 8. Monitoring (`/dashboard/admin/monitoring`)

| Element | Current | Fix |
|---|---|---|
| Section headers | Full-width | Fine |
| End-to-End Status table | Uses `md:hidden` / `lg:hidden` for columns | Replace hidden columns with a mobile card layout; show project name, status badges, overdue indicator |
| Delayed Projects table | Multi-column | Card-list `< md`: title, dept, end date, overdue days (red badge) |
| Stalled Requisitions table | Multi-column | Card-list `< md`: req number, dept, waiting days badge |
| Stalled Complaints table | Multi-column | Card-list `< md`: complaint number, dept, waiting days badge |

---

### 9. Departments (`/dashboard/admin/departments`)

| Element | Current | Fix |
|---|---|---|
| Department cards grid | `grid-cols-2 sm:grid-cols-3` | Change to `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` |
| Hover-reveal Edit/Delete | Opacity 0 → 1 on hover | On touch devices, show actions always (no hover state); use a `…` menu button instead |
| Edit/Create dialog | Form with role checkboxes | Stack fields; checkbox grid `grid-cols-2` minimum |

---

### 10. Staff (`/dashboard/admin/staff`)

| Element | Current | Fix |
|---|---|---|
| KPI cards | Row of 3 | `grid-cols-1 sm:grid-cols-3` |
| Filter tabs | Inline 3 tabs | Full-width, equal-size tabs on mobile |
| Staff table | Multi-column with hover actions | Card-list `< md`: avatar initials + name/email, dept, roles badges, action buttons row |
| Pending Invitations table | Multi-column | Card-list `< md`: email, dept, expires date, Cancel button |
| Transfer / Invite / Edit dialogs | Multi-field | Stack all fields vertically; checkbox grids `grid-cols-2` |

**Staff table mobile card layout:**
```
┌─────────────────────────────────┐
│ [JD]  John Doe                  │
│       john@example.com          │
│ Finance Dept • Officer          │
│ [FINANCE_CONTROLLER] [+1]       │
│ [Active]      [Edit] [Transfer] │
└─────────────────────────────────┘
```

---

### 11. Assets (`/dashboard/admin/assets`)

| Element | Current | Fix |
|---|---|---|
| Header card with export buttons | Inline | Wrap export buttons `flex flex-wrap gap-2` |
| 5 KPI cards | `grid-cols-2 md:grid-cols-5` | `grid-cols-2 lg:grid-cols-5` (3-col interim on `md`) |
| TransactionApprovalTable | Full table | Card-list `< md` per transaction |
| Filter bar | 4 filter controls inline | `flex flex-wrap gap-2`; each `flex-1 min-w-[130px]` |
| Asset registry table | Multi-column | Card-list `< md`: asset name + number, category, dept, condition badge, verification dot, Actions |

**Asset table mobile card layout:**
```
┌─────────────────────────────────┐
│ AST-008  "HP Laptop"            │
│ Electronics • IT Dept           │
│ [Good condition]  [● Verified]  │
│ Active                [Manage →]│
└─────────────────────────────────┘
```

---

## Shared Components

### ProjectDetail
- **Tabs bar:** `overflow-x-auto flex` with `shrink-0` tabs; scrollable horizontally on mobile
- **Overview tab:** Two-column info grid → `grid-cols-1 sm:grid-cols-2`
- **Milestones tab:** Cards already good; confirm action buttons don't overflow
- **Payments tab:** Table → card-list `< md`
- **Documents tab:** Table → card-list `< md`
- **Activity tab:** Timeline list — already vertical, should be fine

### ComplaintDetail
- **Header info row:** Stack vertically on mobile
- **Status/category/dept badges row:** `flex flex-wrap gap-2`
- **Action buttons:** Stack on mobile
- **Work log timeline:** Already vertical

### RequisitionTable
- Single mobile card component reused on both admin and user requisitions pages

### AssetDetail
- **Tabs:** Same `overflow-x-auto` treatment
- **Info grid:** `grid-cols-1 sm:grid-cols-2`
- **Transaction history table:** Card-list `< md`

### TransactionApprovalTable
- Card-list `< md` with transaction type badge, asset name, requester, action buttons

---

## User Pages

### User Homepage
- KPI cards: `grid-cols-2` — fine
- Departments list: vertical — fine
- Quick Actions: `grid-cols-2` — fine

### User Projects (`/dashboard/user/projects`)
- Same ProjectTable treatment as admin — reuses the same component, fix carries over
- Header action row: `flex flex-wrap gap-2`

### User Requisitions (`/dashboard/user/requisitions`)
- Same RequisitionTable — fix carries over
- Multiple modals: all need `max-w-lg w-full mx-4`

### User Complaints (`/dashboard/user/complaints`)
- Already card-based — audit spacing and filter row wrapping

### My Department (`/dashboard/user/department`)
- Staff table → card-list `< md`

### User Assets (`/dashboard/user/assets`)
- Custody confirmation grid: `grid-cols-1 sm:grid-cols-2`
- Incoming transfers list: `flex flex-col gap-3`
- Same AssetTable fix carries over

---

## Implementation Order

1. **Shared infrastructure** — table scroll wrapper, modal sizing, filter bar wrapping
2. **Admin Homepage**
3. **Projects** (admin + user share ProjectTable and ProjectDetail)
4. **Requisitions** (admin + user share RequisitionTable and modals)
5. **Staff**
6. **Departments**
7. **Complaints** (admin + user share ComplaintDetail)
8. **Monitoring**
9. **Reports**
10. **Assets** (admin + user share AssetTable, AssetDetail, TransactionApprovalTable)
11. **User-only pages** (Homepage, My Department)

---

## Definition of Done (per page)

- [ ] No horizontal scrollbar at 375px (iPhone SE) viewport width
- [ ] All interactive elements reachable and tappable at 375px
- [ ] Tables either scroll horizontally inside a bounded container OR have a card-list fallback
- [ ] Filter bars wrap cleanly without overlapping
- [ ] Modals/dialogs fit within the viewport with `mx-4` margin
- [ ] Verified at 375px, 768px, and 1280px in browser devtools
