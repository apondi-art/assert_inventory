"use client";

import { useQuery } from "@tanstack/react-query";
import { KpiTile } from "@/components/patterns/kpi-tile";
import { PageHeader } from "@/components/patterns/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <section className="overflow-hidden rounded-xl border bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-medium">Recent failed sign-ins</h2>
        <Table>
          <TableHeader><TableRow><TableHead>When</TableHead><TableHead>IP</TableHead><TableHead>Account</TableHead><TableHead>Detail</TableHead></TableRow></TableHeader>
          <TableBody>
            {fails.data?.data.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">No failed sign-ins recorded.</TableCell></TableRow>}
            {fails.data?.data.map((r: any, i: number) => <TableRow key={i}><TableCell>{formatDateTime(r.occurred_at)}</TableCell><TableCell>{r.ip}</TableCell><TableCell>{r.after?.email ?? r.object_id ?? "—"}</TableCell><TableCell>{r.reason}</TableCell></TableRow>)}
          </TableBody>
        </Table>
      </section>
    </>
  );
}
