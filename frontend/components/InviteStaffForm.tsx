'use client';

import { useState, useEffect } from 'react';
import { useForm, useWatch, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { staffApi, departmentApi } from '@/lib/api';
import { Department, StaffRole, STAFF_ROLES } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useAuth } from '@/contexts/AuthContext';

const inviteSchema = z.object({
  email: z.string().email(),
  position: z.enum(['admin', 'dept_head', 'officer'], {
    message: 'Please select a valid position',
  }),
  department_id: z.string().uuid().optional(),
  roles: z.array(z.string()).optional(),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

interface InviteStaffFormProps {
  initialDepartmentId?: string;
  allowedRoles?: StaffRole[];
  defaultRoles?: StaffRole[];
  defaultPosition?: 'admin' | 'dept_head' | 'officer';
  allowedPositions?: Array<'admin' | 'dept_head' | 'officer'>;
  onSuccess?: () => void;
  onFail?: (error: string) => void;
}

const ALL_POSITIONS = [
  { value: 'officer', label: 'Officer' },
  { value: 'dept_head', label: 'Department Head' },
  { value: 'admin', label: 'Admin' },
] as const;

export function InviteStaffForm({
  initialDepartmentId,
  allowedRoles,
  defaultRoles,
  defaultPosition,
  allowedPositions,
  onSuccess,
  onFail,
}: InviteStaffFormProps) {
  useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>(initialDepartmentId || '');
  const [availableRoles, setAvailableRoles] = useState<StaffRole[]>(allowedRoles || STAFF_ROLES);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      department_id: initialDepartmentId,
      roles: defaultRoles || [],
      position: defaultPosition || 'officer',
    },
  });

  const selectedRoles = useWatch({ control, name: 'roles', defaultValue: [] });
  const selectedPosition = useWatch({ control, name: 'position' });

  useEffect(() => {
    if (initialDepartmentId) {
      setSelectedDepartmentId(initialDepartmentId);
      setValue('department_id', initialDepartmentId);
    }
    if (defaultRoles && defaultRoles.length > 0) {
      setValue('roles', defaultRoles);
    }
  }, [initialDepartmentId, defaultRoles, setValue]);

  useEffect(() => {
    if (allowedRoles) {
      setAvailableRoles(allowedRoles);
      return;
    }
    const fetchDepartments = async () => {
      try {
        const { departments } = await departmentApi.list();
        setDepartments(departments);

        const targetDeptId = initialDepartmentId || selectedDepartmentId;
        if (targetDeptId) {
          const dept = departments.find((d: Department) => d.id === targetDeptId);
          setAvailableRoles(dept?.available_roles ?? STAFF_ROLES);
        }
      } catch {
        setError('Failed to fetch departments.');
      }
    };
    fetchDepartments();
  }, [initialDepartmentId, allowedRoles]);

  useEffect(() => {
    if (allowedRoles) return;
    if (selectedDepartmentId) {
      const dept = departments.find(d => d.id === selectedDepartmentId);
      setAvailableRoles(dept?.available_roles ?? STAFF_ROLES);
    } else {
      // No department selected — show all roles
      setAvailableRoles(STAFF_ROLES);
    }
  }, [selectedDepartmentId, departments, allowedRoles]);

  const onSubmit: SubmitHandler<InviteFormValues> = async (data) => {
    setIsLoading(true);
    setError(null);
    try {
      const department_id = data.position === 'admin'
        ? undefined
        : (initialDepartmentId || data.department_id || undefined);
      await staffApi.invite({
        email: data.email,
        department_id,
        position: data.position,
        roles: data.position === 'admin' ? [] : (data.roles as StaffRole[] ?? []),
      });
      onSuccess?.();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      const errorMessage = error.response?.data?.error || 'An unexpected error occurred.';
      setError(errorMessage);
      onFail?.(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDepartmentChange = (deptId: string) => {
    setSelectedDepartmentId(deptId);
    setValue('department_id', deptId || undefined);
    setValue('roles', []);
    if (deptId) {
      const dept = departments.find(d => d.id === deptId);
      setAvailableRoles(dept?.available_roles ?? STAFF_ROLES);
    } else {
      setAvailableRoles(STAFF_ROLES);
    }
  };

  const handleRoleToggle = (role: string) => {
    const currentRoles = selectedRoles ?? [];
    if (currentRoles.includes(role)) {
      setValue('roles', currentRoles.filter(r => r !== role));
    } else {
      setValue('roles', [...currentRoles, role]);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-lg">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" {...register('email')} />
        {errors.email && <p className="text-red-500 text-sm">{errors.email.message}</p>}
      </div>

      <div>
        <Label htmlFor="position">Position</Label>
        <select
          id="position"
          className="w-full p-2 border rounded"
          {...register('position')}
        >
          {ALL_POSITIONS
            .filter(p => !allowedPositions || allowedPositions.includes(p.value))
            .map(p => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))
          }
        </select>
        {errors.position && <p className="text-red-500 text-sm">{errors.position.message}</p>}
      </div>

      {selectedPosition !== 'admin' && !initialDepartmentId && (
        <div>
          <Label htmlFor="department_id">Department <span className="text-slate-400 font-normal">(optional)</span></Label>
          <select
            id="department_id"
            className="w-full p-2 border rounded"
            value={selectedDepartmentId}
            onChange={(e) => handleDepartmentChange(e.target.value)}
          >
            <option value="">No department (role-only)</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {selectedPosition !== 'admin' && !defaultRoles && (
        <div className="space-y-2">
          <Label>Additional Roles</Label>
          {!selectedDepartmentId && !initialDepartmentId && (
            <p className="text-xs text-slate-500">No department selected — showing all available roles</p>
          )}
          <p className="text-xs text-slate-400">OFFICER is assigned by default. Select additional roles only if needed.</p>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {availableRoles.filter(role => role !== 'OFFICER').map((role) => (
              <label key={role} className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  value={role}
                  checked={(selectedRoles ?? []).includes(role)}
                  onChange={() => handleRoleToggle(role)}
                  className="rounded border-border"
                />
                <span className="text-sm">{role}</span>
              </label>
            ))}
          </div>
          {errors.roles && <p className="text-red-500 text-sm">{errors.roles.message}</p>}
        </div>
      )}

      {error && <p className="text-red-500">{error}</p>}
      <Button type="submit" disabled={isLoading}>
        {isLoading ? 'Sending...' : 'Send Invitation'}
      </Button>
    </form>
  );
}
