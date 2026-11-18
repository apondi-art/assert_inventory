'use client';

import { useEffect, useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { staffApi } from '@/lib/api';
import { Staff } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';

export default function UserDepartmentPage() {
  const { isDeptHead } = useAuth();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStaff = async () => {
      if (!isDeptHead) {
        setError('You must be a department head to view this page');
        setIsLoading(false);
        return;
      }

      try {
        const myDepts = await staffApi.getMyDepartments();
        if (myDepts.staff.length === 0) {
          setError('You are not assigned to any department');
          setIsLoading(false);
          return;
        }

        const departmentId = myDepts.staff[0].department_id;
        const res = await staffApi.getByDepartment(departmentId);
        setStaff(res.staff);
      } catch (err) {
        console.error('Failed to fetch staff:', err);
        setError('Failed to load department staff');
      } finally {
        setIsLoading(false);
      }
    };
    fetchStaff();
  }, [isDeptHead]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">My Department</h1>
          <p className="text-muted-foreground">View staff in your department</p>
        </div>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Users className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">My Department</h1>
        <p className="text-muted-foreground">View staff in your department</p>
      </div>

      {staff.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Users className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No staff members in your department yet.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Department Staff ({staff.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 text-left text-sm font-medium">Name</th>
                    <th className="pb-3 text-left text-sm font-medium">Email</th>
                    <th className="pb-3 text-left text-sm font-medium">Role</th>
                    <th className="pb-3 text-left text-sm font-medium">Position</th>
                    <th className="pb-3 text-left text-sm font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => (
                    <tr key={member.id} className="border-b last:border-0">
                      <td className="py-3">{member.full_name}</td>
                      <td className="py-3 text-muted-foreground">{member.email}</td>
                      <td className="py-3 capitalize">
                        {member.user_role?.replace('_', ' ')}
                        {member.is_head && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-main/10 px-2 py-0.5 text-xs font-medium text-main">
                            Head
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-muted-foreground">{member.position || '-'}</td>
                      <td className="py-3">
                        <span className="inline-flex items-center rounded-full bg-green-500/10 px-2 py-0.5 text-xs font-medium text-green-500">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
