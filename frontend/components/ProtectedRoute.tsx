'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading, isAdmin, isDeptHead } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.push(`/login?redirect=${pathname}`);
      return;
    }

    if (allowedRoles && allowedRoles.length > 0) {
      const hasAccess = allowedRoles.some((role) => {
        if (role === 'admin') return isAdmin;
        if (role === 'dept_head') return isDeptHead;
        return user.role === role;
      });

      if (!hasAccess) {
        if (isAdmin) {
          router.push('/dashboard/admin');
        } else {
          router.push('/dashboard/user');
        }
      }
    }
  }, [user, isLoading, isAdmin, isDeptHead, router, pathname, allowedRoles]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return <>{children}</>;
}
