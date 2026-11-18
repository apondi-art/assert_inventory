# KatIMS System Testing Guide

A step-by-step checklist covering every feature in the system. Test in order — later steps depend on earlier ones.

**Live URLs:**
- Frontend: `https://katimsfrontend.vercel.app`
- Backend: `https://katims-backend.onrender.com`

---

## 1. Authentication

### 1.1 Login
- [ ] Go to `/login`
- [ ] Enter admin email and password → click **Login**
- [ ] Expected: redirected to admin dashboard

### 1.2 Forgot Password
- [ ] Click **Forgot Password** on the login page
- [ ] Enter admin email → submit
- [ ] Expected: email arrives with a reset link pointing to `https://katimsfrontend.vercel.app`
- [ ] Click the link → set a new password → log back in

### 1.3 Change Password
- [ ] Log in → go to profile/settings
- [ ] Change password → log out → log back in with new password

### 1.4 Register a new user
- [ ] Go to `/register`
- [ ] Fill in name, email, password → submit
- [ ] Expected: account created, redirected to login or dashboard

---

## 2. Departments

> **Who:** Admin only

- [ ] Go to **Admin → Departments**
- [ ] Create a new department (e.g. `Works Department`)
- [ ] Edit the department name
- [ ] Verify it appears in the department list

---

## 3. Staff Management & Role Assignment

> **Who:** Admin and Department Heads

### Understanding Roles

There are **two levels** of roles in KatIMS:

**Level 1 — System Position** (set when inviting staff):

| Position | What they can do |
|----------|-----------------|
| `admin` | Full system access — approve requisitions, verify assets, mark payments as paid |
| `dept_head` | Manage their department — assign reviewers, view analytics, invite staff |
| `officer` | Day-to-day work — create requisitions, manage projects, handle complaints |

**Level 2 — Staff Roles** (functional roles within a department, also set at invite time):

| Staff Role | What it unlocks |
|-----------|----------------|
| `OFFICER` | Default base role — assigned automatically if no other role chosen |
| `INITIATOR` | Can initiate/create requisitions |
| `FINANCE_CONTROLLER` | Can see and action payments across all departments |
| `IMPLEMENTATION_OFFICER` | Oversees project implementation |
| `COMPLAINT_OFFICER` | Handles complaints for the department |
| `ASSET_OFFICER` | Manages department assets |

> A staff member can have **multiple staff roles** at once (e.g. INITIATOR + FINANCE_CONTROLLER).  
> `dept_head` position automatically makes the user the department head — only one per department.  
> If a new `dept_head` is assigned, the previous head is automatically stepped down to `officer`.

---

### 3.1 Invite Staff & Assign Roles
- [ ] Go to **Admin → Staff → Invite**
- [ ] Enter the staff member's email address
- [ ] Select their **department** (required for `dept_head` and `officer`)
- [ ] Select their **position**: `officer`, `dept_head`, or `admin`
- [ ] Select their **staff roles** (e.g. `FINANCE_CONTROLLER`, `COMPLAINT_OFFICER`)
  - If none selected, defaults to `OFFICER`
- [ ] Click **Send Invitation**
- [ ] Expected: invitation email arrives at the entered address

### 3.2 Accept Invitation
- [ ] Open the invitation email → click the link
- [ ] Complete registration (set name and password)
- [ ] Expected: staff member now appears in the staff list with the assigned roles

### 3.3 Update Staff Roles
- [ ] Go to **Admin → Staff** → find the staff member
- [ ] Click **Edit** → change their position or staff roles
- [ ] Save → expected: roles update immediately, user gets new permissions on next login

### 3.4 Manage Staff
- [ ] Toggle a staff member active/inactive
- [ ] Transfer staff to another department (admin only)
- [ ] Remove staff from a department

### 3.5 Role Testing Checklist

After assigning roles, verify they work:

