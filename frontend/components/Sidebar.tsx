'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  Users,
  LogOut,
  Menu,
  X,
  UserCog,
  UserPlus,
  FileText,
  FolderKanban,
  BarChart3,
  Activity,
  ChevronRight,
  AlertCircle,
  Package,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';
import { NotificationBell } from './NotificationBell';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const isActive = item.exact ? pathname === item.href : (pathname === item.href || pathname.startsWith(item.href + '/'));

  return (
    <Link
      href={item.href}
      className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
        isActive
          ? 'bg-main/15 text-main'
          : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
      }`}
    >
      <item.icon className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-main' : 'text-slate-500 group-hover:text-slate-300'}`} />
      <span className="flex-1">{item.label}</span>
      {isActive && <ChevronRight className="h-3 w-3 text-main opacity-60" />}
    </Link>
  );
}

function SidebarContent({
  navGroups,
  user,
  onLogout,
  onClose,
}: {
  navGroups: NavGroup[];
  user: { full_name: string; email: string; role: string; staffRoles?: string[] } | null;
  onLogout: () => void;
  onClose?: () => void;
}) {
  const initials = user?.full_name
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? 'U';

  return (
    <div className="flex h-full flex-col bg-slate-900">
      {/* Logo */}
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-main">
            <span className="text-xs font-bold text-white">K</span>
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-none">KatIMS</p>
            <p className="text-[10px] text-slate-500 leading-none mt-0.5">Municipal System</p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 md:hidden">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-6">
        {navGroups.map((group, gi) => (
          <div key={gi}>
            {group.label && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold text-slate-500">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map(item => (
                <NavLink key={item.href} item={item} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="border-t border-slate-800 p-4">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-main/20 text-xs font-bold text-main">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-200">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
            {user?.staffRoles && user.staffRoles.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {user.staffRoles.slice(0, 3).map(role => (
                  <span key={role} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-main/20 text-main">
                    {role.replace(/_/g, ' ')}
                  </span>
                ))}
                {user.staffRoles.length > 3 && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-700 text-slate-400">
                    +{user.staffRoles.length - 3}
                  </span>
                )}
              </div>
            )}
          </div>
          <NotificationBell />
        </div>
        <button
          onClick={onLogout}
          className="mt-2 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );
}

export function Sidebar() {
  const { user, isAdmin, isDeptHead, isFinanceController, hasComplaintAccess, hasProjectRole, hasAssetRole, logout } = useAuth();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const showRequisitions = isAdmin || isDeptHead || isFinanceController || hasProjectRole;
  const showProjects = isAdmin || isDeptHead || hasProjectRole;

  const coreGroup: NavGroup = {
    items: [
      {
        label: 'Dashboard',
        href: isAdmin ? '/dashboard/admin' : '/dashboard/user',
        icon: LayoutDashboard,
        exact: true,
      },
    ],
  };

  if (showRequisitions) {
    coreGroup.items.push({
      label: 'Requisitions',
      href: isAdmin ? '/dashboard/admin/requisitions' : '/dashboard/user/requisitions',
      icon: FileText,
    });
  }

  if (showProjects) {
    coreGroup.items.push({
      label: 'Projects',
      href: isAdmin ? '/dashboard/admin/projects' : '/dashboard/user/projects',
      icon: FolderKanban,
    });
  }

  // Show complaints for admin or complaint officers only
  if (isAdmin || hasComplaintAccess) {
    coreGroup.items.push({
      label: 'Complaints',
      href: isAdmin ? '/dashboard/admin/complaints' : '/dashboard/user/complaints',
      icon: AlertCircle,
    });
  }

  if (isAdmin || hasAssetRole) {
    coreGroup.items.push({
      label: 'Assets',
      href: isAdmin ? '/dashboard/admin/assets' : '/dashboard/user/assets',
      icon: Package,
    });
  }

  const navGroups: NavGroup[] = [coreGroup];

  if (isAdmin) {
    navGroups.push({
      label: 'Analytics',
      items: [
        { label: 'Reports',    href: '/dashboard/admin/reports',    icon: BarChart3 },
        { label: 'Monitoring', href: '/dashboard/admin/monitoring', icon: Activity  },
      ],
    });
    navGroups.push({
      label: 'Admin',
      items: [
        { label: 'Departments',    href: '/dashboard/admin/departments',          icon: Building2 },
        { label: 'Staff',          href: '/dashboard/admin/staff',                icon: Users     },
      ],
    });
  }

  if (isDeptHead) {
    navGroups.push({
      label: 'Department',
      items: [
        { label: 'My Department', href: '/dashboard/user/department',        icon: UserCog  },
        { label: 'Invite Staff',  href: '/dashboard/user/department/invite', icon: UserPlus },
      ],
    });
    navGroups.push({
      label: 'Analytics',
      items: [
        { label: 'Reports',    href: '/dashboard/admin/reports',    icon: BarChart3 },
        { label: 'Monitoring', href: '/dashboard/admin/monitoring', icon: Activity  },
      ],
    });
  }

  return (
    <>
      {/* Mobile hamburger */}
      <button
        className="fixed left-4 top-4 z-50 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-slate-300 shadow-md md:hidden"
        onClick={() => setIsMobileOpen(true)}
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar panel */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 ease-in-out md:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent
          navGroups={navGroups}
          user={user}
          onLogout={logout}
          onClose={() => setIsMobileOpen(false)}
        />
      </aside>
    </>
  );
}
