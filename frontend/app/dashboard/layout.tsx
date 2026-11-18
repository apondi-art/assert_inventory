'use client';

import { ReactNode } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={['admin', 'officer', 'dept_head']}>
      <div className="min-h-screen bg-background">
        <Sidebar />
        {/* Push content right of the fixed sidebar on md+ */}
        <main className="md:pl-64 overflow-x-hidden">
          {/* Mobile top spacer (hamburger button clearance) */}
          <div className="h-14 md:hidden" />
          <div className="mx-auto max-w-screen-xl px-4 py-6 sm:px-6 md:px-8 md:py-8">
            {children}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}
