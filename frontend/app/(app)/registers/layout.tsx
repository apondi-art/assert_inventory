"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/patterns/tab-links";
import { useAuth } from "@/components/providers/providers";
import { VALUATION_TABS } from "@/lib/nav";

/** Valuation is one sidebar entry; its three screens are switched with tabs. (Transactions and Finance list each screen in the sidebar.) */
export default function RegistersLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { can } = useAuth();
  const set = [VALUATION_TABS].find((tabs) => tabs.some((t) => pathname === t.href));
  const tabs = set?.filter((t) => t.perm.some((p) => can(p)));
  return (
    <>
      {tabs && tabs.length > 1 && <TabLinks items={tabs} />}
      {children}
    </>
  );
}