- [ ] Log in as a `FINANCE_CONTROLLER` → go to **Payments** → confirm they can see payments across departments
- [ ] Log in as a `dept_head` → confirm they can see **Analytics** and invite staff to their department
- [ ] Log in as an `officer` → confirm they **cannot** see Analytics or approve requisitions
- [ ] Assign someone as `dept_head` of a department that already has a head → confirm the old head is stepped down to `officer`

---

## 4. Requisitions

> **Workflow:** initiated → submitted → reviewed → pending_approval → awarded/rejected → implementation → completed

### 4.1 Create a Requisition (Officer)
- [ ] Log in as an officer
- [ ] Go to **Requisitions → New**
- [ ] Fill in title, description, estimated cost, department
- [ ] Save as draft (status: `initiated`)

### 4.2 Submit Requisition
- [ ] Open the draft requisition
- [ ] Click **Submit**
- [ ] Expected: status changes to `submitted`

### 4.3 Assign Reviewer (Department Head)
- [ ] Log in as dept_head
- [ ] Open the submitted requisition
- [ ] Click **Assign Reviewer** → select a staff member
- [ ] Expected: assigned reviewer gets a notification

### 4.4 Review Requisition (Reviewer)
- [ ] Log in as the assigned reviewer
- [ ] Open the requisition → click **Review**
- [ ] Add review notes → submit
- [ ] Expected: status changes to `reviewed` or `pending_approval`

### 4.5 Approve / Reject (Admin)
- [ ] Log in as admin
- [ ] Go to **Admin → Requisitions**
- [ ] Open the requisition → click **Approve** or **Reject**
- [ ] If rejecting: enter a reason
- [ ] Expected: status changes to `awarded` or `rejected`

### 4.6 Finance Action (Finance Controller)
- [ ] Log in as Finance Controller
- [ ] Open an approved requisition → accept or reject
- [ ] Expected: status updates accordingly

### 4.7 Start Implementation
- [ ] Open an awarded requisition
- [ ] Click **Start Implementation** → enter start date and details
- [ ] Expected: status changes to `implementation`

### 4.8 Complete Requisition
- [ ] Click **Mark Complete**
- [ ] Expected: status changes to `completed`

### 4.9 Audit Trail
- [ ] Open any requisition → click **Audit Trail**
- [ ] Expected: full history of all status changes with actor and timestamp

---

## 5. Projects

> **Workflow:** planned → in_progress → delayed → completed/cancelled

### 5.1 Create a Project
- [ ] Go to **Projects → New** (linked to an awarded requisition or standalone)
- [ ] Fill in project name, description, budget, start date, end date
- [ ] Assign a Project Manager
- [ ] Save → expected: status `planned`

### 5.2 Update Project Status
- [ ] Open the project → click **Update Status**
- [ ] Change to `in_progress` → upload a file if required
- [ ] Expected: status updates, activity log records the change

### 5.3 Add Milestones
- [ ] Open the project → go to **Milestones**
- [ ] Click **Add Milestone** → enter title, description, due date
- [ ] Start the milestone → complete the milestone
- [ ] Expected: milestone status changes from `pending` → `in_progress` → `completed`

### 5.4 Upload Documents
- [ ] Go to project **Documents** tab
- [ ] Upload a contract document (PDF)
- [ ] Upload an LPO document
- [ ] Expected: documents appear in the list
- [ ] Download a document → verify it opens correctly
- [ ] Delete a document → verify it's removed

### 5.5 Add Notes
- [ ] Go to project **Notes** tab
- [ ] Add a note → edit it → delete it

### 5.6 Request Completion
- [ ] Log in as Project Manager
- [ ] Open the project → click **Request Completion**
- [ ] Expected: admin gets a notification

### 5.7 Approve Completion (Admin)
- [ ] Log in as admin
- [ ] Open the project → click **Approve Completion**
- [ ] Expected: status changes to `completed`

### 5.8 Activity Log
- [ ] Open any project → click **Activity**
- [ ] Expected: full log of all actions with actor and timestamp

