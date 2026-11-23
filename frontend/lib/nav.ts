import {
  Archive, BadgeCheck, Building2, CalendarClock, ClipboardCheck, FileSpreadsheet, GitBranch, HardHat, Hash, KeyRound, LayoutDashboard, type LucideIcon,
  ScrollText, ShieldCheck, Table2, Tags, Upload, UserCheck, Users, Bell, Settings2, Library, Eye, ArrowLeftRight, FileText,
  PackageSearch, Store, Banknote, Wallet, Coins, Building, TrendingUp, HandCoins, Landmark, AlertTriangle, Clock, ArrowDownLeft, ArrowUpRight,
  Scale, Shield, Gavel, PackageMinus,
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
}
export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

/** The asset transaction lists, shown as tabs of one "Transactions" item. */
export const TRANSACTION_TABS: { label: string; href: string; perm: string[] }[] = [
  { label: "Registrations", href: "/registers/registrations", perm: ["assets.registration.create"] },
  { label: "Capitalisations", href: "/registers/capitalisations", perm: ["assets.registration.create"] },
  { label: "Owner changes", href: "/registers/owner-changes", perm: ["assets.transfer.create"] },
  { label: "Transfers", href: "/registers/transfers", perm: ["assets.transfer.create"] },
  { label: "Sign-outs", href: "/registers/signouts", perm: ["assets.signout.create"] },
  { label: "Maintenance", href: "/registers/maintenance-logs", perm: ["assets.registration.create"] },
  { label: "Disposals", href: "/registers/disposals", perm: ["assets.disposal.create"] },
  { label: "Losses", href: "/registers/losses", perm: ["assets.loss.create"] },
];
const TRANSACTION_PATHS = TRANSACTION_TABS.map((t) => t.href).slice(1);

/** Depreciation rates, runs and revaluations are tabs of one "Valuation" item. */
export const VALUATION_TABS: { label: string; href: string; perm: string[] }[] = [
  { label: "Depreciation runs", href: "/registers/valuation/dep-runs", perm: ["valuation.depreciation.review"] },
  { label: "Depreciation rates", href: "/registers/valuation/rates", perm: ["valuation.rate.create"] },
  { label: "Revaluations", href: "/registers/valuation/revaluations", perm: ["valuation.revaluation.create"] },
];
const VALUATION_PATHS = VALUATION_TABS.map((t) => t.href).slice(1);

/** Always visible: the few places people use every day. */
export const NAV_MAIN: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard, perm: ["reporting.dashboard.view"] },
  { label: "Approvals", href: "/approvals", icon: ClipboardCheck, perm: ["workflow.queue.view"] },
  { label: "Reports", href: "/reports", icon: Table2, perm: ["reporting.report.view"], also: ["/exports"], except: ["/reports/treasury-pack"] },
  { label: "Treasury packs", href: "/reports/treasury-pack", icon: Archive, perm: ["reporting.treasury.create"] },
];

/**
 * Expandable sections. Dev B / Dev C: add your registers to "Registers" (one line each), e.g.
 *   { label: "Asset register", href: "/registers/assets", icon: Package, perm: ["assets.asset.view"] }
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Assets", icon: Library, items: [
      { label: "Asset register", href: "/registers/assets", icon: Library, perm: ["assets.asset.view"] },
      {
        label: "Transactions", href: "/registers/registrations", icon: ArrowLeftRight,
        perm: ["assets.registration.create", "assets.transfer.create", "assets.disposal.create", "assets.loss.create", "assets.signout.create"],
        also: TRANSACTION_PATHS,
      },
      { label: "Work in progress", href: "/registers/projects", icon: HardHat, perm: ["projects.wip.view"] },
      { label: "Tags & verification", href: "/registers/tagging", icon: Tags, perm: ["assets.tag.create", "assets.verification.create"] },
      {
        label: "Valuation", href: "/registers/valuation/dep-runs", icon: CalendarClock,
        perm: ["valuation.rate.create", "valuation.depreciation.review", "valuation.revaluation.create"], also: VALUATION_PATHS,
      },
    ],
  },
  {
    label: "Stock and stores", icon: PackageSearch, items: [
      { label: "Stock items", href: "/registers/inventory/items", icon: PackageSearch, perm: ["inventory.item.view"] },
      { label: "Stores", href: "/registers/inventory/stores", icon: Store, perm: ["inventory.store.view"] },
      { label: "Goods Received Notes", href: "/registers/inventory/grn", icon: ClipboardCheck, perm: ["inventory.grn.view"] },
      { label: "Requisitions & Issues", href: "/registers/inventory/requisitions", icon: ArrowLeftRight, perm: ["inventory.requisition.view"] },
      { label: "Store transfers", href: "/registers/inventory/transfers", icon: GitBranch, perm: ["inventory.store.view"] },
      { label: "Stock-take", href: "/registers/inventory/stocktakes", icon: ClipboardCheck, perm: ["inventory.stocktake.view"] },
    ],
  },
  {
    label: "Financial registers",
    icon: Banknote,
    items: [
      { label: "Imprest", href: "/registers/finance/imprest", icon: Wallet, perm: ["registers.financial.view"] },
      { label: "Payables", href: "/registers/finance/payables", icon: ArrowDownLeft, perm: ["registers.financial.view"] },
      { label: "Receivables", href: "/registers/finance/receivables", icon: ArrowUpRight, perm: ["registers.financial.view"] },
      { label: "Cash floats", href: "/registers/finance/cash-floats", icon: Coins, perm: ["registers.financial.view"] },
      { label: "Bank accounts", href: "/registers/finance/bank", icon: Building, perm: ["registers.financial.view"] },
      { label: "Investments", href: "/registers/finance/investments", icon: TrendingUp, perm: ["registers.financial.view"] },
      { label: "Loans receivable", href: "/registers/finance/loans-receivable", icon: HandCoins, perm: ["registers.financial.view"] },
      { label: "Loans payable", href: "/registers/finance/loans-payable", icon: Landmark, perm: ["registers.financial.view"] },
      { label: "Pensions", href: "/registers/finance/pensions", icon: UserCheck, perm: ["registers.financial.view"] },
      { label: "Contingent liabilities", href: "/registers/finance/contingent-liabilities", icon: AlertTriangle, perm: ["registers.financial.view"] },
      { label: "Accruals", href: "/registers/finance/accruals", icon: Clock, perm: ["registers.financial.view"] },
    ],
  },
  {
    label: "Legal registers",
    icon: Scale,
    items: [
      { label: "Leases", href: "/registers/legal/leases", icon: FileText, perm: ["registers.legal.view"] },
      { label: "Guarantees", href: "/registers/legal/guarantees", icon: Shield, perm: ["registers.legal.view"] },
      { label: "Litigation", href: "/registers/legal/litigation", icon: Gavel, perm: ["registers.legal.view"] },
      { label: "Stock losses", href: "/registers/legal/stock-losses", icon: PackageMinus, perm: ["registers.legal.view"] },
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
      { label: "Treasury templates", href: "/admin/treasury", icon: FileSpreadsheet, perm: ["reporting.treasury.create"] },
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
export const _icons = { FileSpreadsheet, Archive };
