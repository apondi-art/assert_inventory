# KatIMS Agentic Documentation

## 1. Requisition Reviewer Assignment

### How It Works

When a requisition is created, a reviewer must be assigned before it can proceed. The assignment is done via:

- **Endpoint:** `POST /requisitions/:id/assign-reviewer`
- **Controller:** `backend/src/controllers/requisition.controller.ts:168-204`
- **Service:** `backend/src/services/requisition.service.ts:195-233`
- **Frontend:** `frontend/components/requisitions/AssignReviewerModal.tsx`

### Who Appears in the Reviewer List

The reviewer selection list is populated by fetching staff from the same department as the requisition (`GET /staff/department/:department_id`), then filtered with these rules:

| Condition | Description |
|-----------|-------------|
| Same department | Must belong to the same department as the requisition |
| OFFICER role | Must have the `OFFICER` staff role |
| Not the initiator | Cannot be the person who submitted the requisition |
| Active staff | Must be an active staff member |

**Frontend filter (AssignReviewerModal.tsx):**
```typescript
const officersList = data.staff.filter((s: Staff) =>
  s.roles?.includes('OFFICER') && s.user_id !== initiatorId
);
```

**Backend validation (requisition.service.ts):**
- Verifies the selected reviewer has the `OFFICER` role before saving.
- Rejects assignment if the reviewer is the requisition initiator.

### Database Columns (requisitions table)

| Column | Type | Description |
|--------|------|-------------|
| `assigned_reviewer_id` | UUID | The reviewer assigned |
| `assigned_reviewer_at` | Timestamp | When the reviewer was assigned |
| `assigned_reviewer_by` | UUID | Who performed the assignment |

---

## 2. Default Role on Invitation

When a user is invited, the default staff role assigned is **OFFICER** unless the invitation explicitly specifies otherwise (e.g., `dept_head` or `admin`).

### Where This Is Enforced

**Backend service (`backend/src/services/staff.service.ts:83-85`):**
```typescript
const resolvedRoles = roles && roles.length > 0
  ? roles
  : ['OFFICER']; // Default to OFFICER
```

**Auth service on registration (`backend/src/services/auth.service.ts:116-119`):**
```typescript
if (role !== 'admin' && staffRoles.length === 0) {
    staffRoles = ['OFFICER'];
}
```

**Frontend note (`frontend/components/InviteStaffForm.tsx`):**
> "OFFICER is assigned by default. Select additional roles only if needed."

### Position vs Role Distinction

| Field | Values | Where stored |
|-------|--------|--------------|
| `position` | `admin`, `dept_head`, `officer` | `users.role` column |
| `roles` | `OFFICER`, `REVIEWER`, etc. | `staff.roles` JSON array |

Position is the user's primary access level; roles are functional permissions within the system (e.g., who can review requisitions).

---

## 3. Inviting Staff Without Pre-selecting a Permission

**Yes, it is possible** to invite a staff member without pre-selecting roles in most cases. The `roles` field is optional. The system defaults to `OFFICER` when no roles are provided.

### Validation Rules (backend/src/controllers/staff.controller.ts:9-30)

| Position | Department Required | Roles Required | Notes |
|----------|--------------------|--------------------|-------|
| `admin` | No | No | Fully optional — no dept or roles needed |
| `dept_head` | **Yes** | No | Department required; roles default to OFFICER |
| `officer` with department | No | No | Roles default to OFFICER |
| `officer` without department | — | **Yes** | Must provide at least department OR roles |

### Valid Invitation Examples (no roles pre-selected)

- Position: `admin`, Department: none, Roles: none → **Allowed**
- Position: `dept_head`, Department: selected, Roles: none → **Allowed** (defaults to OFFICER)
- Position: `officer`, Department: selected, Roles: none → **Allowed** (defaults to OFFICER)

### Invalid Invitation Example

- Position: `officer`, Department: none, Roles: none → **Rejected** — must provide department or roles

---

## Key File Reference

| Topic | File |
|-------|------|
| Reviewer assignment service | `backend/src/services/requisition.service.ts` |
| Reviewer assignment controller | `backend/src/controllers/requisition.controller.ts` |
| Reviewer modal (frontend) | `frontend/components/requisitions/AssignReviewerModal.tsx` |
| Reviewer DB migration | `backend/src/migrations/040_add_assigned_reviewer.ts` |
| Staff invitation validation | `backend/src/controllers/staff.controller.ts` |
| Staff invitation service | `backend/src/services/staff.service.ts` |
| Default role on registration | `backend/src/services/auth.service.ts` |
| Invite form (frontend) | `frontend/components/InviteStaffForm.tsx` |