### 5.9 Archive & Restore (Admin)
- [ ] Go to **Admin → Projects → Archive Old**
- [ ] Go to **Archived Projects** → restore one
- [ ] Expected: project returns to active list

---

## 6. Payments

> **Workflow:** pending → confirmed → approved → awaiting_payment → paid

### 6.1 Create a Payment
- [ ] Open a project → go to **Payments** tab
- [ ] Click **New Payment** → select type (milestone, advance, final)
- [ ] Enter amount, description, link to milestone if applicable
- [ ] Save → expected: status `pending`

### 6.2 Confirm Payment (Project Manager / Dept Head)
- [ ] Open the payment → click **Confirm**
- [ ] Expected: status changes to `confirmed`

### 6.3 Approve Payment (Admin)
- [ ] Log in as admin
- [ ] Open the payment → click **Approve**
- [ ] Expected: status changes to `approved`

### 6.4 Request Payment with Documents
- [ ] Open the approved payment → click **Request Payment**
- [ ] Upload payment voucher or invoice
- [ ] Expected: status changes to `awaiting_payment`

### 6.5 Mark as Paid (Admin)
- [ ] Log in as admin → open the payment → click **Mark as Paid**
- [ ] Expected: status changes to `paid`

### 6.6 Upload Payment Document
- [ ] Open any payment → upload a document
- [ ] Download it → delete it

### 6.7 Pending Payment Actions Widget
- [ ] Log in as Finance Controller or Admin
- [ ] Check the dashboard widget showing pending payment actions
- [ ] Expected: lists all payments needing action

---

## 7. Assets

> **Verification:** pending → dept_verified → verified  
> **Transaction statuses:** initiated → admin_approved → awaiting_acceptance → in_progress → completed/rejected

### 7.1 Add an Asset
- [ ] Go to **Assets → New**
- [ ] Fill in name, category (e.g. Vehicle), condition (good), acquisition date, value
- [ ] Save → expected: status `pending` verification

### 7.2 Department Verification (Dept Head)
- [ ] Log in as dept_head
- [ ] Open the asset → click **Dept Verify**
- [ ] Expected: verification status changes to `dept_verified`

### 7.3 Admin Verification
- [ ] Log in as admin → open the asset → click **Verify**
- [ ] Expected: verification status changes to `verified`

### 7.4 Upload Asset Document
- [ ] Open the asset → go to **Documents** tab
- [ ] Upload a document → download it → delete it

### 7.5 Initiate a Transaction (Transfer)
- [ ] Open an asset → click **New Transaction**
- [ ] Select type `transfer`, enter destination department, upload a memo
- [ ] Submit → expected: status `initiated`

### 7.6 Admin Approve Transaction
- [ ] Log in as admin → go to **Assets → Pending Transactions**
- [ ] Approve the transaction → expected: status `admin_approved`

### 7.7 Accept Transaction (Receiving Dept)
- [ ] Log in as the receiving department head
- [ ] Go to **Assets → Incoming Transactions**
- [ ] Accept → expected: status `awaiting_acceptance` → `in_progress`

### 7.8 Execute & Close Transaction
- [ ] Execute the transaction → admin closes it
- [ ] Expected: status `completed`, asset ownership updated

---

## 8. Complaints

> **Workflow:** submitted → resolved → closed

### 8.1 Create a Complaint Category (Admin)
- [ ] Go to **Admin → Complaints → Categories**
- [ ] Add a new category (e.g. `Road Damage`)
- [ ] Edit it → delete it

### 8.2 Submit a Complaint
- [ ] Go to **Complaints → New**
- [ ] Fill in: title, category, description, priority (high), citizen name, phone, address
- [ ] Upload an attachment (photo/PDF)
- [ ] Submit → expected: status `submitted`

### 8.3 Assign Officer & Add Notes
- [ ] Open the complaint → click **Update Handling**
- [ ] Assign an officer → add handling notes
- [ ] Expected: officer gets a notification

