# KatIMS Technical Documentation

KatIMS (Katito Municipal Asset, Inventory, Project & Procurement Management System) is a comprehensive municipal management system that provides full control over government assets, procurement processes, projects, and citizen complaints.

---

## Table of Contents

1. [System Overview](#system-overview)
2. [User Authentication](#user-authentication)
3. [User Registration](#user-registration)
4. [User Roles & Permissions](#user-roles--permissions)
5. [Projects Module](#projects-module)
6. [Requisitions Module](#requisitions-module)
7. [Assets Module](#assets-module)
8. [Complaints Module](#complaints-module)
9. [Email Notifications](#email-notifications)
10. [Database Schema](#database-schema)
11. [API Endpoints Reference](#api-endpoints-reference)

---

## System Overview

### Technology Stack

| Component | Technology |
|-----------|------------|
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL 15 |
| Frontend | Next.js |
| Authentication | JWT (JSON Web Tokens) |
| Email | Nodemailer (SMTP) |
| Reverse Proxy | Nginx |

### Infrastructure

```
┌─────────────────────────────────────────────────────────────┐
│                        Nginx (Port 80)                       │
├─────────────────────────────────────────────────────────────┤
│                     Next.js Frontend (3000)                 │
├─────────────────────────────────────────────────────────────┤
│                   Node.js Backend API (5000)                │
├─────────────────────────────────────────────────────────────┤
│                    PostgreSQL Database (5433)               │
└─────────────────────────────────────────────────────────────┘
```

---

## User Authentication

### Login Flow

```
User Input (Email + Password)
         │
         ▼
┌─────────────────────────┐
│   AuthController.login  │
│  ───────────────────    │
│  1. Find user by email  │
│  2. Verify password     │
│  3. Generate JWT token  │
│  4. Return token + user │
└─────────────────────────┘
         │
         ▼
   JWT Token (7-day expiry)
```

### Password Requirements

- Minimum 8 characters
- Must contain:
  - Lowercase letter
  - Uppercase letter
  - Number
  - Special character

### JWT Token Details

| Property | Value |
|----------|-------|
| Algorithm | HS256 |
| Expiry | 7 days |
| Secret | Configured via `JWT_SECRET` env variable |

### Authentication Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | User login |
| POST | `/api/auth/register` | User registration (invitation only) |
| POST | `/api/auth/forgot-password` | Request password reset |
| POST | `/api/auth/reset-password` | Reset password with token |
| POST | `/api/auth/change-password` | Change password while logged in |
| GET | `/api/auth/me` | Get current user info |

### Protected Routes Middleware

```typescript
// Authentication middleware
authenticate  // Verifies JWT token and loads user

// Role-based authorization
authorize('admin', 'dept_head', 'officer')  // Check user has required role

// Optional authentication
optionalAuth  // Loads user if token provided, continues if not
```

---

## User Registration

### Invitation-Only Registration

Registration is **invitation-only** for security. New users must receive an invitation from an admin or department head.

```
Admin/Dept Head creates invitation
         │
         ▼
   Invitation sent via email
         │
         ▼
   User clicks registration link
         │
         ▼
   User fills registration form
         │
         ▼
   Account created with assigned role
```

### Invitation Process

1. Admin or Department Head creates staff invitation
2. System generates unique `invite_token`
3. Invitation email sent to user
4. User registers using the token
5. Staff record created with department and role

### Registration Data Required

| Field | Description |
|-------|-------------|
| email | User's email address |
| password | Strong password |
| firstName | First name |
| lastName | Last name |
| invite_token | Invitation token from email |

---

## User Roles & Permissions

### System Roles

| Role | Description | Access Level |
|------|-------------|--------------|
| `admin` | System Administrator | Full system access |
| `dept_head` | Department Head | Department-level administration |
| `officer` | Regular Staff | Standard user access |
| `citizen` | External User | Complaint submission only |

### Staff Roles (Workflow-Specific)

Staff roles define what actions a user can perform within their department:

| Role | Description |
|------|-------------|
| `OFFICER` | General staff member |
| `INITIATOR` | Can create requisitions |
| `REVIEWER` | Can review requisitions |
| `APPROVER` | Can approve requisitions |
| `FINANCE_CONTROLLER` | Handles finance-related actions |
| `IMPLEMENTATION_OFFICER` | Manages project implementation |
| `COMPLAINT_RECEIVER` | Can receive/record complaints |
| `COMPLAINTS_MANAGER` | Manages complaint assignments |
| `DEPARTMENT_OFFICER` | General department operations |
| `COMPLAINTS_DEPARTMENT_HEAD` | Department-level complaint oversight |
| `ASSET_OFFICER` | Manages assets |

### Role Permissions Matrix

#### Admin

| Feature | Create | Read | Update | Delete |
|---------|--------|------|--------|--------|
| Users | ✓ | ✓ | ✓ | ✓ |
| Departments | ✓ | ✓ | ✓ | ✓ |
| Projects | ✓ | ✓ | ✓ | ✓ |
| Requisitions | ✓ | ✓ | ✓ | ✓ |
| Assets | ✓ | ✓ | ✓ | ✓ |
| Complaints | ✓ | ✓ | ✓ | ✓ |
| All Data | ✓ | ✓ | ✓ | ✓ |

#### Department Head

| Feature | Create | Read | Update | Delete |
|---------|--------|------|--------|--------|
| Users (Dept) | ✓ | ✓ | ✓ | ✗ |
| Projects (Dept) | ✓ | ✓ | ✓ | ✗ |
| Requisitions (Dept) | ✓ | ✓ | ✓ | ✗ |
| Assets (Dept) | ✓ | ✓ | ✓ | ✗ |
| Complaints (Dept) | ✓ | ✓ | ✓ | ✗ |
| Cross-Dept Data | View Only | - | - | - |

#### Officer/Staff

| Feature | Create | Read | Update | Delete |
|---------|--------|------|--------|--------|
| Own Profile | ✗ | ✓ | ✓ | ✗ |
| Projects (Assigned) | ✗ | ✓ | ✓ | ✗ |
| Requisitions (Own) | ✓ | ✓ | ✓ | ✗ |
| Complaints | ✓ | ✓ | Own Only | ✗ |
| Assets (Dept) | View Only | - | - | - |

### Project-Specific Permissions

| Permission | Description |
|------------|-------------|
| `requireProjectManager` | Only project manager can modify |
| `requireProjectAccess` | Admin, PM, or assigned users |
| `requireMilestoneAccess` | PM or assigned officer |

---

## Projects Module

### Project Statuses

| Status | Description |
|--------|-------------|
| `planned` | Project has been planned |
| `in_progress` | Project is active |
| `delayed` | Project is behind schedule |
| `completed` | Project is finished |
| `cancelled` | Project was cancelled |
| `terminated` | Project was terminated |

### Project Data Model

```
Projects Table:
├── id (UUID)
├── project_number (PROJ-YYYY-XXXX)
├── name
├── description
├── department_id
├── project_manager_id
├── status
├── start_date
├── end_date
├── budget
├── objectives
├── location
├── created_at
├── updated_at
└── created_by

Relationships:
├── department (Department)
├── project_manager (User)
├── created_by (User)
├── milestones (Milestone[])
├── documents (ProjectDocument[])
├── payments (Payment[])
└── activity (ProjectActivity[])
```

### Project Features

1. **Project Numbering**: Auto-generated as `PROJ-YYYY-XXXX`
2. **Milestone Tracking**: Break projects into phases
3. **Document Management**: Upload contracts, invoices, reports
4. **Payment Tracking**: Record and track payments
5. **Activity Logging**: Full audit trail

### Project Workflow

```
Creation → Planning → In Progress → Monitoring → Completion
    │          │            │             │            │
    ▼          ▼            ▼             ▼            ▼
 Admin      Dept Head    Officers      Milestones   Finance
 Create     Review       Execute       Track        Complete
```

### Project API Endpoints

| Method | Endpoint | Description | Access |
|--------|----------|-------------|--------|
| POST | `/api/projects` | Create project | Admin, Dept Head |
| GET | `/api/projects` | List projects | All authenticated |
| GET | `/api/projects/:id` | Get project details | Assigned users |
| PUT | `/api/projects/:id` | Update project | Project Manager |
| PUT | `/api/projects/:id/status` | Update status | PM, Admin |
| DELETE | `/api/projects/:id` | Delete project | Admin |
| POST | `/api/projects/:id/complete` | Mark complete | Admin |
| GET | `/api/projects/:id/documents` | List documents | Assigned |
| POST | `/api/projects/:id/documents` | Upload document | PM |
| DELETE | `/api/projects/:id/documents/:docId` | Delete document | PM |
| GET | `/api/projects/:projectId/milestones` | List milestones | Assigned |
| POST | `/api/projects/:projectId/milestones` | Create milestone | PM |
| PUT | `/api/projects/:projectId/milestones/:id` | Update milestone | PM |

### Milestone Data

```
Milestones Table:
├── id (UUID)
├── project_id (FK)
├── title
├── description
├── start_date
├── end_date
├── status (pending/in_progress/completed)
├── completed_at
├── assigned_to_id
└── created_at
```

---

## Requisitions Module

### Requisition Statuses

| Status | Description |
|--------|-------------|
| `pending` | Awaiting review |
| `reviewed` | Has been reviewed |
| `approved` | Approved for procurement |
| `rejected` | Rejected |
| `awarded` | Contract awarded |
| `implementation` | Being implemented |
| `completed` | Fully completed |

### Requisition Data Model

```
Requisitions Table:
├── id (UUID)
├── requisition_number (REQ-YYYY-XXXX)
├── title
├── description
├── department_id
├── requested_by_id
├── status
├── priority
├── estimated_cost
├── justification
├── specifications
├── created_at
├── updated_at
└── reviewed_by_id

Relationships:
├── department (Department)
├── requested_by (User)
├── reviewed_by (User)
├── audit (RequisitionAudit[])
└── project (Project)
```

### Requisition Workflow

```
┌──────────────────────────────────────────────────────────────┐
│                     REQUISITION WORKFLOW                     │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  [PENDING]                                                   │
│      │                                                       │
│      ├── Staff creates requisition                          │
│      ▼                                                       │
│  [REVIEWED]                                                  │
│      │                                                       │
│      ├── Dept Head reviews                                  │
│      ▼                                                       │
│  [APPROVED] ──────────────► [REJECTED]                       │
│      │                        (Back to requester)            │
│      │                                                       │
│      ▼                                                       │
│  [AWARDED]                                                  │
│      │                                                       │
│      ├── Contract awarded                                   │
│      ▼                                                       │
│  [IMPLEMENTATION]                                           │
│      │                                                       │
│      ├── Work in progress                                   │
│      ▼                                                       │
│  [COMPLETED]                                                │
│      │                                                       │
│      └── Finance marks complete                             │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

### Requisition Actions by Role

| Action | Staff | Dept Head | Finance | Admin |
|--------|-------|-----------|---------|-------|
| Create Requisition | ✓ | ✓ | ✓ | ✓ |
| Edit Own Requisition | ✓ (pending) | ✓ | ✓ | ✓ |
| Delete Own Requisition | ✓ (pending) | ✓ | ✓ | ✓ |
| Review Requisition | - | ✓ | ✓ | ✓ |
| Approve Requisition | - | ✓ | - | ✓ |
| Reject Requisition | - | ✓ | ✓ | ✓ |
| Start Implementation | - | ✓ | ✓ | ✓ |
| Finance Action | - | - | ✓ | ✓ |
| Mark Complete | - | - | ✓ | ✓ |

### Requisition API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/requisitions` | Create requisition |
| GET | `/api/requisitions` | List requisitions |
| GET | `/api/requisitions/:id` | Get requisition details |
| PUT | `/api/requisitions/:id` | Update requisition |
| DELETE | `/api/requisitions/:id` | Delete requisition |
| POST | `/api/requisitions/:id/review` | Submit for review |
| POST | `/api/requisitions/:id/approve` | Approve requisition |
| POST | `/api/requisitions/:id/reject` | Reject requisition |
| POST | `/api/requisitions/:id/implementation` | Start implementation |
| POST | `/api/requisitions/:id/finance-action` | Finance action |

### Requisition Audit

All requisition actions are logged:

```
RequisitionAudit Table:
├── id (UUID)
├── requisition_id (FK)
├── action (status_change, edit, comment)
├── old_value
├── new_value
├── user_id
└── created_at
```

---

## Assets Module

### Asset Categories

| Category | Examples |
|----------|----------|
| `Land` | Plots, parcels, open spaces |
| `Building` | Offices, halls, storage |
| `Vehicle` | Cars, trucks, motorcycles |
| `Equipment` | Machinery, tools |
| `Furniture` | Desks, chairs, cabinets |
| `Other` | Miscellaneous items |

### Asset Conditions

| Condition | Description |
|-----------|-------------|
| `good` | Fully functional |
| `fair` | Usable with minor issues |
| `poor` | Needs repair |
| `condemned` | Recommended for disposal |

### Asset Lifecycle Statuses

| Status | Description |
|--------|-------------|
| `active` | In use |
| `disposed` | Sold or disposed |
| `retired` | Retired from service |
| `maintenance` | Under repair |

### Asset Verification Flow

```
┌─────────────────────────────────────────────────────────────┐
│                   ASSET VERIFICATION                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  [PENDING]                                                   │
│      │                                                      │
│      ├── Asset registered                                   │
│      ▼                                                      │
│  [DEPT_VERIFIED]                                            │
│      │                                                      │
│      ├── Department Head verifies                           │
│      ▼                                                      │
│  [VERIFIED]                                                  │
│      │                                                      │
│      └── Admin verifies                                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Asset Transaction Types

| Type | Description |
|------|-------------|
| `transfer` | Transfer to another department |
| `disposal` | Sell or discard |
| `lease` | Rent to external party |
| `retirement` | Retire from service |

### Transaction Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                 ASSET TRANSACTION FLOW                      │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  [INITIATED]                                                │
│      │                                                      │
│      ├── Staff initiates transaction                       │
│      ▼                                                      │
│  [REVIEWED] / [REJECTED]                                    │
│      │                                                      │
│      ├── Asset Officer reviews                              │
│      ▼                                                      │
│  [FOR TRANSFERS: ACCEPTED]                                  │
│      │                                                      │
│      ├── Receiving dept accepts                             │
│      ▼                                                      │
│  [COMPLETED]                                                │
│      │                                                      │
│      └── Transaction finalized                              │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Asset Data Model

```
Assets Table:
├── id (UUID)
├── asset_number (ASSET-YYYY-XXXX)
├── name
├── description
├── category
├── department_id
├── location
├── condition
├── lifecycle_status
├── verification_status
├── purchase_date
├── purchase_cost
├── current_value
├── serial_number
├── registered_by_id
├── created_at
└── updated_at

Relationships:
├── department (Department)
├── registered_by (User)
├── activity (AssetActivity[])
└── transactions (AssetTransaction[])
```

### Asset API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/assets` | List assets |
| POST | `/api/assets` | Register new asset |
| GET | `/api/assets/:id` | Get asset details |
| PUT | `/api/assets/:id` | Update asset |
| PATCH | `/api/assets/:id/dept-verify` | Dept verification |
| PATCH | `/api/assets/:id/verify` | Admin verification |
| POST | `/api/assets/:id/transactions` | Initiate transaction |
| GET | `/api/assets/transactions/pending` | Pending transactions |
| GET | `/api/assets/transactions/incoming` | Incoming transfers |

---

## Complaints Module

### Complaint Statuses

| Status | Description |
|--------|-------------|
| `submitted` | Newly submitted |
| `assigned` | Assigned to officer |
| `reassigned` | Reassigned to different officer |
| `in_progress` | Being worked on |
| `resolved` | Issue resolved |
| `closed` | Case closed |

### Complaint Priorities

| Priority | Description |
|----------|-------------|
| `low` | Minor issue |
| `medium` | Normal priority |
| `high` | Important issue |
| `urgent` | Critical, needs immediate attention |

### Complaint Data Model

```
Complaints Table:
├── id (UUID)
├── complaint_number (CMPT-YYYY-XXXX)
├── title
├── description
├── category_id
├── priority
├── status
├── location
├── submitted_by
├── assigned_to_id
├── resolution_notes
├── resolved_at
├── closed_at
├── created_at
└── updated_at

Relationships:
├── category (ComplaintCategory)
├── submitted_by (User)
├── assigned_to (User)
└── activity (ComplaintActivity[])
```

### Complaint Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                    COMPLAINT WORKFLOW                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  [SUBMITTED]                                                 │
│      │                                                      │
│      ├── Citizen/Staff submits complaint                   │
│      ▼                                                      │
│  [ASSIGNED]                                                 │
│      │                                                      │
│      ├── Complaints Manager assigns to officer             │
│      ▼                                                      │
│  [IN_PROGRESS]                                              │
│      │                                                      │
│      ├── Officer starts working                             │
│      ▼                                                      │
│  [RESOLVED]                                                 │
│      │                                                      │
│      ├── Officer marks resolved                             │
│      ▼                                                      │
│  [CLOSED]                                                   │
│      │                                                      │
│      └── Manager closes case                                │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Complaint Actions by Role

| Action | Citizen | Complaint Receiver | Officer | Manager | Admin |
|--------|---------|---------------------|---------|---------|-------|
| Submit Complaint | ✓ | ✓ | ✓ | ✓ | ✓ |
| View Own Complaints | ✓ | ✓ | ✓ | ✓ | ✓ |
| Assign Complaint | - | - | - | ✓ | ✓ |
| Start Work | - | - | ✓ | ✓ | ✓ |
| Resolve | - | - | ✓ | ✓ | ✓ |
| Close | - | - | - | ✓ | ✓ |
| Delete | - | - | - | - | ✓ |
| Manage Categories | - | - | - | - | ✓ |

### Complaint API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/complaints` | Create complaint |
| GET | `/api/complaints` | List complaints |
| GET | `/api/complaints/stats` | Get statistics |
| GET | `/api/complaints/:id` | Get complaint |
| PUT | `/api/complaints/:id` | Update complaint |
| DELETE | `/api/complaints/:id` | Delete (admin only) |
| POST | `/api/complaints/:id/assign` | Assign to officer |
| POST | `/api/complaints/:id/start` | Start work |
| POST | `/api/complaints/:id/resolve` | Mark resolved |
| POST | `/api/complaints/:id/close` | Close complaint |
| POST | `/api/complaints/categories` | Create category |
| GET | `/api/complaints/categories` | List categories |

---

## Email Notifications

### Email Configuration

```
Environment Variables:
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-email@gmail.com
MAIL_PASS=your-app-password
```

### Email Notifications by Service

All notifications below send **both in-app notification AND email** unless specified otherwise.

#### Authentication Emails

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Password Reset | ✓ | ✓ | Password reset link sent to user email |
| Staff Invitation | ✓ | ✓ | Invitation to join system |

#### Requisitions

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Requisition Submitted | ✓ | ✓ | Notify dept head + admins |
| Requisition Reviewed | ✓ | ✓ | Notify submitter |
| Requisition Approved | ✓ | ✓ | Notify submitter + dept head |
| Requisition Rejected | ✓ | ✓ | Notify submitter with reason |
| Finance Action | ✓ | ✓ | Accept/reject/complete |
| Stagnant Requisition Alert | ✓ | ✓ | Pending >7 days (proactive check) |

#### Projects

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Milestone Assigned | ✓ | ✓ | Notify assignee |
| Milestone Completed | ✓ | ✓ | Notify admins + dept head |
| Project Delayed | ✓ | ✓ | Auto-detected or manual |
| Project Completed | ✓ | ✓ | Notify admins + dept head |
| Project Cancelled | ✓ | ✓ | Notify admins + dept head |
| Project Terminated | ✓ | ✓ | Notify admins + dept head |

#### Payments

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Payment Recorded | ✓ | ✓ | Authorization required |
| Payment Paid | ✓ | ✓ | Notify admins + dept head |
| Payment Cancelled | ✓ | ✓ | Notify admins |

#### Complaints

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Complaint Assigned | ✓ | ✓ | Notify officer + dept head + admins |
| Complaint Resolved | ✓ | ✓ | Notify managers + admins |
| Complaint Closed | ✓ | ✓ | Notify all |

#### Assets

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Asset Transaction Initiated | ✓ | ✓ | Notify admins |
| Asset Transaction Reviewed | ✓ | ✓ | Notify initiator |
| Asset Transaction Completed | ✓ | ✓ | Notify initiator + dept heads |
| Incoming Asset Transfer | ✓ | ✓ | Notify receiving dept head |

#### Staff Management

| Notification | Email | In-App | Description |
|--------------|:-----:|:------:|-------------|
| Staff Roles Updated | ✓ | ✓ | Notify staff member |
| Staff Removed | ✓ | ✓ | Notify removed user |

### Services Currently Missing Email Notifications

The following events currently only trigger **in-app notifications** (no email):

| Module | Notification | Description |
|--------|--------------|-------------|
| **Complaints** | Complaint Submitted | Citizen/staff submits complaint - no email sent |
| **Complaints** | Complaint Started | Officer begins work - no email sent |
| **Complaints** | Complaint Reassigned | Reassignment - no email sent |
| **Assets** | Asset Registered | New asset added - no email sent |
| **Assets** | Asset Verified (Dept/Admin) | Asset verification - no email sent |
| **Assets** | Asset Updated | Changes to asset - no email sent |
| **Projects** | Project Created | New project created - no email sent |
| **Projects** | Project Updated | Changes to project - no email sent |
| **Requisitions** | Requisition Updated | Changes to requisition - no email sent |
| **Requisitions** | Requisition Deleted | Requisition removed - no email sent |
| **Users** | User Profile Updated | Profile changes - no email sent |
| **Users** | Account Deactivated | Account disabled - no email sent |

### Notification Service Implementation

```typescript
// Base function with optional email
async function notifyUser(
  user: UserBasic,
  type: string,
  title: string,
  message: string,
  link?: string | null,
  withEmail = true  // Can be disabled per notification
): Promise<void> {
  // Always create in-app notification
  await NotificationModel.create({ user_id: user.id, type, title, message, link });
  
  // Send email only if withEmail is true
  if (withEmail) {
    await sendMail({ to: user.email, subject: title, html: emailHtml(...) });
  }
}
```

### In-App Notifications

Users receive in-app notifications in the system for all events. Notifications are stored in the `notifications` table and displayed in the dashboard.

---

## Database Schema

### Core Tables

| Table | Description |
|-------|-------------|
| `users` | User accounts |
| `departments` | Municipal departments |
| `staff` | User-department associations with roles |
| `email_invitations` | Staff invitation tokens |
| `password_resets` | Password reset tokens |
| `requisitions` | Procurement requests |
| `requisition_audit` | Requisition activity log |
| `projects` | Projects |
| `project_documents` | Project files |
| `project_activity` | Project history |
| `milestones` | Project milestones |
| `payments` | Project payments |
| `assets` | Asset inventory |
| `asset_activity` | Asset history |
| `asset_transactions` | Asset transfers/disposals |
| `complaints` | Citizen complaints |
| `complaint_categories` | Complaint categories |
| `complaint_activity` | Complaint history |
| `notifications` | User notifications |

### Entity Relationship Diagram

```
┌──────────┐       ┌────────────┐       ┌─────────────┐
│  Users   │──────►│   Staff    │◄──────│ Departments │
└──────────┘       └────────────┘       └─────────────┘
      │                   │
      │                   ▼
      │            ┌──────────────┐
      │            │ EmailInvites│
      │            └──────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────┐
│                  REQUISITIONS                       │
│         (status: pending → completed)              │
└─────────────────────────────────────────────────────┘
      │
      ▼ (if approved)
┌─────────────────────────────────────────────────────┐
│                    PROJECTS                          │
│    (status: planned → completed)                   │
├─────────────┬──────────────┬───────────────────────┤
│ Milestones  │  Documents   │    Payments           │
└─────────────┴──────────────┴───────────────────────┘
      │
      ▼
┌──────────────┐       ┌───────────────────┐
│   Assets     │       │    Complaints     │
├──────────────┼───────┼───────────────────┤
│ Transactions │       │  Categories       │
└──────────────┘       └───────────────────┘
```

---

## API Endpoints Reference

### Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | No | User login |
| POST | `/api/auth/register` | No | Register (invite only) |
| POST | `/api/auth/forgot-password` | No | Request password reset |
| POST | `/api/auth/reset-password` | No | Reset password |
| POST | `/api/auth/change-password` | Yes | Change password |
| GET | `/api/auth/me` | Yes | Get current user |

### Users

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/users` | Admin | List all users |
| GET | `/api/users/:id` | Yes | Get user by ID |
| PUT | `/api/users/:id` | Yes | Update user |
| DELETE | `/api/users/:id` | Admin | Delete user |
| POST | `/api/users/invite` | Dept Head+ | Invite new user |

### Departments

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/departments` | Yes | List departments |
| POST | `/api/departments` | Admin | Create department |
| GET | `/api/departments/:id` | Yes | Get department |
| PUT | `/api/departments/:id` | Admin | Update department |
| DELETE | `/api/departments/:id` | Admin | Delete department |

### Projects

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/projects` | Yes | List projects |
| POST | `/api/projects` | Dept Head+ | Create project |
| GET | `/api/projects/:id` | Yes | Get project |
| PUT | `/api/projects/:id` | PM | Update project |
| PUT | `/api/projects/:id/status` | PM | Update status |
| DELETE | `/api/projects/:id` | Admin | Delete project |
| POST | `/api/projects/:id/complete` | PM | Mark complete |
| POST | `/api/projects/:id/documents` | PM | Upload document |
| GET | `/api/projects/:id/milestones` | Yes | List milestones |
| POST | `/api/projects/:id/milestones` | PM | Create milestone |

### Requisitions

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/requisitions` | Yes | List requisitions |
| POST | `/api/requisitions` | Yes | Create requisition |
| GET | `/api/requisitions/:id` | Yes | Get requisition |
| PUT | `/api/requisitions/:id` | Yes | Update requisition |
| DELETE | `/api/requisitions/:id` | Yes | Delete requisition |
| POST | `/api/requisitions/:id/review` | Dept Head+ | Submit for review |
| POST | `/api/requisitions/:id/approve` | Dept Head+ | Approve |
| POST | `/api/requisitions/:id/reject` | Dept Head+ | Reject |
| POST | `/api/requisitions/:id/implementation` | Dept Head+ | Start work |
| POST | `/api/requisitions/:id/finance-action` | Finance | Finance action |

### Assets

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/assets` | Yes | List assets |
| POST | `/api/assets` | Yes | Register asset |
| GET | `/api/assets/:id` | Yes | Get asset |
| PUT | `/api/assets/:id` | Yes | Update asset |
| PATCH | `/api/assets/:id/dept-verify` | Dept Head | Dept verify |
| PATCH | `/api/assets/:id/verify` | Admin | Admin verify |
| POST | `/api/assets/:id/transactions` | Yes | Initiate transaction |
| GET | `/api/assets/transactions/pending` | Yes | Pending transactions |

### Complaints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/complaints` | Yes | List complaints |
| POST | `/api/complaints` | Yes | Create complaint |
| GET | `/api/complaints/stats` | Yes | Get statistics |
| GET | `/api/complaints/:id` | Yes | Get complaint |
| PUT | `/api/complaints/:id` | Yes | Update complaint |
| DELETE | `/api/complaints/:id` | Admin | Delete complaint |
| POST | `/api/complaints/:id/assign` | Manager+ | Assign |
| POST | `/api/complaints/:id/start` | Officer+ | Start work |
| POST | `/api/complaints/:id/resolve` | Officer+ | Resolve |
| POST | `/api/complaints/:id/close` | Manager+ | Close |

---

## Quick Reference: Role Responsibilities

### Admin Responsibilities

- System configuration and maintenance
- User account management
- Department management
- Verify assets (final verification)
- Delete any record
- View all data across departments
- Generate system reports

### Department Head Responsibilities

- Manage department staff
- Review and approve requisitions
- Verify assets (department verification)
- Create and manage projects
- Assign complaints to officers
- View department-specific data

### Officer/Staff Responsibilities

- Create requisitions
- Work on assigned projects
- Handle assigned complaints
- Register assets
- View department data
- Update own profile

### Complaint Receiver Responsibilities

- Record/submit complaints
- View assigned complaints
- Basic complaint updates

### Finance Controller Responsibilities

- Review requisitions financially
- Record payments
- Mark requisitions as complete
- Financial reporting

### Asset Officer Responsibilities

- Review asset transactions
- Approve/reject transfers
- Manage asset inventory

### Complaints Manager Responsibilities

- Assign complaints to officers
- Monitor complaint resolution
- Close resolved complaints
- Manage complaint categories

---

## Soft Delete & Data Archiving

### Overview

The system implements **soft delete** for all main entities to maintain audit trails and allow data recovery. Instead of permanently deleting records, they are marked with a `deleted_at` timestamp and `deleted_by` user ID.

### Deleted Items Tracking

All deletions are tracked in the `deleted_items` table:

| Field | Type | Description |
|-------|------|-------------|
| `id` | UUID | Unique identifier |
| `entity_type` | string | Type of deleted entity (requisition, project, asset, complaint) |
| `entity_id` | UUID | ID of the deleted entity |
| `deleted_by` | UUID | User who deleted the record |
| `original_data` | JSON | Full snapshot of data before deletion |
| `deletion_reason` | string | Optional reason for deletion |
| `deleted_at` | timestamp | When the deletion occurred |

### Entities with Soft Delete

| Entity | Table | Documents Also Archived |
|--------|-------|------------------------|
| Requisitions | `requisitions` | Yes - soft delete |
| Projects | `projects` | Yes - soft delete |
| Assets | `assets` | Yes - soft delete |
| Complaints | `complaints` | Yes - soft delete |
| Milestones | `milestones` | N/A |
| Payments | `project_payments` | N/A |

### Soft Delete Behavior

1. **Delete Operation**: Sets `deleted_at` timestamp and `deleted_by` user ID
2. **Query Filtering**: All queries automatically exclude deleted items (unless `includeDeleted` is true)
3. **Activity Logging**: Deletions are logged in respective activity tables
4. **Restore**: Deleted items can be restored by admins

### Restore Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/requisitions/:id/restore` | Restore requisition |
| POST | `/api/projects/:id/restore` | Restore project |
| POST | `/api/assets/:id/restore` | Restore asset |
| POST | `/api/complaints/:id/restore` | Restore complaint |

### View Deleted Items

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/requisitions/deleted` | List deleted requisitions |
| GET | `/api/projects/deleted` | List deleted projects |
| GET | `/api/assets/deleted` | List deleted assets |
| GET | `/api/complaints/deleted` | List deleted complaints |

---

## File Management Utility

### Overview

The system provides a centralized **FileUtility** for consistent file handling across all modules.

### Features

| Feature | Description |
|---------|-------------|
| View Files | Display files inline in browser |
| Download Files | Force download of files |
| Archive Files | Move files to archive instead of deleting |
| Delete Files | Permanently remove files |

### Supported File Types

| Type | Viewable Inline | Downloadable |
|------|-----------------|--------------|
| PDF | ✓ | ✓ |
| Images (PNG, JPG, GIF, SVG) | ✓ | ✓ |
| Text (TXT) | ✓ | ✓ |
| Documents (DOC, DOCX) | - | ✓ |
| Spreadsheets (XLS, XLSX) | - | ✓ |
| Other | - | ✓ |

### File API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/files/projects/:id/:filename` | View project file |
| GET | `/api/files/projects/:id/:filename/download` | Download project file |
| GET | `/api/files/assets/:id/:filename` | View asset file |
| GET | `/api/files/assets/:id/:filename/download` | Download asset file |
| GET | `/api/files/complaints/:id/:filename` | View complaint file |
| GET | `/api/files/payments/:id/:filename` | View payment file |

### Access Control

- **Admin**: Can access all files
- **Department Users**: Can only access files from their department
- **Authentication**: All file operations require valid JWT token

---

## Data Export Utilities

The system provides multiple export utilities for generating reports in different formats.

### Supported Export Formats

| Format | Use Case | Library | File Extension |
|--------|----------|---------|----------------|
| **Excel** | Spreadsheet data, formulas | exceljs | .xlsx |
| **PDF** | Printed reports, formal documents | pdfkit | .pdf |
| **CSV** | Simple data import/export | Built-in | .csv |
| **Images** | Photo documents, scanned files | N/A | .png, .jpg |

---

## Excel Export Utility

### Overview

The system provides an **ExcelExportUtility** for generating Excel reports from data.

### Features

- Export to .xlsx format
- Custom column headers and widths
- Title and formatting support
- Pre-built templates for common exports

### Export Functions

| Function | Description |
|----------|-------------|
| `exportRequisitions()` | Export requisitions to Excel |
| `exportProjects()` | Export projects to Excel |
| `exportAssets()` | Export assets to Excel |
| `exportComplaints()` | Export complaints to Excel |
| `exportToBuffer()` | Generic export to buffer |

### Usage Example

```typescript
import { ExcelExportUtility } from '../utils/excelExport.js';

const data = await RequisitionModel.findAll();
const buffer = await ExcelExportUtility.exportRequisitions(data);
res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
res.setHeader('Content-Disposition', 'attachment; filename="requisitions.xlsx"');
res.send(buffer);
```

---

## PDF Export Utility

### Overview

The system provides a **PDFExportUtility** for generating PDF reports from data.

### Features

- Export to .pdf format
- Professional formatting with headers/footers
- Table layouts with alternating row colors
- Automatic page breaks for large datasets
- Pre-built templates for common reports

### Export Functions

| Function | Description |
|----------|-------------|
| `exportRequisitions()` | Export requisitions to PDF |
| `exportProjects()` | Export projects to PDF |
| `exportAssets()` | Export assets to PDF |
| `exportComplaints()` | Export complaints to PDF |
| `exportToBuffer()` | Generic PDF export |

### Usage Example

```typescript
import { PDFExportUtility } from '../utils/pdfExport.js';

const data = await RequisitionModel.findAll();
const buffer = await PDFExportUtility.exportRequisitions(data);
res.setHeader('Content-Type', 'application/pdf');
res.setHeader('Content-Disposition', 'attachment; filename="requisitions.pdf"');
res.send(buffer);
```

---

## File Viewing & Downloads

### Overview

The **FileUtility** handles viewing and downloading uploaded files.

### Supported File Types

| Type | Viewable Inline | Downloadable |
|------|-----------------|--------------|
| PDF (.pdf) | ✓ | ✓ |
| Images (.png, .jpg, .jpeg) | ✓ | ✓ |
| GIF (.gif) | ✓ | ✓ |
| SVG (.svg) | ✓ | ✓ |
| Text (.txt) | ✓ | ✓ |
| Documents (.doc, .docx) | - | ✓ |
| Spreadsheets (.xls, .xlsx) | - | ✓ |
| Other | - | ✓ |

### File API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/files/projects/:id/:filename` | View project file |
| GET | `/api/files/projects/:id/:filename/download` | Download project file |
| GET | `/api/files/assets/:id/:filename` | View asset file |
| GET | `/api/files/assets/:id/:filename/download` | Download asset file |
| GET | `/api/files/complaints/:id/:filename` | View complaint file |
| GET | `/api/files/payments/:id/:filename` | View payment file |

### Access Control

- **Admin**: Can access all files
- **Department Users**: Can only access files from their department
- **Authentication**: All file operations require valid JWT token
