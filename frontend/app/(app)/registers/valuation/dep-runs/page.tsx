"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { plainName } from "@/lib/abbreviations";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";

export default function DepRunsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [periodId, setPeriodId] = useState("");

  const runsQ = useQuery({
    queryKey: ["dep-runs"],
    queryFn: () => api.get<any[]>("/valuation/dep-runs"),
    staleTime: 30_000,
  });

  const periodsQ = useQuery({
    queryKey: ["periods"],
    queryFn: () => api.get<any[]>("/core/periods"),
    staleTime: 60_000,
  });

  const openPeriods = periodsQ.data?.filter((p) => p.status === "open" || p.status === "soft_closed") ?? [];

  return (
    <>
      <PageHeader
        title="Depreciation runs"
        description={`Monthly depreciation runs. Prepared by the system, reviewed by the ${plainName("AMU")} Officer, posted by the Head of the ${plainName("AMU")}.`}
        actions={can("valuation.depreciation.validate_post") && (
          <Button onClick={() => setOpenNew(true)}><Play className="size-4" /> Prepare run</Button>
        )}
      />

      <ResponsiveTable
        rows={runsQ.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "period_id", label: "Period", render: (r: any) => <span className="font-mono text-xs">{r.period_id}</span> },
          { key: "asset_count", label: "Assets", align: "right" },
          { key: "total_charge", label: "Total charge (KES)", align: "right", render: (r: any) => Number(r.total_charge).toLocaleString("en-KE", { minimumFractionDigits: 2 }) },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
        empty="No depreciation runs. Prepare a run after a period closes."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="Prepare a depreciation run"
        description="Calculates the depreciation charge for every active, depreciable asset in the selected period."
        submitLabel="Prepare" disabled={!periodId}
        onSubmit={async () => {
          await api.post("/valuation/dep-runs", { periodId });
          toast.success("Depreciation run prepared");
          qc.invalidateQueries({ queryKey: ["dep-runs"] });
        }}>
        <Field label="Period" htmlFor="dr-period" required>
          <SimpleSelect id="dr-period" value={periodId} onChange={setPeriodId}
            options={openPeriods.map((p) => ({ value: p.id, label: `${formatDate(p.starts_on)} – ${formatDate(p.ends_on)} (${p.status})` }))}
            placeholder="Choose a period…" />
        </Field>
      </FormDialog>
    </>
  );
}
