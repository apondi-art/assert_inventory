# KatIMS System Analysis & Improvement Requirements

## Executive Summary

This document provides a comprehensive analysis of identified issues in the KatIMS system and outlines best practices for implementing improvements. The issues span across user management, role-based access control, requisition workflows, and authentication UX.

---

## 1. Finance Controller Requisition Visibility & Actions

### Current State Analysis

**Backend Implementation:**
- Location: `backend/src/services/requisition.service.ts` (lines 122-124)
- Finance controllers already have visibility to ALL requisitions regardless of department:
  ```typescript
  // Finance Controller sees all requisitions (same as admin)
  if (user.staffRoles?.includes('FINANCE_CONTROLLER')) {
    return RequisitionModel.findAll(query.status);
  }
  ```

**Frontend Implementation:**
- Location: `frontend/components/Sidebar.tsx` (lines 152, 155-174)
- Sidebar correctly shows requisitions for finance controllers:
  ```typescript
  const showRequisitions = isAdmin || isDeptHead || isFinanceController || hasProjectRole;
  ```

**Auth Context:**
- Location: `frontend/contexts/AuthContext.tsx` (line 126)
- Finance controller role is properly detected:
  ```typescript
  const isFinanceController = user?.staffRoles?.includes('FINANCE_CONTROLLER') ?? false;
  ```

### Current Capabilities

Finance controllers can currently:
1. ✅ View all requisitions in sidebar
2. ✅ See all requisitions in the list (all departments)
3. ✅ Access finance action modal (accept/reject)
4. ✅ Mark implementations as complete

### Identified Issues

1. **Sidebar Visibility Logic**: While `isFinanceController` is checked in `showRequisitions`, ensure the role is being correctly populated in the JWT token and user object.

2. **Role Assignment Gap**: Finance controllers need the `FINANCE_CONTROLLER` role explicitly assigned during invitation or staff management.

3. **Missing Department Context**: When finance controllers view requisitions from other departments, the department name should be clearly visible in the table.

### Best Practice Recommendations

#### 1.1 Verify Finance Controller Role Assignment

Ensure finance controllers are assigned the role properly:

```typescript
// When inviting a finance controller
const inviteData = {
  email: 'finance@example.com',
  department_id: 'dept-uuid', // Can be any department or null for cross-department access
  position: 'officer',
  roles: ['FINANCE_CONTROLLER', 'OFFICER'] // Must include FINANCE_CONTROLLER
};
```

#### 1.2 Enhanced Requisition Table for Finance Controllers

Update the requisition table to show department context for finance controllers:

```typescript
// In UserRequisitionsPage component
<RequisitionTable
  requisitions={requisitions}
  showDepartment={isFinanceController || isAdmin} // Show department column for finance controllers
  // ... other props
/>
```

#### 1.3 Add Finance Controller Dashboard Widget

Create a dedicated view showing:
- Requisitions pending finance review (status: 'reviewed')
- Requisitions in implementation phase
- Quick action buttons for finance operations

### Files to Modify

**Backend:**
- `backend/src/services/requisition.service.ts` - Already supports finance visibility (lines 122-124)

**Frontend:**
- `frontend/contexts/AuthContext.tsx` - Verify `isFinanceController` detection (line 126)
- `frontend/components/Sidebar.tsx` - Verify sidebar shows requisitions (lines 152, 155-174)
- `frontend/app/dashboard/user/requisitions/page.tsx` - Show department column for finance controllers
- `frontend/components/requisitions/RequisitionTable.tsx` - Add `showDepartment` prop support

**Database:**
- Ensure users have `FINANCE_CONTROLLER` role in staff.roles

---

## 2. User Deactivation System (Replace Soft Delete)

### Current State Analysis

**Current Implementation:**
- Location: `backend/src/services/staff.service.ts` (lines 213-270)
- Current behavior: "Remove" staff performs soft delete:
  - Marks user as inactive: `is_active = false`
  - Clears department association: `department_id = null`
  - Deletes staff record
  - Logs deletion for audit

**Current User List Display:**
- Location: `frontend/app/dashboard/admin/staff/page.tsx` (lines 255-298)
- Only shows ACTIVE staff members
- Shows "Active" badge for all listed users
- No visibility into inactive users

**Login Blocking:**
- Location: `backend/src/services/auth.service.ts` (lines 165-167)
- Inactive users cannot login:
  ```typescript
  if (!user.is_active) {
    throw { status: 401, message: 'Account is deactivated' };
  }
  ```

- Location: `backend/src/middleware/auth.middleware.ts` (line 33)
- Token validation also checks `is_active: true`

### Identified Issues

1. **No Toggle UI**: Currently only have "Remove" (trash icon) which permanently deactivates
2. **No User Reactivation**: Once deactivated, users cannot be easily reactivated by admin
3. **Hidden Inactive Users**: Inactive users are not visible in the admin panel
4. **Invitation-Based Reactivation**: Current reactivation requires sending a new invitation

