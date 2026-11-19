"use client";

import { useQuery } from "@tanstack/react-query";
import { KpiTile } from "@/components/patterns/kpi-tile";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";

export default function SecurityPage() {
  const { can } = useAuth();
  const fails = useQuery({ queryKey: ["failed-logins"], queryFn: () => api.get<any>("/audit/failed-logins", { pageSize: 25 }), enabled: can("audit.event.view_all") || can("audit.technical.view") });
  const tiles = useQuery({ queryKey: ["dashboard"], queryFn: () => api.get<any[]>("/reporting/dashboard"), enabled: can("reporting.dashboard.view") });
  const t = (k: string) => tiles.data?.find((x) => x.key === k);
  return (
    <>
      <PageHeader title="Security" description="Sign-in failures, privileged activity and the integrity of the audit trail." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {t("audit_integrity") && <KpiTile title="Audit trail" value={t("audit_integrity").value} hint={t("audit_integrity").hint} tone={t("audit_integrity").value === "Intact" ? "success" : "danger"} />}
        {t("failed_logins") && <KpiTile title="Failed sign-ins (24 h)" value={t("failed_logins").value} />}
        {t("pending_matrix") && <KpiTile title="Permission changes awaiting review" value={t("pending_matrix").value} href="/admin/permissions" />}
      </div>
      <h2 className="mb-2 text-sm font-medium">Recent failed sign-ins</h2>
      <ResponsiveTable
        rows={fails.data?.data ?? []}
        rowKey={(r: any) => `${r.occurred_at}-${r.ip}-${r.object_id}`}
        empty="No failed sign-ins recorded."
        columns={[
          { key: "when", label: "When", primary: true, render: (r: any) => formatDateTime(r.occurred_at) },
          { key: "ip", label: "IP address", render: (r: any) => r.ip ?? "—" },
          { key: "acct", label: "Account", render: (r: any) => r.after?.email ?? r.object_id ?? "—" },
          { key: "why", label: "Detail", render: (r: any) => r.reason ?? "—" },
        ]}
      />
    </>
  );
}
