import {
  Archive, BadgeCheck, Banknote, Building2, CalendarClock, ClipboardCheck, FileSpreadsheet, GitBranch, HardHat, Hash, KeyRound, LayoutDashboard, type LucideIcon,
  ScrollText, ShieldCheck, Table2, Tags, Upload, UserCheck, Users, Bell, Settings2, Library, Eye, ArrowLeftRight, PackageSearch, Store, FileDown,
  Layers, LogOut, FileText, Wrench, ShieldAlert, Coins, Building, TrendingUp, HandCoins, ArrowUpRight, ArrowDownLeft, Wallet, Landmark, Clock, AlertTriangle, Shield, Gavel,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the item. Omit for everyone signed in. */
  perm?: string[];
  /** Extra paths that should light this item up. */
  also?: string[];
  /** Paths that must NOT be active for this item to be highlighted (overrides href prefix match). */
  except?: string[];
  /** Small heading shown above this item inside its group (consecutive items share one). */
  section?: string;
}
export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}
export type NavEntry = NavItem | NavGroup;
export const isGroup = (e: NavEntry): e is NavGroup => "items" in e;

interface TabDef { label: string; href: string; perm: string[]; icon: LucideIcon }

/**
 * Laid out like the county's reporting workbook: asset registers and the forms about assets, stock,
 * then the financial registers, then reports. Each tab set below is ONE menu entry.
 */

/** The forms and records about assets: the workbook's movement, transfer, sign-out, lease, losses and maintenance sheets. */
export const TRANSACTION_TABS: TabDef[] = [
  { label: "Registrations", href: "/registers/registrations", perm: ["assets.registration.create"], icon: FileSpreadsheet },
  { label: "Capitalisations", href: "/registers/capitalisations", perm: ["assets.registration.create"], icon: Layers },
  { label: "Transfers", href: "/registers/transfers", perm: ["assets.transfer.create"], icon: GitBranch },
  { label: "Owner changes", href: "/registers/owner-changes", perm: ["assets.transfer.create"], icon: ArrowLeftRight },
  { label: "Sign-outs", href: "/registers/signouts", perm: ["assets.signout.create"], icon: LogOut },
  { label: "Leases", href: "/registers/leases", perm: ["assets.registration.create"], icon: FileText },
  { label: "Maintenance", href: "/registers/maintenance-logs", perm: ["assets.registration.create"], icon: Wrench },
  { label: "Disposals", href: "/registers/disposals", perm: ["assets.disposal.create"], icon: ScrollText },
  { label: "Losses", href: "/registers/losses", perm: ["assets.loss.create"], icon: ShieldAlert },
];

/** Depreciation runs, rates and revaluations (the workbook's revaluation schedule). */
export const VALUATION_TABS: TabDef[] = [
  { label: "Depreciation runs", href: "/registers/valuation/dep-runs", perm: ["valuation.depreciation.review"], icon: CalendarClock },
  { label: "Depreciation rates", href: "/registers/valuation/rates", perm: ["valuation.rate.create"], icon: CalendarClock },
  { label: "Revaluations", href: "/registers/valuation/revaluations", perm: ["valuation.revaluation.create"], icon: Table2 },
];

/** The financial registers, then guarantees and litigation, in the order the workbook lists them. */
export const FINANCE_TABS: TabDef[] = [
  { label: "Cash floats", href: "/registers/finance/cash-floats", perm: ["registers.financial.view"], icon: Coins },
  { label: "Bank accounts", href: "/registers/finance/bank", perm: ["registers.financial.view"], icon: Building },
  { label: "Investments", href: "/registers/finance/investments", perm: ["registers.financial.view"], icon: TrendingUp },
  { label: "Loans receivable", href: "/registers/finance/loans-receivable", perm: ["registers.financial.view"], icon: HandCoins },
  { label: "Receivables", href: "/registers/finance/receivables", perm: ["registers.financial.view"], icon: ArrowUpRight },
  { label: "Imprest", href: "/registers/finance/imprest", perm: ["registers.financial.view"], icon: Wallet },
  { label: "Loans payable", href: "/registers/finance/loans-payable", perm: ["registers.financial.view"], icon: Landmark },
  { label: "Payables", href: "/registers/finance/payables", perm: ["registers.financial.view"], icon: ArrowDownLeft },
  { label: "Pensions", href: "/registers/finance/pensions", perm: ["registers.financial.view"], icon: UserCheck },
  { label: "Accruals", href: "/registers/finance/accruals", perm: ["registers.financial.view"], icon: Clock },
  { label: "Contingent liabilities", href: "/registers/finance/contingent-liabilities", perm: ["registers.financial.view"], icon: AlertTriangle },
  { label: "Guarantees", href: "/registers/legal/guarantees", perm: ["registers.legal.view"], icon: Shield },
  { label: "Litigation", href: "/registers/legal/litigation", perm: ["registers.legal.view"], icon: Gavel },
];