### Best Practice Recommendations

#### 2.1 Replace Delete with Activate/Deactivate Toggle

**Frontend Changes - Staff Table:**

Replace the trash icon with a toggle switch:

```typescript
// In staff/page.tsx, replace lines 288-294:
<button
  onClick={() => handleToggleActive(member)}
  className={`rounded-md p-1.5 transition-colors ${
    member.is_active 
      ? 'text-emerald-500 hover:bg-emerald-50' 
      : 'text-slate-400 hover:bg-amber-50 hover:text-amber-600'
  }`}
  title={member.is_active ? 'Deactivate user' : 'Activate user'}
>
  {member.is_active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
</button>
```

**Backend Changes - New Endpoint:**

Add a toggle activation endpoint in `backend/src/routes/staff.routes.ts`:

```typescript
router.patch('/:id/toggle-active', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    
    const result = await StaffService.toggleActive(id, is_active, req.user!.id);
    res.json({ message: `User ${is_active ? 'activated' : 'deactivated'} successfully`, user: result });
  } catch (error) {
    // error handling
  }
});
```

**Service Implementation:**

```typescript
// In StaffService:
async toggleActive(userId: string, isActive: boolean, performedBy: string) {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw { status: 404, message: 'User not found' };
  }

  await UserModel.update(userId, {
    is_active: isActive,
    updated_at: new Date()
  });

  // Log the activation/deactivation
  await db('user_activation_log').insert({
    user_id: userId,
    is_active: isActive,
    performed_by: performedBy,
    performed_at: new Date()
  });

  return UserModel.findById(userId);
}
```

#### 2.2 Add Filter for Active/Inactive Users

Add tabs or filter in admin staff management:

```typescript
// In staff/page.tsx
const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('active');

const filteredStaff = staff.filter(member => {
  if (activeFilter === 'active') return member.is_active !== false;
  if (activeFilter === 'inactive') return member.is_active === false;
  return true;
});

// Add filter UI
<div className="flex gap-2 mb-4">
  <button onClick={() => setActiveFilter('active')} className={...}>Active</button>
  <button onClick={() => setActiveFilter('inactive')} className={...}>Inactive</button>
  <button onClick={() => setActiveFilter('all')} className={...}>All</button>
</div>
```

#### 2.3 Update Staff Listing to Include Inactive Users

Modify `StaffService.findAll()` to include inactive users with their status:

```typescript
// Current query only joins with staff table (active users)
// Modify to include all users with their staff info

async findAll(user: { id: string; role: string; staffRoles?: string[] }): Promise<StaffWithUserInfo[]> {
  if (!isAdmin) throw { status: 403, message: 'Access denied' };

  const users = await db('users')
    .select(
      'users.id as user_id',
      'users.full_name',
      'users.email',
      'users.phone',
      'users.role as user_role',
      'users.is_active',
      'staff.id as staff_id',
      'staff.department_id',
      'staff.is_head',
      'staff.roles',
      'departments.name as department_name'
    )
    .leftJoin('staff', 'users.id', 'staff.user_id')
    .leftJoin('departments', 'staff.department_id', 'departments.id')
    .orderBy('users.is_active', 'desc') // Active users first
    .orderBy('users.full_name');

  return users.map(u => ({
    id: u.staff_id,
    user_id: u.user_id,
    department_id: u.department_id,
    is_head: u.is_head,
    roles: u.roles ? JSON.parse(u.roles) : [],
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    user_role: u.user_role,
    department_name: u.department_name,
    is_active: u.is_active
  }));
}
```

#### 2.4 Database Migration

Create migration to add activation log table:

```sql
-- Add user activation log
CREATE TABLE IF NOT EXISTS user_activation_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL,
    performed_by UUID REFERENCES users(id),
    performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reason TEXT
);

CREATE INDEX idx_user_activation_log_user_id ON user_activation_log(user_id);
CREATE INDEX idx_user_activation_log_performed_at ON user_activation_log(performed_at);
```

### Files to Modify

**Backend:**
- `backend/src/services/staff.service.ts` - Add `toggleActive()` method (around line 270)
- `backend/src/routes/staff.routes.ts` - Add PATCH `/:id/toggle-active` endpoint
- `backend/src/models/Staff.ts` - Update `findAll()` to include inactive users

**Frontend:**
- `frontend/app/dashboard/admin/staff/page.tsx` - Replace delete button with toggle, add filter tabs (lines 288-294)
- `frontend/lib/api/staff.api.ts` - Add `toggleActive()` API method
- `frontend/lib/types.ts` - Add `is_active` field to Staff interface

**Database:**
- Create migration: `backend/src/migrations/XXX_add_user_activation_log.ts`
- SQL: Create `user_activation_log` table with indexes

---

## 3. User Department Transfer

### Current State Analysis

