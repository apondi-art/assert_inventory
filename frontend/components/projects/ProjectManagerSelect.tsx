'use client';

import { useState, useEffect } from 'react';
import { UseFormSetValue, FieldErrors } from 'react-hook-form';
import { Staff } from '@/lib/types';

interface ProjectManagerSelectProps {
  staff: Staff[];
  setValue: UseFormSetValue<any>;
  errors: FieldErrors<any>;
  disabled?: boolean;
  initialManagerId?: string | null;
  initialManagerName?: string;
}

export function ProjectManagerSelect({
  staff,
  setValue,
  errors,
  disabled,
  initialManagerId,
  initialManagerName,
}: ProjectManagerSelectProps) {
  const [pmSelectValue, setPmSelectValue] = useState<string>(initialManagerId || '');

  useEffect(() => {
    if (initialManagerId) {
      setPmSelectValue(initialManagerId);
    } else if (initialManagerName) {
      const match = staff.find(s => s.full_name === initialManagerName);
      if (match) {
        setPmSelectValue(match.user_id);
      }
    }
  }, [initialManagerId, initialManagerName, staff]);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium mb-1.5 block">
        Project Manager <span className="text-red-500">*</span>
      </label>
      <select
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        value={pmSelectValue}
        disabled={disabled}
        onChange={(e) => {
          const val = e.target.value;
          setPmSelectValue(val);
          const s = staff.find(st => st.user_id === val);
          setValue('project_manager_id', val);
          setValue('project_manager_name', s?.full_name ?? '');
        }}
      >
        <option value="">— Select project manager —</option>
        {staff.length === 0 && (
          <option value="" disabled>No staff available</option>
        )}
        {staff.map(s => (
          <option key={s.id} value={s.user_id}>
            {s.full_name}{s.department_name ? ` (${s.department_name})` : ''}
          </option>
        ))}
      </select>
      
      {staff.length === 0 && (
        <p className="text-xs text-amber-600 mt-1">
          No staff members with IMPLEMENTATION_OFFICER role found. 
          Please assign this role to staff in Admin &gt; Staff section.
        </p>
      )}
      
      {errors.project_manager_name && (
        <p className="text-xs text-red-500 mt-1">{errors.project_manager_name.message as string}</p>
      )}
    </div>
  );
}