const rest = (tabs: TabDef[]) => tabs.slice(1).map((t) => t.href);
const anyPerm = (tabs: TabDef[]) => [...new Set(tabs.flatMap((t) => t.perm))];

/** The sidebar, top to bottom. Add your register as one line in the group it belongs to. */
export const NAV: NavEntry[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard, perm: ["reporting.dashboard.view"] },
  { label: "Approvals", href: "/approvals", icon: ClipboardCheck, perm: ["workflow.queue.view"] },
  {
    label: "Assets", icon: Library, items: [
      { label: "Asset register", href: "/registers/assets", icon: Library, perm: ["assets.asset.view"] },
      { label: "Work in progress", href: "/registers/projects", icon: HardHat, perm: ["projects.wip.view"] },
      { label: "Tags & verification", href: "/registers/tagging", icon: Tags, perm: ["assets.tag.create", "assets.verification.create"] },
      { label: "Valuation", href: "/registers/valuation/dep-runs", icon: CalendarClock, perm: anyPerm(VALUATION_TABS), also: rest(VALUATION_TABS) },
    ],
  },
  { label: "Transactions", icon: ArrowLeftRight, items: TRANSACTION_TABS },
  {
    label: "Stock", icon: PackageSearch, items: [
      { label: "Stock items", href: "/registers/inventory/items", icon: PackageSearch, perm: ["inventory.item.view"] },
      { label: "Stores", href: "/registers/inventory/stores", icon: Store, perm: ["inventory.store.view"] },
      { label: "Goods received", href: "/registers/inventory/grn", icon: ClipboardCheck, perm: ["inventory.grn.view"] },
      { label: "Requisitions & issues", href: "/registers/inventory/requisitions", icon: ArrowLeftRight, perm: ["inventory.requisition.view"] },
      { label: "Store transfers", href: "/registers/inventory/transfers", icon: GitBranch, perm: ["inventory.store.view"] },
      { label: "Stock-takes", href: "/registers/inventory/stocktakes", icon: ClipboardCheck, perm: ["inventory.stocktake.view"] },
      { label: "Stock losses", href: "/registers/legal/stock-losses", icon: ScrollText, perm: ["registers.legal.view"] },
    ],
  },
  { label: "Finance", icon: Banknote, items: FINANCE_TABS },
  {
    label: "Reports", icon: Table2, items: [
      { label: "Reports", href: "/reports", icon: Table2, perm: ["reporting.report.view"], except: ["/reports/treasury-pack"] },
      { label: "Treasury return", href: "/reports/treasury-pack", icon: Archive, perm: ["reporting.treasury.create", "reporting.treasury.export"] },
      { label: "My downloads", href: "/exports", icon: FileDown, perm: ["reporting.report.view"] },
    ],
  },
  {
    label: "Administration", icon: Settings2, items: [
      { section: "People and access", label: "Users", href: "/admin/users", icon: Users, perm: ["iam.user.view"] },
      { section: "People and access", label: "Permissions", href: "/admin/permissions", icon: KeyRound, perm: ["iam.matrix.view"] },
      { section: "People and access", label: "Delegations", href: "/admin/delegations", icon: UserCheck, perm: ["iam.delegation.view", "iam.delegation.create"] },
      { section: "People and access", label: "Access review", href: "/admin/access-review", icon: BadgeCheck, perm: ["iam.access_review.view"] },
      { section: "System setup", label: "Organisation", href: "/admin/org", icon: Building2, perm: ["core.org.view"] },
      { section: "System setup", label: "Code tables", href: "/admin/codes", icon: Tags, perm: ["core.code_table.view"] },
      { section: "System setup", label: "Financial periods", href: "/admin/periods", icon: CalendarClock, perm: ["core.period.view"] },
      { section: "System setup", label: "Number series", href: "/admin/number-series", icon: Hash, perm: ["core.series.view"] },
      { section: "System setup", label: "Workflows", href: "/admin/workflow", icon: GitBranch, perm: ["workflow.route.view"] },
      { section: "System setup", label: "Download rules", href: "/admin/download-rules", icon: ShieldCheck, perm: ["reporting.download_rule.configure"] },
      { section: "System setup", label: "Treasury templates", href: "/admin/treasury", icon: FileSpreadsheet, perm: ["reporting.treasury.create"] },
      { section: "System setup", label: "Notification texts", href: "/admin/notifications", icon: Bell, perm: ["notifications.template.view"] },
      { section: "Oversight", label: "Imports", href: "/admin/imports", icon: Upload, perm: ["imports.batch.view", "imports.batch.create"] },
      { section: "Oversight", label: "Audit trail", href: "/admin/audit", icon: ScrollText, perm: ["audit.event.view"] },
      { section: "Oversight", label: "Security", href: "/admin/security", icon: ShieldCheck, perm: ["audit.technical.view", "audit.event.view_all", "iam.session.view"] },
    ],
  },
];

/** Every page a person can search for. */
export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((e) => (isGroup(e) ? e.items : [e]));
export const _icons = { Eye };