**Current Limitation:**
- Users are tied to a single department through:
  1. `users.department_id` field
  2. `staff` table records with department associations
- No mechanism exists to transfer users between departments
- Admin can only remove and re-invite users to different departments

**Current Staff Schema:**
```sql
CREATE TABLE staff (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    position VARCHAR(255),
    is_head BOOLEAN DEFAULT false,
    roles JSONB,
    UNIQUE(user_id, department_id) -- User can only be in one department
);
```

### Important Note: Admin Users Cannot Be Transferred

**Admins are system-level users** and exist outside the department structure. They:
- Do not have staff records in the `staff` table
- Cannot be transferred between departments
- Should be excluded from the transfer functionality

**Implementation:**
```typescript
// Frontend: Filter out admins from staff list
const nonAdminStaff = staff.filter(member => member.user_role !== 'admin');

// Backend: Verify user is not admin before transfer
if (user.role === 'admin') {
  throw { status: 403, message: 'Admin users cannot be transferred' };
}
```

### Best Practice Recommendations

#### 3.1 Add Department Transfer UI

Add transfer functionality to admin staff management:

```typescript
// Add to staff/page.tsx state
const [transferMember, setTransferMember] = useState<Staff | null>(null);
const [transferTargetDept, setTransferTargetDept] = useState<string>('');

// Add transfer button in actions column
<button
  onClick={() => setTransferMember(member)}
  className="rounded-md p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors"
  title="Transfer to another department"
>
  <ArrowRightLeft className="h-4 w-4" />
</button>

// Transfer dialog
<Dialog open={!!transferMember} onOpenChange={() => setTransferMember(null)}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Transfer Staff Member</DialogTitle>
      <DialogDescription>
        Move {transferMember?.full_name} to a different department
      </DialogDescription>
    </DialogHeader>
    <div className="space-y-4 mt-4">
      <div>
        <Label>Current Department</Label>
        <p className="text-sm text-slate-600">{transferMember?.department_name}</p>
      </div>
      <div>
        <Label>Target Department</Label>
        <select
          value={transferTargetDept}
          onChange={(e) => setTransferTargetDept(e.target.value)}
          className="select-field"
        >
          <option value="">Select department...</option>
          {departments
            .filter(d => d.id !== transferMember?.department_id)
            .map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
        </select>
      </div>
    </div>
    <DialogFooter className="mt-5">
      <Button variant="outline" onClick={() => setTransferMember(null)}>Cancel</Button>
      <Button onClick={handleTransfer} disabled={!transferTargetDept}>
        Transfer User
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

#### 3.2 Backend Transfer Implementation

Add transfer endpoint in staff routes:

```typescript
router.post('/:id/transfer', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params; // staff record id
    const { target_department_id, new_roles } = req.body;
    
    const result = await StaffService.transfer(id, target_department_id, new_roles, req.user!.id);
    res.json({ message: 'User transferred successfully', staff: result });
  } catch (error) {
    // error handling
  }
});
```

Implement transfer service:

```typescript
async transfer(staffId: string, targetDepartmentId: string, newRoles: StaffRole[], performedBy: string) {
  const staff = await StaffModel.findById(staffId);
  if (!staff) {
    throw { status: 404, message: 'Staff member not found' };
  }

  const targetDept = await DepartmentModel.findById(targetDepartmentId);
  if (!targetDept) {
    throw { status: 404, message: 'Target department not found' };
  }

  await db.transaction(async (trx) => {
    // Log the transfer
    await trx('staff_transfer_log').insert({
      staff_id: staffId,
      user_id: staff.user_id,
      from_department_id: staff.department_id,
      to_department_id: targetDepartmentId,
      old_roles: JSON.stringify(staff.roles),
      new_roles: JSON.stringify(newRoles),
      performed_by: performedBy,
      transferred_at: new Date()
    });

    // Update staff record
    await trx('staff')
      .where({ id: staffId })
      .update({
        department_id: targetDepartmentId,
        roles: JSON.stringify(newRoles),
        is_head: false, // Reset head status in new department
        updated_at: new Date()
      });

    // Update user's primary department
    await trx('users')
      .where({ id: staff.user_id })
      .update({
        department_id: targetDepartmentId,
        updated_at: new Date()
      });
  });

  return StaffModel.findById(staffId);
}
```

#### 3.3 Database Migration for Transfer Logging

```sql
CREATE TABLE staff_transfer_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    staff_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    from_department_id UUID REFERENCES departments(id),
    to_department_id UUID NOT NULL REFERENCES departments(id),
    old_roles JSONB,
    new_roles JSONB,
    performed_by UUID REFERENCES users(id),
    transferred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_staff_transfer_log_user_id ON staff_transfer_log(user_id);
