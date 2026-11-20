import {
  BadgeCheck, Building2, CalendarClock, ClipboardCheck, FileSpreadsheet, GitBranch, Hash, KeyRound, LayoutDashboard, type LucideIcon,
  ScrollText, ShieldCheck, Table2, Tags, Upload, UserCheck, Users, Bell, Settings2, Library, Eye, LogOut, Wrench, Layers, ArrowLeftRight, FileText,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the item. Omit for everyone signed in. */
  perm?: string[];
  /** Extra paths that should light this item up. */
  also?: string[];
}
export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

/** Always visible: the few places people use every day. */
export const NAV_MAIN: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard, perm: ["reporting.dashboard.view"] },
  { label: "Approvals", href: "/approvals", icon: ClipboardCheck, perm: ["workflow.queue.view"] },
  { label: "Reports", href: "/reports", icon: Table2, perm: ["reporting.report.view"], also: ["/exports"] },
];

/**
 * Expandable sections. Dev B / Dev C: add your registers to "Registers" (one line each), e.g.
 *   { label: "Asset register", href: "/registers/assets", icon: Package, perm: ["assets.asset.view"] }
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Registers", icon: Library, items: [
      { label: "Asset register", href: "/registers/assets", icon: Library, perm: ["assets.asset.view"] },
      { label: "Registrations", href: "/registers/registrations", icon: FileSpreadsheet, perm: ["assets.registration.create"] },
      { label: "Transfers", href: "/registers/transfers", icon: GitBranch, perm: ["assets.transfer.create"] },
      { label: "Disposals", href: "/registers/disposals", icon: ScrollText, perm: ["assets.disposal.create"] },
      { label: "Losses", href: "/registers/losses", icon: ScrollText, perm: ["assets.loss.create"] },
      { label: "Sign-outs", href: "/registers/signouts", icon: LogOut, perm: ["assets.signout.create"] },
      { label: "Maintenance log", href: "/registers/maintenance-logs", icon: Wrench, perm: ["assets.registration.create"] },
      { label: "Capitalisations", href: "/registers/capitalisations", icon: Layers, perm: ["assets.registration.create"] },
      { label: "Owner changes", href: "/registers/owner-changes", icon: ArrowLeftRight, perm: ["assets.transfer.create"] },
      { label: "Leases", href: "/registers/leases", icon: FileText, perm: ["assets.registration.create"] },
      { label: "Tags & verification", href: "/registers/tagging", icon: Tags, perm: ["assets.tag.create", "assets.verification.create"] },
      { label: "Depreciation rates", href: "/registers/valuation/rates", icon: CalendarClock, perm: ["valuation.rate.create"] },
      { label: "Depreciation runs", href: "/registers/valuation/dep-runs", icon: CalendarClock, perm: ["valuation.depreciation.review"] },
      { label: "Revaluations", href: "/registers/valuation/revaluations", icon: Table2, perm: ["valuation.revaluation.create"] },
    ],
  },
  {
    label: "People and access",
    icon: Users,
    items: [
      { label: "Users", href: "/admin/users", icon: Users, perm: ["iam.user.view"] },
      { label: "Permissions", href: "/admin/permissions", icon: KeyRound, perm: ["iam.matrix.view"] },
      { label: "Delegations", href: "/admin/delegations", icon: UserCheck, perm: ["iam.delegation.view", "iam.delegation.create"] },
      { label: "Access review", href: "/admin/access-review", icon: BadgeCheck, perm: ["iam.access_review.view"] },
    ],
  },
  {
    label: "Setup",
    icon: Settings2,
    items: [
      { label: "Organisation", href: "/admin/org", icon: Building2, perm: ["core.org.view"] },
      { label: "Code tables", href: "/admin/codes", icon: Tags, perm: ["core.code_table.view"] },
      { label: "Financial periods", href: "/admin/periods", icon: CalendarClock, perm: ["core.period.view"] },
      { label: "Number series", href: "/admin/number-series", icon: Hash, perm: ["core.series.view"] },
      { label: "Workflows", href: "/admin/workflow", icon: GitBranch, perm: ["workflow.route.view"] },
      { label: "Notification texts", href: "/admin/notifications", icon: Bell, perm: ["notifications.template.view"] },
    ],
  },
  {
    label: "Data and oversight",
    icon: Eye,
    items: [
      { label: "Imports", href: "/admin/imports", icon: Upload, perm: ["imports.batch.view", "imports.batch.create"] },
      { label: "Audit trail", href: "/admin/audit", icon: ScrollText, perm: ["audit.event.view"] },
      { label: "Security", href: "/admin/security", icon: ShieldCheck, perm: ["audit.technical.view", "audit.event.view_all", "iam.session.view"] },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = [...NAV_MAIN, ...NAV_GROUPS.flatMap((g) => g.items)];
export const _icons = { FileSpreadsheet };