### 8.4 Add Committee Members
- [ ] Open the complaint → go to **Committee** section
- [ ] Add a committee member (name, role)
- [ ] Update their details → remove them

### 8.5 Resolve Complaint
- [ ] Click **Mark Resolved** → enter resolution details
- [ ] Expected: status changes to `resolved`

### 8.6 Close Complaint
- [ ] Click **Close** → enter closing reason
- [ ] Expected: status changes to `closed`

### 8.7 Delete & Restore
- [ ] Delete a complaint (soft delete)
- [ ] Go to **Deleted Complaints** → restore it
- [ ] Expected: complaint returns to active list

### 8.8 Attachment Management
- [ ] Upload an attachment to a complaint
- [ ] View it → delete it

---

## 9. Notifications

- [ ] Trigger an action that sends a notification (e.g. submit a requisition)
- [ ] Check the notification bell at the top — unread count should increase
- [ ] Click a notification → expected: navigates to the relevant record
- [ ] Mark one notification as read
- [ ] Click **Mark All as Read** → expected: unread count drops to 0

---

## 10. Analytics Dashboard

> **Who:** Admin and Department Heads only

- [ ] Log in as admin → go to **Dashboard**
- [ ] Verify these widgets load with numbers:
  - [ ] Total projects / delayed / completed
  - [ ] Requisitions by status
  - [ ] Pending payment actions
  - [ ] Complaint statistics
  - [ ] Asset inventory summary

---

## 11. Reports & Exports

> **Who:** Admin and Department Heads only

- [ ] Go to **Admin → Reports**
- [ ] Export **Financial Report** as PDF → opens/downloads correctly
- [ ] Export **Financial Report** as Excel → opens correctly
- [ ] Export **Project Progress Report** as PDF
- [ ] Export **Procurement Report** as Excel
- [ ] Export **Complaints Report** as PDF
- [ ] Export **Assets Report** as CSV
- [ ] Expected: each file downloads with correct data

---

## 12. CORS Check

- [ ] Log in → press `F12` → click **Network** tab → refresh the page
- [ ] Look through the requests — none should show a red CORS error
- [ ] Expected: all requests to `katims-backend.onrender.com` return 200/201

---

## 13. File Uploads (End-to-End)

Test that uploaded files are actually retrievable:

- [ ] Upload a document on a project → click it to view/download → file opens
- [ ] Upload a complaint attachment → click it → file opens
- [ ] Upload an asset document → click it → file opens
- [ ] Upload a payment document → click it → file opens

---

## 14. Role Access Control

Verify each role only sees what it should:

| Feature | Admin | Dept Head | Officer |
|---------|-------|-----------|---------|
| All departments | ✅ | own only | own only |
| All requisitions | ✅ | own dept | own dept |
| Approve requisitions | ✅ | ❌ | ❌ |
| All projects | ✅ | own dept | own dept |
| Approve project completion | ✅ | ❌ | ❌ |
| Mark payment as paid | ✅ | ❌ | ❌ |
| Verify assets (admin) | ✅ | ❌ | ❌ |
| Analytics & Reports | ✅ | ✅ | ❌ |
| Staff management (system) | ✅ | own dept | ❌ |

- [ ] Log in as officer → confirm they cannot see admin-only pages
- [ ] Log in as dept_head → confirm they see only their department's data

---

## 15. UptimeRobot

- [ ] Go to `https://uptimerobot.com` → log in
- [ ] Confirm the **KatIMS Backend** monitor shows **UP** in green
- [ ] Expected: last check was within the last 14 minutes

---

## Quick Smoke Test (Daily Check)

Run these 5 checks every time you deploy a change:

1. `https://katims-backend.onrender.com` → shows `API is running...`
2. `https://katims-backend.onrender.com/db-test` → shows database connected
3. `https://katimsfrontend.vercel.app/login` → page loads
4. Log in as admin → dashboard loads with data
5. No CORS errors in browser console (F12 → Network)