CREATE INDEX idx_staff_transfer_log_transferred_at ON staff_transfer_log(transferred_at);
```

### Files to Modify

**Backend:**
- `backend/src/services/staff.service.ts` - Add `transfer()` method
- `backend/src/routes/staff.routes.ts` - Add POST `/:id/transfer` endpoint

**Frontend:**
- `frontend/app/dashboard/admin/staff/page.tsx` - Add transfer button and dialog
- `frontend/lib/api/staff.api.ts` - Add `transfer()` API method

**Database:**
- Create migration: `backend/src/migrations/XXX_add_staff_transfer_log.ts`
- SQL: Create `staff_transfer_log` table with indexes

---

## 4. Default User Role Assignment

### Current State Analysis

**Current Issue:**
- Location: `frontend/app/dashboard/admin/staff/page.tsx` (lines 146, 479)
- When inviting a user without a department, validation requires at least one role
- Error: "Select at least one role" appears

**Current Flow:**
1. Admin invites user without department
2. No department selected → `department_id` is empty
3. Roles selection is required
4. If no roles selected → validation error

**Root Cause:**
- Line 479: `{formData.roles.length === 0 && <p className="text-xs text-red-500">Select at least one role</p>}`
- Backend also validates roles in `StaffService.invite()` (lines 75-88)

### Best Practice Recommendations

#### 4.1 Auto-Assign OFFICER Role by Default

**Frontend Changes:**

```typescript
// In staff/page.tsx, modify formData initialization:
const [formData, setFormData] = useState({
  email: '',
  department_id: '',
  position: 'officer',
  roles: ['OFFICER'] as StaffRole[], // Default role
});

// Update handleSubmit to ensure OFFICER is always included:
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  setIsSubmitting(true);
  setError('');
  setSuccess('');
  try {
    const isAdmin = formData.position === 'admin';
    
    // Ensure OFFICER role is included if not admin and not dept_head
    const finalRoles = isAdmin 
      ? [] 
      : formData.position === 'dept_head'
        ? ['dept_head', ...(formData.roles.filter(r => r !== 'dept_head'))]
        : formData.roles.length > 0 
          ? formData.roles 
          : ['OFFICER']; // Default to OFFICER

    await staffApi.invite({
      email: formData.email,
      department_id: isAdmin ? undefined : formData.department_id || undefined,
      position: formData.position,
      roles: finalRoles,
    });
    // ... rest of handler
  } catch (err) {
    // ... error handling
  }
};
```

**Backend Changes:**

```typescript
// In StaffService.invite(), add default role assignment:
const resolvedRoles = roles && roles.length > 0 
  ? roles 
  : position === 'admin' 
    ? [] 
    : ['OFFICER']; // Default to OFFICER for non-admin users

// Validate roles only if department is provided or for admin
if (!isAdmin && department_id) {
  // existing validation
}
```

#### 4.2 UI Improvements

Update role selection UI to show OFFICER as pre-selected:

```typescript
// In the roles selection section:
<div className="space-y-2">
  <Label>Roles</Label>
  <p className="text-xs text-slate-400">
    {formData.position === 'dept_head' 
      ? 'Department Head automatically includes all roles'
      : 'OFFICER is assigned by default. Select additional roles as needed.'
    }
  </p>
  <div className="grid grid-cols-2 gap-2">
    {availableRoles
      .filter(role => role !== 'OFFICER') // Don't show OFFICER as it's default
      .map((role) => (
        <label key={role} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
          <input
            type="checkbox"
            checked={formData.roles.includes(role)}
            onChange={(e) => setFormData(prev => ({
              ...prev,
              roles: e.target.checked 
                ? [...prev.roles, role] 
                : prev.roles.filter(r => r !== role)
            }))}
            className="rounded border-slate-300"
          />
          {role}
        </label>
      ))}
  </div>
</div>
```

#### 4.3 Update Type Definition

Ensure default role handling in types:

```typescript
// In frontend/lib/types.ts
export const DEFAULT_STAFF_ROLE: StaffRole = 'OFFICER';

export interface Staff {
  id: string;
  user_id: string;
  department_id: string;
  position?: string;
  is_head: boolean;
  roles: StaffRole[]; // Always has at least OFFICER
  // ... other fields
}
```

### Files to Modify

**Backend:**
- `backend/src/services/staff.service.ts` - Update `invite()` method to default to OFFICER role (lines 75-88)

**Frontend:**
- `frontend/app/dashboard/admin/staff/page.tsx` - Update form initialization and validation (lines 47, 479, 146)
- `frontend/lib/types.ts` - Add DEFAULT_STAFF_ROLE constant and update Staff interface

**No Database Changes Required**

---

## 5. Persistent Login Error Messages

### Current State Analysis

**Current Implementation:**
- Location: `frontend/app/login/page.tsx` (lines 27-28, 38-48)
- Error state is cleared on every submit attempt
- Error disappears when user starts typing or on successful login

```typescript
const [error, setError] = useState('');

