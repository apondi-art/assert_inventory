'use client';

import { useState, useEffect } from 'react';
import { Staff } from '@/lib/types';
import { staffApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Loader2, UserCheck } from 'lucide-react';

interface AssignReviewerModalProps {
  departmentId: string;
  initiatorId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssign: (officerUserId: string) => void;
}

export function AssignReviewerModal({
  departmentId,
  initiatorId,
  open,
  onOpenChange,
  onAssign,
}: AssignReviewerModalProps) {
  const [officers, setOfficers] = useState<Staff[]>([]);
  const [selectedOfficerUserId, setSelectedOfficerUserId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchOfficers = async () => {
    try {
      setLoading(true);
      // Get staff from the department with OFFICER role
      const data = await staffApi.getByDepartment(departmentId);
      // Filter for officers only, excluding the initiator (can't review own requisition)
      const officersList = data.staff.filter((s: Staff) =>
        s.roles?.includes('OFFICER') && s.user_id !== initiatorId
      );
      setOfficers(officersList);
    } catch (err) {
      console.error('Failed to fetch officers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && departmentId) {
      fetchOfficers();
    }
  }, [open, departmentId]);

  const handleAssign = async () => {
    if (!selectedOfficerUserId) return;
    setSubmitting(true);
    try {
      await onAssign(selectedOfficerUserId);
      onOpenChange(false);
      setSelectedOfficerUserId('');
    } catch (err) {
      console.error('Failed to assign reviewer:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-blue-600" />
            Assign Reviewer
          </DialogTitle>
          <DialogDescription>
            Select an officer to review this requisition. They will receive a notification.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : officers.length === 0 ? (
            <div className="rounded-lg border border-slate-200 p-4 text-center">
              <p className="text-sm text-slate-600">No officers available in this department</p>
              <p className="text-xs text-slate-400 mt-1">
                Officers need to be assigned the OFFICER role first
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="text-sm font-medium text-slate-700">
                Select Officer:
              </label>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {officers.map((officer) => (
                  <div
                    key={officer.user_id}
                    onClick={() => setSelectedOfficerUserId(officer.user_id)}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedOfficerUserId === officer.user_id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="h-8 w-8 rounded-full bg-slate-200 flex items-center justify-center text-sm font-medium text-slate-600">
                      {officer.full_name?.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-900">
                        {officer.full_name}
                      </p>
                      <p className="text-xs text-slate-500">{officer.email}</p>
                    </div>
                    {selectedOfficerUserId === officer.user_id && (
                      <div className="h-4 w-4 rounded-full bg-blue-500 flex items-center justify-center">
                        <svg className="h-3 w-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssign}
              disabled={!selectedOfficerUserId || submitting || officers.length === 0}
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Assigning...
                </>
              ) : (
                'Assign Reviewer'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
