import {
  Activity, BadgeCheck, Bell, Building2, CalendarClock, ClipboardCheck, FileSpreadsheet, GitBranch, KeyRound, LayoutDashboard, LifeBuoy,
  ListChecks, type LucideIcon, ScrollText, Settings2, ShieldCheck, Table2, Tags, UserCog, Users, UserCheck, Hash, Upload, Inbox,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the item. Omit for everyone signed in. */
  perm?: string[];
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * The sidebar. Dev B / Dev C: add your registers here (one line each) and they appear for the roles
 * that hold the permission, e.g.
 *   { label: "Asset register", href: "/registers/assets", icon: Package, perm: ["assets.asset.view"] }
 */
export const NAV: NavGroup[] = [
  {
    label: "Work",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard, perm: ["reporting.dashboard.view"] },
      { label: "Approvals", href: "/approvals", icon: ClipboardCheck, perm: ["workflow.queue.view"] },
      { label: "My submissions", href: "/approvals/submissions", icon: Inbox, perm: ["workflow.queue.view"] },
    ],
  },
  {
    label: "Registers",
    items: [],
  },
  {
    label: "Reports",
    items: [
      { label: "Reports and lists", href: "/reports", icon: Table2, perm: ["reporting.report.view"] },
      { label: "Exports", href: "/exports", icon: FileSpreadsheet, perm: ["reporting.dataset.export"] },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Users", href: "/admin/users", icon: Users, perm: ["iam.user.view"] },
      { label: "Permissions", href: "/admin/permissions", icon: KeyRound, perm: ["iam.matrix.view"] },
      { label: "Organisation", href: "/admin/org", icon: Building2, perm: ["core.org.view"] },
      { label: "Code tables", href: "/admin/codes", icon: Tags, perm: ["core.code_table.view"] },
      { label: "Financial periods", href: "/admin/periods", icon: CalendarClock, perm: ["core.period.view"] },
      { label: "Number series", href: "/admin/number-series", icon: Hash, perm: ["core.series.view"] },
      { label: "Approval routes", href: "/admin/workflow", icon: GitBranch, perm: ["workflow.route.view"] },
      { label: "Delegations", href: "/admin/delegations", icon: UserCheck, perm: ["iam.delegation.view", "iam.delegation.create"] },
      { label: "Access review", href: "/admin/access-review", icon: BadgeCheck, perm: ["iam.access_review.view"] },
      { label: "Imports", href: "/admin/imports", icon: Upload, perm: ["imports.batch.view", "imports.batch.create"] },
      { label: "Audit trail", href: "/admin/audit", icon: ScrollText, perm: ["audit.event.view"] },
      { label: "Security", href: "/admin/security", icon: ShieldCheck, perm: ["audit.technical.view", "audit.event.view_all", "iam.session.view"] },
      { label: "Notification texts", href: "/admin/notifications", icon: Bell, perm: ["notifications.template.view"] },
    ],
  },
];

export const ICONS = { Activity, LifeBuoy, ListChecks, Settings2, UserCog };