const onSubmit = async (data: LoginForm) => {
  setIsLoading(true);
  setError(''); // Error cleared immediately
  try {
    await login(data.email, data.password, redirectUrl);
  } catch (err) {
    const error = err as { response?: { data?: { error?: string } } };
    setError(error.response?.data?.error || 'Login failed. Please try again.');
  } finally {
    setIsLoading(false);
  }
};
```

**Issue:**
- Error message appears briefly then disappears
- User doesn't have time to read the error
- Poor UX for authentication failures

### Best Practice Recommendations

#### 5.1 Persist Error Until Explicit Action

**Option A: Error persists until field change**

```typescript
const [error, setError] = useState('');
const [hasAttemptedLogin, setHasAttemptedLogin] = useState(false);

const onSubmit = async (data: LoginForm) => {
  setIsLoading(true);
  setHasAttemptedLogin(true);
  // Don't clear error here
  
  try {
    await login(data.email, data.password, redirectUrl);
  } catch (err) {
    const error = err as { response?: { data?: { error?: string } } };
    setError(error.response?.data?.error || 'Login failed. Please try again.');
  } finally {
    setIsLoading(false);
  }
};

// Clear error only when user modifies form
const handleFieldChange = (field: keyof LoginForm, value: string) => {
  if (hasAttemptedLogin && error) {
    setError('');
    setHasAttemptedLogin(false);
  }
  // Update form value
};
```

**Option B: Error with dismiss button (Recommended)**

```typescript
const [error, setError] = useState<string | null>(null);

const onSubmit = async (data: LoginForm) => {
  setIsLoading(true);
  try {
    await login(data.email, data.password, redirectUrl);
  } catch (err) {
    const error = err as { response?: { data?: { error?: string } } };
    setError(error.response?.data?.error || 'Login failed. Please try again.');
  } finally {
    setIsLoading(false);
  }
};

// Error display with dismiss button:
{error && (
  <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg border border-red-100 flex items-start justify-between">
    <span>{error}</span>
    <button 
      onClick={() => setError(null)}
      className="text-red-400 hover:text-red-600 ml-2"
    >
      <X className="h-4 w-4" />
    </button>
  </div>
)}
```

**Option C: Error persists with auto-dismiss timeout**

```typescript
const [error, setError] = useState('');
const errorTimeoutRef = useRef<NodeJS.Timeout>();

const onSubmit = async (data: LoginForm) => {
  setIsLoading(true);
  
  // Clear previous timeout
  if (errorTimeoutRef.current) {
    clearTimeout(errorTimeoutRef.current);
  }
  
  try {
    await login(data.email, data.password, redirectUrl);
    setError(''); // Clear on success
  } catch (err) {
    const error = err as { response?: { data?: { error?: string } } };
    setError(error.response?.data?.error || 'Login failed. Please try again.');
    
    // Auto-dismiss after 10 seconds
    errorTimeoutRef.current = setTimeout(() => {
      setError('');
    }, 10000);
  } finally {
    setIsLoading(false);
  }
};

