# KatIMS — Katito Information Management System
# Comprehensive User Manual

**Version:** 1.0  
**Audience:** All System Users  
**Classification:** Internal Use

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Getting Started — Registration & Login](#2-getting-started--registration--login)
3. [Dashboard Overview by Role](#3-dashboard-overview-by-role)
4. [Module Guide: Requisitions](#4-module-guide-requisitions)
5. [Module Guide: Projects & Milestones](#5-module-guide-projects--milestones)
6. [Module Guide: Payments](#6-module-guide-payments)
7. [Module Guide: Complaints](#7-module-guide-complaints)
8. [Module Guide: Asset Management](#8-module-guide-asset-management)
9. [Module Guide: Staff & Department Management](#9-module-guide-staff--department-management)
10. [Module Guide: Reports & Analytics](#10-module-guide-reports--analytics)
11. [Notifications](#11-notifications)
12. [Account Settings](#12-account-settings)
13. [Role Permission Reference](#13-role-permission-reference)
14. [Frequently Asked Questions](#14-frequently-asked-questions)
15. [Glossary](#15-glossary)

---

## 1. Introduction

### 1.1 What is KatIMS?

KatIMS (Katito Information Management System) is a web-based platform that helps the municipality manage its day-to-day operations in one place. It brings together staff management, requisitions, projects, payments, complaints, and asset tracking under a single, secure system accessible from any internet-enabled device.

### 1.2 Who Uses KatIMS?

KatIMS serves three main categories of users:

| Role | Who They Are | What They Do |
|------|-------------|--------------|
| **System Administrator (Admin)** | ICT/Operations head | Full system oversight, approvals, staff management, reports |
| **Department Head** | Head of a department | Manages department staff, approves requisitions, views department reports |
| **Officer** | Regular staff member | Creates requisitions, manages assigned work, handles complaints/assets |

Within the Officer role, additional responsibilities can be assigned:

| Staff Role | Responsibility |
|-----------|---------------|
| **Initiator** | Starts and submits requisitions and projects |
| **Finance Controller** | Reviews financial submissions and confirms payments |
| **Implementation Officer** | Oversees and completes project milestones |
| **Complaint Officer** | Investigates and resolves citizen complaints |
| **Asset Officer** | Manages asset creation, verification, and transfers |

### 1.3 System Requirements

- A modern web browser: Google Chrome (recommended), Mozilla Firefox, Microsoft Edge, or Safari
- Stable internet connection
- A valid work email address to receive your invitation

---

## 2. Getting Started — Registration & Login

### 2.1 How Registration Works

KatIMS does **not** have a public self-registration page. All new users are added to the system by invitation only. Here is how the process works:

```
Admin or Department Head sends email invitation
            ↓
You receive an email with a registration link
            ↓
Click the link and fill in your details
            ↓
Your account is activated — you can now log in
```

### 2.2 Accepting Your Invitation

**Step 1:** Check your work email inbox for a message from KatIMS. The subject will read something like *"You have been invited to join KatIMS."*

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Sample invitation email showing the invitation link and sender details*

**Step 2:** Click the **"Accept Invitation"** or **"Set Up Your Account"** button in the email.

**Step 3:** You will be taken to the Registration page. Fill in the following fields:

| Field | What to Enter |
|-------|--------------|
| Full Name | Your legal first and last name |
| Email | Pre-filled from your invitation — do not change |
| Phone Number | Your work or mobile phone number |
| Password | Choose a strong password (minimum 8 characters) |
| Confirm Password | Re-enter the same password |

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Registration form with all fields visible and filled in*

**Step 4:** Click **"Create Account"**. You will be redirected to the login page.

> **Note:** The invitation link expires after **48 hours**. If your link has expired, contact your Administrator or Department Head to resend the invitation.

---

### 2.3 Logging In

**Step 1:** Open your browser and go to the KatIMS web address provided by your administrator.

**Step 2:** Enter your **Email Address** and **Password**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: KatIMS login page showing email and password fields*

**Step 3:** Click **"Log In"**. You will be taken to your dashboard based on your role.

> **Tip:** Tick "Remember me" if you are using a personal or office computer to stay logged in between sessions.

---

### 2.4 Forgot Your Password?

**Step 1:** On the login page, click **"Forgot Password?"**

**Step 2:** Enter the email address linked to your account.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Forgot Password page with email input field*

**Step 3:** Click **"Send Reset Link"**. Check your email inbox for a password reset message.

**Step 4:** Click the link in the email. You will be taken to a page where you can enter and confirm a new password.

**Step 5:** Click **"Reset Password"**. You can now log in with your new password.

> **Note:** The password reset link expires after **1 hour** for security.

---

### 2.5 Logging Out

To log out, click on your **profile icon or name** in the top-right corner of the screen, then select **"Log Out"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Top navigation bar with user profile menu open showing "Log Out" option*

---

## 3. Dashboard Overview by Role

### 3.1 Admin Dashboard

Upon logging in as an Administrator, you will see:

- **KPI Summary Cards** — Quick count of active projects, open complaints, pending requisitions, and pending payments
- **Delayed Projects Panel** — Projects that have passed their end date without completion
- **Payment Actions Panel** — Payments awaiting admin approval
- **Navigation Menu** — Links to all modules: Requisitions, Projects, Complaints, Assets, Departments, Staff, Reports, Monitoring

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Admin dashboard with KPI cards, delayed projects list, and side navigation*

### 3.2 Department Head Dashboard

As a Department Head, you see:

- **My Department Summary** — Number of staff, active requisitions, and open complaints in your department
- **Requisitions Requiring Action** — Submissions waiting for your review or approval
- **Quick Actions** — Shortcut buttons to common tasks (invite staff, view department staff)
- **Navigation Menu** — Links to: Requisitions, Projects, Complaints, Assets, My Department, Reports

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Department Head dashboard with department summary and pending actions panel*

### 3.3 Officer Dashboard

As a regular Officer, you see:

- **My Active Work** — A list of requisitions and projects assigned to you
- **Notifications Panel** — Recent system notifications about your tasks
- **My Department** — Overview of your current department
- **Navigation Menu** — Links to: Requisitions, Projects, Complaints, Assets

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Officer dashboard showing assigned tasks and notifications*

---

## 4. Module Guide: Requisitions

A **requisition** is a formal request to procure goods or services. It follows a structured approval process before becoming a project.

### 4.1 Requisition Status Flow

```
INITIATED → SUBMITTED → REVIEWED → PENDING APPROVAL → AWARDED → IMPLEMENTATION → COMPLETED
                                        ↓
                                     REJECTED (can be corrected and resubmitted)
```

---

### 4.2 Creating a Requisition (Initiator / Officer)

**Step 1:** In the left navigation, click **"Requisitions"**, then click the **"New Requisition"** button.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Requisitions list page with "New Requisition" button highlighted*

**Step 2:** Fill in the requisition form:

| Field | Description | Required |
|-------|-------------|----------|
| Item Description | What is being requested (goods/services) | Yes |
| Quantity | How many units | Yes |
| Unit | Unit of measure (e.g., litres, pieces, metres) | Yes |
| Estimated Budget (KES) | Total estimated cost | Yes |
| Justification | Why this is needed | Yes |

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: New Requisition form fully filled out*

**Step 3:** Click **"Save as Draft"** to save without submitting, or **"Submit to Department"** to send it to your Department Head for review.

> **Note:** Once submitted, you cannot edit the requisition unless it is returned to you.

---

### 4.3 Reviewing a Requisition (Department Head)

When an officer submits a requisition, the Department Head receives a notification.

**Step 1:** Navigate to **Requisitions**. Submitted requisitions appear with a status badge reading **"SUBMITTED"**.

**Step 2:** Click on the requisition to open it.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Requisition detail page opened by Department Head*

**Step 3:** Review the details. You can:

- **Assign a Reviewer** — Select an officer from your department to conduct a detailed review
- **Approve the Requisition** — Move it forward for finance action
- **Reject the Requisition** — Enter a rejection reason; the officer will be notified

---

### 4.4 Finance Controller Action

After departmental approval, the Finance Controller takes action.

**Step 1:** Navigate to **Requisitions**. Filter by **"Pending Approval"** status.

**Step 2:** Open the requisition. Review financial details.

**Step 3:** Click either:
- **"Submit for Final Approval"** — Moves it to Admin for final sign-off
- **"Reject"** — Returns it with a reason

---

### 4.5 Admin Final Approval

**Step 1:** Navigate to **Requisitions**. Find those in **"Pending Approval"** status assigned to you.

**Step 2:** Review and click **"Award"** to mark the requisition as awarded and allow a project to be created from it.

---

### 4.6 Implementation & Completion

After a requisition is awarded:

**Step 1:** An Implementation Officer navigates to the requisition.

**Step 2:** Clicks **"Start Implementation"** to record that work has begun.

**Step 3:** Upon completion, clicks **"Mark as Completed"** and uploads any required completion documents.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Requisition in IMPLEMENTATION status with upload area for completion documents*

---

## 5. Module Guide: Projects & Milestones

A **project** is created from an awarded requisition. It tracks the actual delivery of goods or services through milestones, team members, and documents.

### 5.1 Project Status Flow

```
PLANNED → IN PROGRESS → COMPLETED
              ↓
           DELAYED (flagged by project manager)
              ↓
           CANCELLED (requires admin approval)
```

---

### 5.2 Creating a Project

Only an **Initiator** or **Admin** can create a project from an awarded requisition.

**Step 1:** Go to **Projects** and click **"New Project"**.

**Step 2:** Select the **Awarded Requisition** this project is linked to.

**Step 3:** Fill in project details:

| Field | Description |
|-------|-------------|
| Project Title | Short descriptive name |
| Objectives | What the project aims to achieve |
| Supplier Name | Name of the vendor/contractor |
| Budget (KES) | Total approved budget |
| Start Date | Planned start date |
| End Date | Planned completion date |
| Project Manager | The officer responsible for the project |

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: New Project form with all fields*

**Step 4:** Click **"Create Project"**. The project will be created with **PLANNED** status.

---

### 5.3 Managing a Project (Project Manager)

As the assigned Project Manager, you can:

**Update Project Status:**
- Navigate to your project → click **"Update Status"** → select the new status and enter a note.

**Add Project Members:**
- Click **"Team"** tab → **"Add Member"** → Search and select staff.

**Upload Documents:**
- Click **"Documents"** tab → **"Upload Document"** → Select the file and document type.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Project detail page showing tabs: Overview, Team, Milestones, Payments, Documents*

---

### 5.4 Managing Milestones

Milestones break a project into trackable phases.

**Creating a Milestone:**

**Step 1:** Open your project → click the **"Milestones"** tab → **"Add Milestone"**.

**Step 2:** Fill in:

| Field | Description |
|-------|-------------|
| Milestone Title | Name of this phase |
| Description | What will be done |
| Due Date | Target completion date |
| Assigned To | The officer responsible for this milestone |

**Step 3:** Click **"Save Milestone"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Add Milestone form*

**Starting a Milestone (Assigned Officer):**

- Navigate to the project → Milestones tab → find your assigned milestone → click **"Start"**.

**Completing a Milestone (Assigned Officer):**

- Click **"Complete"** on your milestone → upload any required completion documents → submit.

---

### 5.5 Requesting Project Completion

When all milestones are done, the Project Manager can request to formally close the project.

**Step 1:** Open the project → click **"Request Completion"**.

**Step 2:** Enter a completion summary and upload a final report if required.

**Step 3:** Admin reviews the completion request and either **Approves** (project moves to COMPLETED) or **Rejects** with feedback.

---

## 6. Module Guide: Payments

### 6.1 Payment Status Flow

```
PENDING → CONFIRMED (Finance Controller) → APPROVED (Admin) → AWAITING PAYMENT → PAID
```

---

### 6.2 Recording a Payment (Project Manager)

**Step 1:** Navigate to your project → click the **"Payments"** tab → **"Record Payment"**.

**Step 2:** Fill in:

| Field | Description |
|-------|-------------|
| Payment Type | Milestone, Advance, or Final |
| Amount (KES) | Payment amount |
| Linked Milestone | (Optional) Which milestone this payment is for |
| Payment Method | Bank Transfer, Cheque, M-Pesa, or Cash |
| Notes | Any supporting notes |

**Step 3:** Upload supporting documents (invoice, LPO, receipt).

**Step 4:** Click **"Record Payment"**. Status becomes **PENDING**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Record Payment form with document upload section*

---

### 6.3 Confirming a Payment (Finance Controller)

**Step 1:** Navigate to the project → Payments tab → find the PENDING payment.

**Step 2:** Review the payment and attached documents.

**Step 3:** Click **"Confirm"** to move it forward, or **"Reject"** with a reason.

---

### 6.4 Approving a Payment (Admin)

**Step 1:** From the Admin dashboard, navigate to **Projects** → find projects with payments awaiting approval, or go directly to the payment listed in the dashboard's "Payment Actions" panel.

**Step 2:** Click **"Approve"**. The payment status becomes **AWAITING PAYMENT**.

**Step 3:** After physical payment is made, click **"Mark as Paid"** and add payment notes (cheque number, transfer reference, etc.).

---

## 7. Module Guide: Complaints

### 7.1 Complaint Status Flow

```
SUBMITTED → (Assigned to Officer) → RESOLVED → CLOSED
```

---

### 7.2 Submitting a Complaint

Any authenticated staff member can log a complaint on behalf of a citizen or for internal matters.

**Step 1:** Go to **Complaints** → click **"New Complaint"**.

**Step 2:** Fill in:

| Field | Description |
|-------|-------------|
| Citizen Name | Name of the complainant |
| Contact Phone / Email | How to reach the citizen |
| Category | Type of complaint (select from list) |
| Priority | Low, Medium, High, or Urgent |
| Location | Where the issue is occurring |
| Description | Detailed description of the complaint |

**Step 3:** Upload any supporting attachments (photos, documents).

**Step 4:** Click **"Submit Complaint"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: New Complaint form with citizen info, category dropdown, and priority selector*

---

### 7.3 Assigning a Complaint (Complaint Officer / Admin)

**Step 1:** Navigate to **Complaints** → find the complaint in **SUBMITTED** status.

**Step 2:** Open it → click **"Assign Officer"** → select the Complaint Officer.

**Step 3:** Optionally add **Committee Members** who will be involved in the investigation.

---

### 7.4 Resolving a Complaint

**Step 1:** As the assigned Complaint Officer, open the complaint.

**Step 2:** Add **Handling Notes** as you work on the issue.

**Step 3:** When resolved, click **"Mark as Resolved"** and fill in:
- Resolution Details (what was done to fix the issue)
- Any resolution attachments (photos of work done, signed forms)

**Step 4:** Click **"Close Complaint"** once all parties are satisfied.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Complaint detail page showing handling notes, resolution section, and file attachments*

---

## 8. Module Guide: Asset Management

### 8.1 Asset Lifecycle

```
CREATED (Pending Verification)
    ↓
DEPT VERIFIED (by Asset Officer)
    ↓
VERIFIED (Admin approval)
    ↓
ACTIVE → can be Transferred, Retired, Disposed, or put in Maintenance
```

---

### 8.2 Creating an Asset (Asset Officer)

**Step 1:** Navigate to **Assets** → click **"Add Asset"**.

**Step 2:** Fill in:

| Field | Description |
|-------|-------------|
| Asset Name | Descriptive name |
| Category | Land, Vehicle, Building, Equipment, Furniture, or Other |
| Condition | Good, Fair, Poor, or Condemned |
| Department | Which department owns the asset |
| Additional Details | Serial numbers, acquisition date, notes |

**Step 3:** Click **"Save Asset"**. The asset is created with status **Pending Verification**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Add Asset form with category and condition dropdowns*

---

### 8.3 Asset Verification

**Dept Officer Verification:**
- Navigate to **Assets** → find assets in **Pending Verification** → click **"Verify"** to confirm the asset exists and details are correct.

**Admin Approval:**
- Admin reviews and clicks **"Approve Verification"**. Asset is now **Verified** and **Active**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Asset detail page showing verification status and action buttons*

---

### 8.4 Transferring an Asset

**Step 1:** Asset Officer navigates to the asset → clicks **"Initiate Transfer"**.

**Step 2:** Selects:
- Destination Department
- Reason for Transfer

**Step 3:** Admin reviews and approves the transfer.

**Step 4:** The destination department officer accepts the transfer.

**Step 5:** Transfer is marked as **Completed** and asset department is updated.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Asset Transfer form showing source department, destination department, and reason field*

---

### 8.5 Asset Disposal & Retirement

For assets that are no longer serviceable:

**Step 1:** Navigate to the asset → click **"Initiate Disposal"** or **"Retire Asset"**.

**Step 2:** Provide:
- Reason for disposal/retirement
- Supporting documents if required

**Step 3:** Admin approves. Asset lifecycle status is updated accordingly.

---

## 9. Module Guide: Staff & Department Management

### 9.1 Managing Departments (Admin)

**Creating a Department:**

**Step 1:** Navigate to **Departments** → click **"Add Department"**.

**Step 2:** Fill in:
- Department Name
- Description
- Available Roles (select which staff roles this department uses)

**Step 3:** Click **"Save"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Department creation form with role checkboxes*

**Assigning a Department Head:**

- Open the department → click **"Assign Head"** → select the staff member to make head.

---

### 9.2 Inviting Staff

Both Admins and Department Heads can invite staff to their departments.

**Step 1:** Navigate to **Staff** (Admin) or **My Department** (Dept Head) → click **"Invite Staff"**.

**Step 2:** Enter:
- Email address of the new staff member
- Their role in the system (Officer or Dept Head)

**Step 3:** Click **"Send Invitation"**. The staff member receives an email with registration instructions.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Invite Staff form showing email field and role selection*

---

### 9.3 Managing Staff Roles (Admin)

**Assigning Staff Roles:**

**Step 1:** Navigate to **Staff** → find the staff member → open their profile.

**Step 2:** Click **"Assign Roles"** → tick the roles to assign (Initiator, Finance Controller, etc.)

**Step 3:** Click **"Save"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Staff profile page with role assignment checkboxes*

**Transferring Staff to Another Department:**

- Open the staff member's profile → click **"Transfer"** → select the new department → confirm.

**Deactivating a Staff Member:**

- Open their profile → click **"Deactivate"**. They will no longer be able to log in.

**Reactivating a Staff Member:**

- Find them in the deactivated staff list → click **"Reactivate"**.

---

## 10. Module Guide: Reports & Analytics

### 10.1 Who Can Access Reports?

| Report Type | Admin | Dept Head | Officer |
|-------------|-------|-----------|---------|
| All Projects Report | Yes | Dept only | No |
| All Complaints Report | Yes | Dept only | No |
| All Assets Report | Yes | Dept only | No |
| Payment Reports | Yes | No | No |
| Requisition Report | Yes | Dept only | No |
| System Monitoring | Yes | No | No |

---

### 10.2 Generating a Report

**Step 1:** Navigate to **Reports** in the side menu.

**Step 2:** Select the report type (Projects, Complaints, Assets, Payments, Requisitions).

**Step 3:** Apply filters as needed:
- Date range
- Department
- Status

**Step 4:** Click **"Generate Report"**. The data will display in a table with charts where applicable.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Reports page showing filter options and a sample bar chart of complaint categories*

**Step 5:** Click **"Export"** (if available) to download the report as a CSV or PDF.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Report results table with export button*

---

### 10.3 Monitoring & Audit Trail (Admin)

The **Monitoring** section gives Admins a real-time view of all system activity:

- Who logged in and when
- What actions were taken on each module
- Changes made to staff, departments, and assets

This is used for compliance, troubleshooting, and accountability.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: System monitoring page with activity feed list*

---

## 11. Notifications

### 11.1 How Notifications Work

KatIMS automatically sends you notifications when:

- A requisition you created changes status
- You are assigned as a reviewer, complaint officer, or milestone officer
- A payment you recorded or confirmed moves to the next stage
- Your staff roles are updated
- A project you manage has a new activity

### 11.2 Viewing Notifications

Click the **bell icon** in the top navigation bar to open your notifications panel. Unread notifications are highlighted.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Notification panel open showing a list of unread notifications with timestamps*

Click any notification to go directly to the relevant record.

### 11.3 Email Notifications

Important actions also trigger email notifications to your registered email address, so you stay informed even when not logged into the system.

---

## 12. Account Settings

### 12.1 Changing Your Password

**Step 1:** Click on your **name/profile icon** in the top-right corner → select **"Account Settings"** or **"Change Password"**.

**Step 2:** Enter your **Current Password**, then your **New Password**, and **Confirm** it.

**Step 3:** Click **"Update Password"**.

> **[SCREENSHOT PLACEHOLDER]**  
> *Image: Change Password form*

### 12.2 Updating Your Profile

- Name and phone number can be updated from your profile settings.
- Email cannot be changed — contact your Administrator if your email address needs to change.

---

## 13. Role Permission Reference

### 13.1 What Each Role Can Do

| Action | Admin | Dept Head | Officer |
|--------|-------|-----------|---------|
| Create departments | Yes | No | No |
| Invite staff | Yes | Own dept | No |
| Assign staff roles | Yes | No | No |
| Transfer staff | Yes | No | No |
| Deactivate staff | Yes | No | No |
| Create requisition | Yes | Yes | If Initiator |
| Submit requisition | Yes | Yes | Yes |
| Approve requisition | Yes | Yes (dept) | No |
| Award requisition | Yes | No | No |
| Finance action | Yes | No | If Finance Controller |
| Create project | Yes | No | If Initiator |
| Update project | Project Manager | No | Project Manager |
| Add milestones | Project Manager | No | Project Manager |
| Complete milestone | Yes | No | Assigned Officer |
| Record payment | Project Manager | No | No |
| Confirm payment | Yes | No | If Finance Controller |
| Approve payment | Yes | No | No |
| Create complaint | Yes | Yes | Yes |
| Assign complaint | Yes | No | If Complaint Officer |
| Resolve complaint | Yes | No | If Complaint Officer |
| Create asset | Yes | Yes | If Asset Officer |
| Verify asset (dept) | Yes | Yes | If Asset Officer |
| Approve verification | Yes | No | No |
| Initiate transfer | Yes | No | If Asset Officer |
| Approve transfer | Yes | No | No |
| View reports | Yes | Dept only | No |
| System monitoring | Yes | No | No |

---

## 14. Frequently Asked Questions

**Q: I did not receive my invitation email. What should I do?**  
A: Check your Spam or Junk folder. If it is not there, ask your Administrator or Department Head to resend the invitation. Ensure the email address they are using is correct.

**Q: My invitation link says it has expired. What do I do?**  
A: Invitation links expire after 48 hours. Contact your Administrator or Department Head and ask them to send a new invitation.

**Q: I cannot see some menus that my colleague can see. Why?**  
A: Your access level depends on your role and the staff roles assigned to you. If you need access to a module, speak to your Department Head or Administrator.

**Q: I submitted a requisition by mistake. Can I cancel it?**  
A: Once submitted, you cannot directly cancel it. Contact your Department Head to reject it so it is returned to you.

**Q: A project milestone is showing the wrong assigned officer. Can I change it?**  
A: Yes, the Project Manager can edit a milestone to change the assigned officer, provided the milestone has not yet been started.

**Q: Can I delete a complaint that was submitted in error?**  
A: Complaints cannot be fully deleted but can be closed. Contact your Complaint Officer or Administrator to close an erroneously submitted complaint.

**Q: How do I know when someone has acted on my requisition?**  
A: The system sends you a notification (in-app and email) every time your requisition status changes.

**Q: Can two people be assigned as Department Head for the same department?**  
A: No. Each department has only one Head at a time. A new head must be assigned to replace the current one.

---

## 15. Glossary

| Term | Definition |
|------|------------|
| **Admin** | System Administrator with full access to all modules |
| **Asset** | A physical or fixed item owned by the municipality |
| **Asset Officer** | Staff member responsible for asset management |
| **Award** | Final approval that makes a requisition eligible to become a project |
| **Complaint Officer** | Staff responsible for investigating and resolving citizen complaints |
| **Department Head** | Leader of a department with management-level access |
| **Finance Controller** | Staff with authority to act on financial submissions |
| **Implementation Officer** | Staff responsible for executing project milestones |
| **Initiator** | Staff member who can create and submit requisitions and projects |
| **KPI** | Key Performance Indicator — a measurable value showing performance |
| **Milestone** | A specific phase or deliverable within a project |
| **Officer** | A regular staff member of the system |
| **Project** | A planned activity created from an awarded requisition |
| **Requisition** | A formal request to procure goods or services |
| **Role** | A set of permissions defining what a user can do in the system |
| **Soft Delete** | Removing a record from view without permanently erasing it |
| **Supplier** | The external vendor or contractor delivering goods or services |
| **Transfer** | Moving a staff member or asset from one department to another |
| **Verification** | The process of confirming an asset exists and is correctly recorded |

---

*For technical support, contact your System Administrator.*  
*Document Version 1.0 — KatIMS (Katito Information Management System)*
