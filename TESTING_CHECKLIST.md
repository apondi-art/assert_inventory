# KatIMS — Demo Walkthrough & User Flow Checklist

> A complete end-to-end story of how the system works, from first setup to reports.
> Follow the steps in order — each section builds on the previous one.

---

## Cast of Characters

| Person | System Role | Staff Roles | What they do |
|---|---|---|---|
| **Alice** | `admin` | — | System administrator. Full access to everything. |
| **Bob** | `officer` | `INITIATOR`, `REVIEWER` | Procurement officer in the Finance Dept. Creates and reviews requisitions. |
| **Carol** | `dept_head` | `dept_head`, `APPROVER` | Head of Finance Department. Approves requisitions. |
| **David** | `officer` | `FINANCE_CONTROLLER` | Finance controller. Processes financial sign-offs. |
| **Eve** | `officer` | `IMPLEMENTATION_OFFICER` | Implementation officer. Assigned to project milestones. |

---

## Act 1 — System Setup (Alice the Admin)

### 1.1 — Log in as Admin

- [ ] Navigate to `/login`
- [ ] Log in with the admin credentials configured in `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`)
- [ ] You are redirected to the **Admin Dashboard** at `/dashboard/admin`
- [ ] The dashboard shows **6 KPI cards**: Total Projects, Delayed, Completed, Total Requisitions, Pending Approvals, Payments Pending
- [ ] The sidebar shows: Dashboard, Requisitions, Projects, Reports, Monitoring, Departments, Staff, Invite Dept Head

---

### 1.2 — Create the Finance Department

- [ ] Click **Departments** in the sidebar → `/dashboard/admin/departments`
- [ ] Click **New Department**
- [ ] Fill in:
  - Name: `Finance Department`
  - Description: `Handles all procurement and financial operations`
- [ ] Click **Create** → department appears in the list
- [ ] Repeat to create a second department, e.g. `Public Works Department`

---

### 1.3 — Invite the Department Head (Carol)

> The department head must be invited before regular staff.

- [ ] Click **Invite Dept Head** in the sidebar → `/dashboard/admin/department-head/invite`
- [ ] Fill in:
  - Email: `carol@example.com`
  - Department: `Finance Department`
- [ ] Click **Send Invitation**
- [ ] Carol receives an **email** with a registration link (e.g. `/register?invite=TOKEN&email=carol@example.com`)
- [ ] Open the link (in an incognito window or a different browser) and complete Carol's registration:
  - Full name: `Carol`
  - Password: (must meet strength requirements — uppercase, number, special char)
- [ ] Carol is now registered as role `dept_head` and linked to Finance Department

---

### 1.4 — Invite Regular Staff (Bob, David, Eve)

> Alice can also invite staff. Department heads can invite staff to their own department.

- [ ] In the sidebar, click **Staff** → `/dashboard/admin/staff`
- [ ] Click **Invite Staff**
- [ ] Invite **Bob**:
  - Email: `bob@example.com`
  - Department: `Finance Department`
  - Position: `officer`
  - Roles: select `INITIATOR` and `REVIEWER`
- [ ] Bob receives a registration email → complete his registration
- [ ] Invite **David**:
  - Email: `david@example.com`
  - Department: `Finance Department`
  - Roles: `FINANCE_CONTROLLER`
- [ ] Invite **Eve**:
  - Email: `eve@example.com`
  - Department: `Finance Department`
  - Roles: `IMPLEMENTATION_OFFICER`
- [ ] All three complete registration via their invitation emails
- [ ] Back in **Staff** view, confirm all staff members appear under Finance Department with their correct roles

---

### 1.5 — Verify Notifications

- [ ] After inviting each person, Alice's notification bell (bottom of sidebar) shows **no** new notification (invitations are handled by email only)
- [ ] After Bob registers and creates his first action later, the bell will light up

---

## Act 2 — Raising a Requisition (Bob the Procurement Officer)

### 2.1 — Log in as Bob