useEffect(() => {
  return () => {
    if (errorTimeoutRef.current) {
      clearTimeout(errorTimeoutRef.current);
    }
  };
}, []);
```

#### 5.2 Enhanced Error Display

Add visual indicators and helpful actions:

```typescript
{error && (
  <div className="p-4 text-sm bg-red-50 rounded-lg border border-red-100 animate-in fade-in slide-in-from-top-2">
    <div className="flex items-start gap-3">
      <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-medium text-red-800">Authentication Failed</p>
        <p className="text-red-600 mt-1">{error}</p>
        
        {error.includes('credentials') && (
          <div className="mt-3 flex gap-2">
            <Link 
              href="/forgot-password" 
              className="text-xs text-red-700 underline hover:text-red-900"
            >
              Forgot password?
            </Link>
            <span className="text-red-300">|</span>
            <button 
              onClick={() => setError('')}
              className="text-xs text-red-700 underline hover:text-red-900"
            >
              Try again
            </button>
          </div>
        )}
      </div>
      <button 
        onClick={() => setError('')}
        className="text-red-400 hover:text-red-600"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  </div>
)}
```

### Files to Modify

**Frontend:**
- `frontend/app/login/page.tsx` - Remove `setError('')` from onSubmit, add error dismissal (lines 27-28, 38-48)

**No Backend Changes Required**

---

## 6. Requisition Completion Workflow

### Overview

The completion workflow finalizes the entire requisition lifecycle, transitioning from implementation phase to completed status.

### Status Flow

```
initiated → submitted → reviewed → pending_approval → awarded → implementation → completed
```

### Completion Action Details

**Who Can Mark Complete:** Finance Controller (`FINANCE_CONTROLLER` role)

**When:** Only when requisition status is `implementation`

**What Happens:** When Finance marks implementation complete, it **completes the ENTIRE requisition**. This is the terminal state of the workflow.

**Fields Updated on Completion:**

| Field | Value |
|-------|-------|
| `status` | `completed` |
| `implementation_completed_by` | ID of the Finance Controller |
| `implementation_completed_at` | Timestamp (current date/time) |
| `implementation_completion_reason` | User-provided reason text |
| `implementation_completion_files` | Attached file references (nullable) |

### Backend Implementation

Location: `backend/src/services/requisition.service.ts` (lines 452-467)

```typescript
if (action === 'mark_complete') {
  if (existing.status !== 'implementation') {
    throw { status: 400, message: 'Can only mark complete for requisitions in implementation' };
  }

  await RequisitionModel.update(id, {
    status: 'completed',
    implementation_completed_by: userId,
    implementation_completed_at: new Date(),
    implementation_completion_reason: reason,
    implementation_completion_files: files || null,
  } as UpdateRequisitionInput);

  await RequisitionModel.addAudit(id, 'IMPLEMENTATION_COMPLETED', userId, { reason });
  return RequisitionModel.findById(id);
}
```

### Frontend Implementation

Location: `frontend/components/requisitions/ActionModals.tsx` (lines 223-241)

The `MarkCompleteModal` component provides the UI for Finance Controllers to mark implementations complete with a reason dialog.

### Important Notes

1. **Terminal State:** Once marked complete, the requisition cannot be modified further
2. **Audit Trail:** The completion is logged with the reason for compliance
3. **No Reversal:** There is no built-in mechanism to reverse a completed status (requires database intervention)
4. **Access Control:** Only Finance Controllers with the `FINANCE_CONTROLLER` role can perform this action

### Files to Modify

**Backend:**
- `backend/src/services/requisition.service.ts` - Already supports mark complete (lines 452-467)

**Frontend:**
- `frontend/components/requisitions/ActionModals.tsx` - MarkCompleteModal component (lines 223-241)
- `frontend/app/dashboard/user/requisitions/page.tsx` - Handle mark complete action

**No Database Changes Required**

---

## Implementation Priority

### Phase 1: Critical Fixes (Immediate)
1. **Persistent Login Errors** - Quick UX win
2. **Default OFFICER Role** - Prevents invitation errors

### Phase 2: User Management (Week 1-2)
3. **Activate/Deactivate Toggle** - Replace delete functionality
4. **Show Inactive Users** - Admin visibility into user status

### Phase 3: Advanced Features (Week 2-3)
5. **Department Transfer** - User mobility between departments
6. **Finance Controller Verification** - Ensure role works across all requisitions

### Phase 4: Workflow Improvements (Week 3-4)
7. **Rejected Status** - Replace return-to-initiated with proper rejected status
8. Enhanced error messages with context
9. Audit logging improvements

### Phase 5: Polish (Ongoing)
10. UI/UX refinements
11. Performance optimizations

---

## Testing Checklist

### Finance Controller
- [ ] Finance controller can see all requisitions from all departments
- [ ] Finance controller can perform actions on any requisition
- [ ] Department column visible for finance controller
- [ ] Sidebar shows Requisitions menu for finance controller

### User Activation
- [ ] Admin can deactivate user (toggle off)
- [ ] Deactivated user cannot login
- [ ] Deactivated user token is rejected
- [ ] Admin can reactivate user (toggle on)
- [ ] Reactivated user can login normally
- [ ] Inactive users visible in admin panel

### Department Transfer
- [ ] Admin can transfer user between departments
- [ ] User's old department access is removed
- [ ] User's new department access is granted
- [ ] Transfer is logged in audit trail
- [ ] User's department_id is updated

### Default Role
- [ ] User invited without department gets OFFICER role
- [ ] User invited without roles gets OFFICER role
- [ ] Department head gets dept_head + OFFICER roles
- [ ] Admin gets no staff roles (system-level only)

### Login Errors
- [ ] Error persists after failed login
- [ ] Error can be dismissed by user
- [ ] Error clears on successful login
- [ ] Error includes helpful actions (forgot password, etc.)

### Rejected Status
- [ ] Review rejection sets status to 'rejected'
- [ ] Finance rejection sets status to 'rejected'
- [ ] Admin rejection sets status to 'rejected'
- [ ] Initiator can edit rejected requisitions
- [ ] Initiator can resubmit rejected requisitions
- [ ] Rejected status shows in red in the UI
- [ ] Rejection reason is visible on rejected items
- [ ] Rejected count shows in KPI cards
- [ ] Audit trail shows correct rejection actions

---

## Files to Modify

### Backend
1. `backend/src/services/staff.service.ts` - Add toggleActive, transfer methods
2. `backend/src/routes/staff.routes.ts` - Add toggle-active, transfer endpoints
3. `backend/src/services/auth.service.ts` - Verify deactivated user handling
4. `backend/src/middleware/auth.middleware.ts` - Already checks is_active
5. `backend/src/services/requisition.service.ts` - Update rejection methods to use 'rejected' status
6. `backend/src/models/Requisition.ts` - Add 'rejected' to RequisitionStatus type
7. `backend/src/controllers/requisition.controller.ts` - Update validation for rejected status

### Frontend
1. `frontend/app/dashboard/admin/staff/page.tsx` - Replace delete with toggle, add transfer
2. `frontend/app/login/page.tsx` - Persistent error messages
3. `frontend/lib/api/staff.api.ts` - Add toggleActive, transfer API methods
4. `frontend/components/Sidebar.tsx` - Verify finance controller navigation
5. `frontend/lib/types.ts` - Add 'rejected' to RequisitionStatus type
6. `frontend/app/dashboard/user/requisitions/page.tsx` - Update edit/submit logic for rejected status
7. `frontend/components/requisitions/RequisitionTable.tsx` - Add rejected status styling
8. `frontend/components/requisitions/ActivityLog.tsx` - Update rejection action labels

### Database
1. Create `user_activation_log` table
2. Create `staff_transfer_log` table
3. Update requisition status constraint to include 'rejected'
4. Optional: Add indexes for performance

---

## Security Considerations

1. **Only admins** can activate/deactivate users
2. **Only admins** can transfer users between departments
3. **Audit logging** for all activation/deactivation events
4. **Audit logging** for all department transfers
5. **Token invalidation** on deactivation (next API request will fail)
6. **Role validation** when transferring users (ensure roles exist in target department)

---

## 7. Rejected Status for Requisitions

### Current State Analysis

**Current Flow (Problematic):**
```
initiated → submitted → reviewed → pending_approval → awarded → implementation → completed
    ↑            ↓           ↓
  Return      Return      Return
  (reset)    (reset)     (reset)
