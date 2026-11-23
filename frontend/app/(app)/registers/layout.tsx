"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/patterns/tab-links";
import { useAuth } from "@/components/providers/providers";
import { FINANCE_TABS, TRANSACTION_TABS, VALUATION_TABS } from "@/lib/nav";

/** The asset transactions, the valuation screens and the finance registers each share one set of tabs, so each is one menu entry. */
export default function RegistersLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { can } = useAuth();
  const set = [TRANSACTION_TABS, VALUATION_TABS, FINANCE_TABS].find((tabs) => tabs.some((t) => pathname === t.href));
  const tabs = set?.filter((t) => t.perm.some((p) => can(p)));
  return (
    <>
      {tabs && tabs.length > 1 && <TabLinks items={tabs} />}
      {children}
    </>
  );
}