- [ ] Log out as Alice → log in as Bob (`bob@example.com`)
- [ ] Bob lands on the **User Dashboard** at `/dashboard/user`
- [ ] The sidebar shows: Dashboard, Requisitions, Projects
- [ ] Bob does **not** see Reports, Monitoring, Departments, or Staff (those are admin/dept-head only)

---

### 2.2 — Create a Requisition

> Any staff member with the `INITIATOR` role can create a requisition.

- [ ] Click **Requisitions** in the sidebar → `/dashboard/user/requisitions`
- [ ] Click **New Requisition**
- [ ] Fill in the form:
  - Department: `Finance Department` (auto-selected from Bob's department)
  - Item Description: `Office Laptops for Procurement Team`
  - Quantity: `5`
  - Unit: `units`
  - Estimated Budget: `350,000`
  - Justification: `Current laptops are over 6 years old and unable to run required software`
- [ ] Click **Submit**
- [ ] Requisition is created with status **Pending** and a unique number (e.g. `REQ-2024-001`)
- [ ] ✉️ **Email + notification sent** to Carol (dept head) and Alice (admin): *"New Requisition Submitted — REQ-2024-001"*
- [ ] Carol and Alice see the red notification badge on their bell icon

---

### 2.3 — Bob's View of the Requisition

- [ ] The new requisition appears in Bob's list with status badge **Pending**
- [ ] Bob can click into it to see all details: description, quantity, budget, justification, status timeline
- [ ] Bob can still **edit** the requisition while it is in `pending` status
- [ ] Bob **cannot** approve or review it (he lacks `APPROVER` role)
- [ ] The **Audit Trail** tab inside the requisition shows the creation event

---

## Act 3 — Requisition Review (Bob again, wearing his REVIEWER hat)

> Bob also has the `REVIEWER` role, so he can review the requisition — though in practice this would be a different person.

### 3.1 — Review the Requisition

- [ ] While still logged in as Bob, open the requisition `REQ-2024-001`
- [ ] Click **Review** → a dialog appears asking for review notes
- [ ] Enter: `Verified quantities and pricing with 3 suppliers. Budget is reasonable.`
- [ ] Click **Confirm Review**
- [ ] Status changes to **Reviewed**
- [ ] ✉️ **Email + notification sent** to Bob (the submitter): *"Requisition Reviewed — REQ-2024-001"*
- [ ] The Audit Trail now shows both the creation and review events

---

## Act 4 — Approval (Carol the Department Head)

### 4.1 — Log in as Carol

- [ ] Log out → log in as Carol
- [ ] Carol lands on the User Dashboard; her sidebar also shows **Reports** and **Monitoring** (dept heads get analytics access)
- [ ] Click **Requisitions** → Carol sees all requisitions for Finance Department
- [ ] The bell icon shows a notification from when Bob submitted the requisition

### 4.2 — Approve the Requisition

- [ ] Open `REQ-2024-001` (status: Reviewed)
- [ ] Click **Approve** → dialog asks for approval notes
- [ ] Enter: `Approved. Proceed to procurement.`
- [ ] Click **Approve**
- [ ] Status changes to **Approved**
- [ ] ✉️ **Email + notification sent** to Bob (submitter): *"Requisition Approved"*
- [ ] Audit trail shows creation → review → approval

> **Alternative path — Rejection:**
> - Carol could instead click **Reject** (only available when status is `reviewed`)
> - A reason is required: e.g. *"Budget exceeds current quarter allocation. Resubmit next quarter."*
> - Status would change to **Rejected** and Bob would be notified
> - A rejected requisition is terminal — it cannot be resubmitted (a new one must be created)

---

## Act 5 — Finance Sign-off (David the Finance Controller)

### 5.1 — Log in as David

- [ ] Log out → log in as David (`david@example.com`)
- [ ] David sees Requisitions in his sidebar
- [ ] Click **Requisitions** → David sees Finance Department requisitions
- [ ] The bell shows a notification from Carol's approval

### 5.2 — Finance Action

- [ ] Open `REQ-2024-001` (status: Approved)
- [ ] Click **Finance Action** → dialog with options: **Accept** or **Reject**, plus a required reason field
- [ ] Select **Accept**, enter reason: `Funds confirmed available in Q3 budget. LPO to be raised.`
- [ ] Click **Confirm**
- [ ] Status changes to **Awarded** — the requisition is now ready for a project to be created against it
- [ ] ✉️ **Email + notification** sent to Bob, Carol, and Alice: *"Requisition accepted by Finance"*
- [ ] Audit trail now shows all 4 stages

> **Note:** If David selects **Reject** instead, status goes back to **Rejected** and the process ends.

---

## Act 6 — Creating a Project (Alice the Admin)

> **Only Admins can create projects.** Projects are the implementation phase of an awarded requisition.

### 6.1 — Log in as Alice

- [ ] Log out → log in as Alice
- [ ] Click **Projects** → `/dashboard/admin/projects`
- [ ] Click **New Project**

### 6.2 — Fill in Project Details

- [ ] In the project form:
  - **Link to Requisition**: search for and select `REQ-2024-001 — Office Laptops for Procurement Team`
  - **Project Title**: `Procurement of 5 Laptops — Finance Dept`
  - **Objectives**: `Equip the procurement team with modern hardware to improve efficiency`
  - **Description**: `Supply and delivery of 5 units of laptops to the Finance Department store`
  - **Supplier Name**: `TechSupply Ltd`
  - **Supplier Contact**: `info@techsupply.co.ke`
  - **Budget**: `350,000`
  - **Tender Reference**: `KATIMS/T/2024/001`
  - **Award Date**: (today's date)
  - **Start Date**: (today)
  - **End Date**: (3 months from today)
  - **Department**: `Finance Department`
  - **Project Manager**: `Alice Admin`
  - **Signed By**: (Alice's name)
  - **Status**: `Planned`
- [ ] Click **Create Project**
- [ ] Project is created with a number (e.g. `PRJ-2024-001`) and status **Planned**
- [ ] The linked requisition `REQ-2024-001` now shows status **Implementation** (auto-updated)

---

## Act 7 — Working Inside a Project

### 7.1 — Project Overview Tab

- [ ] Click into `PRJ-2024-001`
- [ ] The **Overview** tab shows:
  - All project details (title, supplier, budget, dates, manager)
  - Status badge: **Planned**
  - Progress bar: **0%**
  - Linked requisition number (clickable)
  - Risk notes field (empty for now)
- [ ] Alice can click **Edit** to update any field (admins can always edit)
- [ ] The PDF export button downloads a one-page project summary PDF

---

### 7.2 — Documents Tab

- [ ] Click the **Documents** tab
- [ ] Click **Upload Document**
- [ ] Upload the signed contract PDF:
  - Document Type: `Contract`
  - File: (select a PDF file)
- [ ] Document appears with:
  - File name
  - Description: `Project document` (auto-set by system)
  - Document type badge
  - Upload date and uploader name
  - Download link
- [ ] Upload a second document (e.g. LPO):
  - Document Type: `LPO`
- [ ] Each document can be deleted (with confirmation dialog — no browser alerts)

---

### 7.3 — Milestones Tab (Project Execution)

> Milestones are the primary way to track project progress. As milestones are completed, the project's progress percentage updates automatically.

- [ ] Click the **Milestones** tab
- [ ] Click **Add Milestone**
- [ ] Create Milestone 1:
  - Title: `Supplier Agreement Signed`
  - Description: `Ensure contract is signed by both parties`
  - Due Date: (1 week from today)
  - Assigned To: **Eve** (select from dropdown)
  - Optionally attach a document (e.g. draft agreement)
- [ ] Click **Save**
- [ ] ✉️ **Email + notification sent** to Eve: *"Milestone Assigned to You — Supplier Agreement Signed"*
- [ ] Create Milestone 2:
  - Title: `Delivery of Laptops`
  - Due Date: (6 weeks from today)
  - Assigned To: Eve
- [ ] Create Milestone 3:
  - Title: `Handover and Sign-off`
  - Due Date: (8 weeks from today)
  - Assigned To: Eve
- [ ] The project progress bar is still **0%** (no milestones completed yet)

#### Starting a Milestone (Eve)

- [ ] Log out → log in as Eve
- [ ] Click **Projects** → Eve sees `PRJ-2024-001` (her department's project)
- [ ] Open the project → **Milestones** tab
- [ ] On Milestone 1: click **Start**
  - Optionally attach a start document and add a note
- [ ] Milestone status changes to **In Progress**
- [ ] The project status auto-advances from **Planned** → **In Progress**
- [ ] The project progress bar updates to **33%** (1 of 3 milestones in progress)
- [ ] The **Activity Log** on the milestone shows: Created → Assigned → Started

#### Completing a Milestone (Eve)

- [ ] On Milestone 1: click **Complete**
  - Attach a completion document (e.g. signed contract scan)
  - Add notes: `Contract signed by both parties on 15th Jan`
- [ ] Milestone status changes to **Completed**
- [ ] ✉️ **Email + notification sent** to Alice and Carol: *"Milestone Completed — Supplier Agreement Signed"*
- [ ] Project progress updates to **33%** (1 of 3 milestones fully done)
- [ ] Repeat: start and complete Milestone 2 (Delivery of Laptops) → progress goes to **67%**

---

### 7.4 — Payments Tab

> Payments track disbursements against the project budget. Only admins can record payments.

- [ ] Log back in as Alice
- [ ] Open `PRJ-2024-001` → **Payments** tab
- [ ] Current budget summary: KES 350,000 budget, KES 0 paid, KES 0 pending

#### Recording a Payment

- [ ] Click **Record Payment**
- [ ] Fill in:
  - Payment Type: `Advance`
  - Description: `Initial advance payment to supplier`
  - Amount: `105,000`
  - Authorized By: **Carol** (select from user list)
  - Payment Date: (today)
  - Payment Method: `Bank Transfer`
  - Link to Milestone: `Supplier Agreement Signed` (optional)
- [ ] Click **Save**
- [ ] ✉️ **Email + notification sent** to Carol: *"Payment Authorization Required — Payment PAY-2024-001 of KES 105,000"*
- [ ] Payment appears with status **Pending**

#### Marking a Payment as Paid

- [ ] On the payment row, click **Mark as Paid**
- [ ] Confirm payment date and method
- [ ] Payment status changes to **Paid**
- [ ] ✉️ **Email + notification sent** to Alice and Carol: *"Payment Disbursed — KES 105,000"*
- [ ] Budget summary updates: KES 105,000 paid, KES 245,000 remaining

#### Cancelling a Payment

- [ ] Record a second payment, then click **Cancel** on it
- [ ] A confirmation dialog appears — click **Confirm Cancel**
- [ ] Payment status changes to **Cancelled**
- [ ] ✉️ **Notification sent** to admins: *"Payment Cancelled"*
- [ ] Budget summary updates accordingly

---

### 7.5 — Reports Tab (Site Reports)

> Project reports are field observations, site visits, and progress reports. Any staff can write them.

- [ ] Click the **Reports** tab
- [ ] Click **New Report**
- [ ] Fill in:
  - Report Type: `Site Visit`
  - Title: `Initial Site Inspection — Finance Office`
  - Date: (today)
  - Content: `Visited the Finance Department storage room. Space confirmed adequate for 5 laptops. IT team present and briefed on delivery process.`
- [ ] Click **Save**
- [ ] Report appears in the list with type badge, date, and author
- [ ] Reports can be **edited** (edit history is preserved) and **deleted** (with confirmation)

---

### 7.6 — Notes Tab (Risk & Observations)

> Notes capture risks, challenges, and observations. All staff can add notes.

- [ ] Click the **Notes** tab
- [ ] Click **Add Note**
- [ ] Fill in:
  - Note Type: `Risk`
  - Content: `Supplier has noted possible 2-week delay due to import clearance. Monitoring closely.`
- [ ] Click **Save**
- [ ] Note appears with a **Risk** badge, author name, and timestamp
- [ ] Add a second note:
  - Type: `Observation`
  - Content: `IT team has confirmed they will handle configuration of laptops on delivery.`
- [ ] The **Overview** tab now shows the latest risk note highlighted in amber
- [ ] Notes can be edited (edit history saved) and deleted (with confirmation)

---

### 7.7 — Changing Project Status

> Project statuses follow a defined flow. Only specific transitions are allowed.

**Valid transitions:**
- `Planned` → `In Progress`, `Cancelled`
- `In Progress` → `Delayed`, `Completed`, `Terminated`
- `Delayed` → `In Progress`, `Completed`, `Terminated`
- `Completed`, `Cancelled`, `Terminated` → (terminal — no further changes)

#### Mark Project as Delayed

- [ ] In the project Overview, click **Change Status** → select **Delayed**
- [ ] Confirm the action
- [ ] Status badge updates to **Delayed** (amber)
- [ ] ✉️ **Email + notification** sent to Alice and Carol: *"Project Delayed — PRJ-2024-001"*
- [ ] The Admin Dashboard **Delayed Projects** table now includes this project

#### Mark Project as Completed

- [ ] First complete the remaining Milestone 3 (Handover and Sign-off) as Eve
- [ ] Progress bar reaches **100%**
- [ ] Back as Alice, click **Change Status** → select **Completed** (or use the **Mark Complete** button)
- [ ] Status changes to **Completed**, completion date is recorded
- [ ] ✉️ **Email + notification** sent to Alice and Carol: *"Project Completed — PRJ-2024-001"*

#### Cancel or Terminate a Project (with Closure Reason)

> If you need to demonstrate cancellation instead — start a fresh project first.

- [ ] On a `Planned` or `In Progress` project, click **Change Status** → select **Cancel** or **Terminate**
- [ ] A **Closure Dialog** appears requiring:
  - A written reason (required): e.g. `Supplier failed to deliver within contract period. Contract terminated.`
  - Optional supporting document upload (e.g. termination letter PDF)
- [ ] Click **Confirm**
- [ ] Status changes to **Cancelled** / **Terminated** (red badge)
- [ ] The Overview tab shows a red closure reason box with the entered text
- [ ] ✉️ **Email + notification** sent to Alice and Carol
- [ ] Uploaded closure document appears in Documents tab with description `Closure documentation`

---

### 7.8 — Project Locking

> Completed, cancelled, and terminated projects are **locked** for non-admin users.

- [ ] Log out → log in as Bob or Eve
- [ ] Navigate to a **Completed** or **Cancelled** project
- [ ] The edit form shows an **amber locked banner**: *"This project is locked and cannot be edited. Contact an admin to make changes."*
- [ ] Attempting to save changes via the API returns **403 Forbidden**
- [ ] Log back in as Alice (admin) → no banner appears → edits succeed normally

---

### 7.9 — Department Scoping (Data Visibility)

- [ ] Log in as Bob (Finance Department)
- [ ] Click **Projects** → Bob only sees projects belonging to **Finance Department**
- [ ] Projects from `Public Works Department` are not visible to Bob
- [ ] Log in as Alice → all projects from all departments are visible

---

## Act 8 — Staff Management

### 8.1 — Updating Staff Roles

- [ ] Log in as Alice → go to **Staff**
- [ ] Find Eve's record → click **Edit**
- [ ] Add the role `REVIEWER` to Eve's existing roles
- [ ] Click **Save**
- [ ] ✉️ **Email + notification sent** to Eve: *"Your Roles Have Been Updated — Current roles: IMPLEMENTATION_OFFICER, REVIEWER"*

### 8.2 — Removing Staff

- [ ] Find a staff member → click **Remove**
- [ ] A confirmation dialog appears: *"Are you sure you want to remove this staff member?"*
- [ ] Click **Confirm**
- [ ] Staff member is removed from the department
- [ ] ✉️ **Email + notification sent** to the removed user: *"Department Access Removed"*

### 8.3 — Pending Invitations

- [ ] In the Staff page, there is a **Pending Invitations** section
- [ ] Invitations that have not yet been accepted are listed with their expiry date
- [ ] Click **Cancel** on a pending invitation → confirmation dialog → invitation is revoked

---

## Act 9 — Admin Oversight

### 9.1 — Admin Dashboard

- [ ] Log in as Alice → `/dashboard/admin`
- [ ] **KPI Cards** (top row):
  - Total Projects (all statuses)
  - Delayed Projects (end date passed, not terminal)
  - Completed Projects
  - Total Requisitions
  - Pending Approvals (requisitions in `pending` or `reviewed`)
  - Payments Pending (payments with status `pending`)
- [ ] **Delayed Projects Table** (middle): lists all overdue projects with days overdue badge — click any row to go to the project
- [ ] **Project Pipeline** (middle): horizontal progress bars showing count per status (Planned, In Progress, Delayed, Completed, Cancelled, Terminated)
- [ ] **Quick Actions** (bottom): links to Departments, Staff, Reports, Monitoring

---

### 9.2 — Monitoring Page

- [ ] Click **Monitoring** in the sidebar → `/dashboard/admin/monitoring`

#### End-to-End Status View

- [ ] A full table of all projects showing:
  - Project number and title
  - Linked requisition status (or `—` if unlinked)
  - Current project status (colour-coded badge)
  - Project manager
  - Days since last update (turns red if >14 days)
- [ ] Rows for delayed projects are highlighted in red

#### Delayed Projects Section

- [ ] Shows every project where `end_date < today` and status is not `completed`, `cancelled`, or `terminated`
- [ ] Each row shows: project title, number, department, planned end date (red), manager, **days overdue** badge
- [ ] Badge text turns red as days increase
- [ ] Shows *"No delayed projects"* when all projects are on track

#### Stalled Requisitions Section

- [ ] Shows requisitions stuck in `pending` or `reviewed` for more than **7 days** without action
- [ ] Each row shows: requisition number, department, submitted date, current status, **days waiting** badge
- [ ] Use this view to chase up department heads or approvers who have not acted

---

### 9.3 — Reports Page

- [ ] Click **Reports** in the sidebar → `/dashboard/admin/reports`
- [ ] Three tabs: **Procurement**, **Project Progress**, **Financial**

#### Procurement Tab

- [ ] Table shows each department as a row, columns for each requisition status (Pending, Reviewed, Approved, Rejected, Awarded, Implementation, Completed)
- [ ] Budget totals column on the right
- [ ] Summary cards below show system-wide totals
- [ ] Click **Export PDF** → a formatted PDF downloads instantly (no server round-trip — generated from in-browser data)
- [ ] Click **Export Excel** → a `.xlsx` file downloads with all rows and headers

#### Project Progress Tab

- [ ] Table shows all projects: number, title, status badge, progress bar, start date, end date, manager, department
- [ ] Projects that are overdue (past end date, not terminal) are **highlighted red**
- [ ] Click **Export PDF** or **Export Excel** to download

#### Financial Tab

- [ ] Summary cards at the top: total **Paid**, total **Pending**, total **Cancelled** (in KES)
- [ ] Table shows per-project payment breakdown (paid, pending, cancelled columns)
- [ ] **Totals row** at the bottom
- [ ] Export as PDF or Excel

---

## Act 10 — Notifications

### 10.1 — Notification Bell

- [ ] The bell icon appears at the bottom of the sidebar, next to every user's avatar
- [ ] When there are unread notifications, a **red badge** shows the count (9+ if more than 9)
- [ ] The count **auto-refreshes every 30 seconds** — no page reload needed
- [ ] Click the bell → a dropdown panel opens showing the 50 most recent notifications

### 10.2 — Reading Notifications

- [ ] Each notification shows:
  - A blue dot (unread) or no dot (read)
  - Title (bold)
  - Message body (up to 2 lines, truncated)
  - Time ago (e.g. *"5m ago"*, *"2h ago"*, *"3d ago"*)
- [ ] Click a notification → marks it as read and navigates to the relevant page (if it has a link)
- [ ] Click the **✓** icon on a single notification to mark it read without navigating
- [ ] Click **All read** button at the top of the dropdown → all notifications marked read, badge disappears

### 10.3 — Email Notifications

> All key workflow events also send an email. SMTP is configured via `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` in the backend `.env`.

| Event | Who gets the email |
|---|---|
| Requisition submitted | Department head + all admins |
| Requisition reviewed | The submitter |
| Requisition approved | The submitter + department head |
| Requisition rejected | The submitter |
| Finance action (accept/reject) | Submitter + department head + admins |
| Payment recorded (with authorizer) | The authorizing user |
| Payment marked as paid | Admins + department head |
| Payment cancelled | Admins |
| Milestone assigned | The assigned officer |
| Milestone completed | Admins + department head |
| Project status changed (delayed / completed / cancelled / terminated) | Admins + department head |
| Staff roles updated | The staff member |
| Staff removed from department | The removed user |

---

## Quick Reference — Who Can Do What

| Action | Admin | Dept Head | Officer |
|---|---|---|---|
| Create departments | ✅ | ❌ | ❌ |
| Invite dept heads | ✅ | ❌ | ❌ |
| Invite staff | ✅ | ✅ (own dept) | ❌ |
| Update staff roles | ✅ | ❌ | ❌ |
| Remove staff | ✅ | ❌ | ❌ |
| Create requisition | ✅ | ✅ | ✅ (with INITIATOR role) |
| Review requisition | ✅ | ✅ | ✅ (with REVIEWER role) |
| Approve requisition | ✅ | ✅ (with APPROVER role) | ❌ |
| Reject requisition | ✅ | ✅ (with APPROVER role) | ❌ |
| Finance action | ✅ | ✅ (with FINANCE_CONTROLLER role) | ✅ (with FINANCE_CONTROLLER role) |
| Create project | ✅ | ❌ | ❌ |
| Edit project (unlocked) | ✅ | ✅ | ✅ |
| Edit project (locked: completed/cancelled/terminated) | ✅ | ❌ | ❌ |
| Change project status | ✅ | ✅ | ✅ |
| Create milestones | ✅ | ✅ | ✅ |
| Start / complete milestone | ✅ | ✅ | ✅ (if assigned) |
| Delete milestone | ✅ | ❌ | ❌ |
| Record payment | ✅ | ❌ | ❌ |
| Mark payment as paid | ✅ | ❌ | ❌ |
| Cancel payment | ✅ | ❌ | ❌ |
| Upload project documents | ✅ | ✅ | ✅ |
| Create site reports | ✅ | ✅ | ✅ |
| Add project notes | ✅ | ✅ | ✅ |
| View admin dashboard | ✅ | ❌ | ❌ |
| View Reports page | ✅ | ✅ | ❌ |
| View Monitoring page | ✅ | ✅ | ❌ |
| Export PDF / Excel | ✅ | ✅ | ❌ |
| See all departments' projects | ✅ | ❌ | ❌ |
| See own department's projects | ✅ | ✅ | ✅ |

---

## System Setup Reference (`.env` keys)

```bash
# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/katims

# JWT
JWT_SECRET=your_jwt_secret

# Admin bootstrap (creates admin on first run if no admin exists)
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=Admin@123!
ADMIN_NAME=System Administrator

# Email (uses existing SMTP config — same credentials used for staff invitations)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your@gmail.com
MAIL_PASS=your_app_password
MAIL_FROM=KatIMS <noreply@katims.com>

# Frontend URL (used in invitation links)
FRONTEND_URL=http://localhost:3000
```

---

*End of demo walkthrough. Each checkbox above is a testable step during the client demo.*