```

When a requisition is rejected at any stage (review, finance, admin), it currently returns to `initiated` status. This causes confusion:
- Initiator cannot easily see which requisitions were rejected vs never submitted
- Status history is unclear
- No visual indicator that action is needed on rejected items

**Current Code Locations:**
- Finance rejection: `backend/src/services/requisition.service.ts:486-506` - Returns to `initiated`
- Admin rejection: `backend/src/services/requisition.service.ts:378-398` - Returns to `initiated`
- Review rejection: `backend/src/services/requisition.service.ts:326-344` - Returns to `initiated`

### Desired Flow

```
initiated → submitted → reviewed → pending_approval → awarded → implementation → completed
               ↓           ↓            ↓
           REJECTED ← REJECTED ← REJECTED
               ↓
         (Initiator edits)
               ↓
           submitted (resubmit)
```

### Required Changes

#### 7.1 Database Schema Update

Add `rejected` to the status enum:

```sql
-- Update CHECK constraint to include 'rejected'
ALTER TABLE requisitions 
DROP CONSTRAINT IF EXISTS requisitions_status_check;

ALTER TABLE requisitions 
ADD CONSTRAINT requisitions_status_check 
CHECK (status = ANY (ARRAY[
  'initiated'::text, 
  'submitted'::text, 
  'reviewed'::text, 
  'pending_approval'::text,
  'rejected'::text,      -- NEW
  'awarded'::text, 
  'implementation'::text, 
  'completed'::text
]));
```

#### 7.2 TypeScript Types Update

**Backend:**
```typescript
// backend/src/models/Requisition.ts
export type RequisitionStatus = 
  | 'initiated' 
  | 'submitted' 
  | 'reviewed' 
  | 'pending_approval'
  | 'rejected'  // NEW
  | 'awarded' 
  | 'implementation' 
  | 'completed';
```

**Frontend:**
```typescript
// frontend/lib/types.ts
export type RequisitionStatus = 
  | 'initiated' 
  | 'submitted' 
  | 'reviewed' 
  | 'pending_approval'
  | 'rejected'  // NEW
  | 'awarded' 
  | 'implementation' 
  | 'completed';
```

#### 7.3 Backend Service Updates

**Update all rejection methods to set status to 'rejected':**

```typescript
// In RequisitionService.rejectReview() (line 327)
// Change from:
status: 'initiated',
// To:
status: 'rejected',

// In RequisitionService.reject() - Admin rejection (line 380)
// Change from:
status: 'initiated',
// To:
status: 'rejected',

// In RequisitionService.financeAction() - Finance rejection (line 487)
// Change from:
status: 'initiated',
// To:
status: 'rejected',
```

#### 7.4 Edit Permission Updates

Allow editing in both `initiated` AND `rejected` statuses:

```typescript
// backend/src/services/requisition.service.ts (line 148)
// Change from:
const editableStatuses = ['initiated'];
// To:
const editableStatuses = ['initiated', 'rejected'];
```

#### 7.5 Submit Permission Updates

Allow resubmission from `rejected` status:

```typescript
// backend/src/services/requisition.service.ts (line 221)
// Change from:
if (existing.status !== 'initiated') {
  throw { status: 400, message: 'Can only submit initiated requisitions' };
}
// To:
if (!['initiated', 'rejected'].includes(existing.status)) {
  throw { status: 400, message: 'Can only submit initiated or rejected requisitions' };
}
```

#### 7.6 Frontend UI Updates

**Status Badge/Indicator:**

```typescript
// Add rejected status styling
const statusStyles = {
  initiated: 'bg-gray-100 text-gray-700',
  submitted: 'bg-blue-100 text-blue-700',
  reviewed: 'bg-purple-100 text-purple-700',
  pending_approval: 'bg-amber-100 text-amber-700',
  rejected: 'bg-red-100 text-red-700',  // NEW - Red styling
  awarded: 'bg-green-100 text-green-700',
  implementation: 'bg-indigo-100 text-indigo-700',
  completed: 'bg-emerald-100 text-emerald-700',
};

// Add rejected icon
const statusIcons = {
  // ... other icons
  rejected: <XCircle className="h-4 w-4" />,  // NEW
};
```

**Requisition Table - Filter/Show Rejected:**

```typescript
// Show rejected count in KPI cards
const rejected = requisitions.filter(r => r.status === 'rejected').length;

<div className="card-surface p-5 flex items-start gap-3">
  <div className="rounded-lg bg-red-50 p-2 shrink-0">
    <XCircle className="h-4 w-4 text-red-600" />
  </div>
  <div>
    <p className="text-xs text-slate-500">Rejected</p>
    <p className="mt-0.5 text-2xl font-bold text-slate-900">{rejected}</p>
  </div>
</div>
```

**Edit Button Visibility:**

```typescript
// Allow edit for both initiated and rejected
const canEdit = req.status === 'initiated' || req.status === 'rejected';
```

**Visual Indicator for Rejected Items:**

```typescript
// Show rejection reason prominently when status is rejected
{req.status === 'rejected' && req.rejection_reason && (
  <div className="mt-2 p-2 bg-red-50 border border-red-100 rounded text-sm text-red-700">
    <p className="font-medium">Rejected: {req.rejection_reason}</p>
    {req.rejected_by_name && (
      <p className="text-xs text-red-500 mt-1">
        By {req.rejected_by_name} on {formatDate(req.rejected_at)}
      </p>
    )}
  </div>
)}
```

#### 7.7 Audit Trail Updates

Update activity log to show rejection actions:

```typescript
// frontend/components/requisitions/ActivityLog.tsx
const actionLabels = {
  // ... other actions
  REVIEW_REJECTED: 'Rejected by Reviewer',
  FINANCE_REJECTED: 'Rejected by Finance',
  ADMIN_REJECTED: 'Rejected by Admin',
};
```

### Benefits of Rejected Status

1. **Clear Visibility** - Initiators can immediately see which requisitions need attention
2. **Better Filtering** - Can filter/view all rejected items separately
3. **Audit Trail** - Clear history of rejections vs initial submissions
4. **UX Improvement** - Red badge clearly indicates action required
5. **Reporting** - Can generate reports on rejection rates by stage

### Migration Notes

**For Existing Data:**
- Existing requisitions with rejection reasons but `initiated` status should remain as-is (historical data)
- New rejections will use the `rejected` status
- Consider a one-time migration script if you want to update historical rejected items

### Testing Checklist

- [ ] Review rejection sets status to 'rejected'
- [ ] Finance rejection sets status to 'rejected'
- [ ] Admin rejection sets status to 'rejected'
- [ ] Initiator can edit rejected requisitions
- [ ] Initiator can resubmit rejected requisitions
- [ ] Rejected status shows in red in the UI
- [ ] Rejection reason is visible on rejected items
- [ ] Rejected count shows in KPI cards
- [ ] Audit trail shows correct rejection actions

### Files to Modify

**Backend:**
- `backend/src/services/requisition.service.ts` - Update rejection methods to use 'rejected' status (lines 327, 380, 487)
- `backend/src/models/Requisition.ts` - Add 'rejected' to RequisitionStatus type
- `backend/src/controllers/requisition.controller.ts` - Update validation for rejected status

**Frontend:**
- `frontend/lib/types.ts` - Add 'rejected' to RequisitionStatus type
- `frontend/app/dashboard/user/requisitions/page.tsx` - Update edit/submit logic for rejected status
- `frontend/components/requisitions/RequisitionTable.tsx` - Add rejected status styling and filter
- `frontend/components/requisitions/ActivityLog.tsx` - Update rejection action labels

**Database:**
- Create migration: Update requisition status CHECK constraint to include 'rejected'
- SQL: `ALTER TABLE requisitions ADD CONSTRAINT ... CHECK (status = ANY (ARRAY[..., 'rejected', ...]))`

---

## Conclusion

These improvements will significantly enhance the user management experience and ensure proper role-based access control. The activate/deactivate toggle provides a safer alternative to deletion, department transfer enables organizational flexibility, and persistent error messages improve the authentication UX.

All changes maintain backward compatibility while adding new capabilities that align with real-world administrative workflows.
