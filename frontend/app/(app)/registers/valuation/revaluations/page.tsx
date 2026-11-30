"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { StatusBadge } from "@/components/patterns/status-badge";
import { RecordFooter } from "@/components/assets/record-footer";
import { RevaluationDialog } from "@/components/assets/revaluation-dialog";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { RecordAttachments } from "@/components/patterns/attachments";

const money = (v: unknown) => (v != null && v !== "" ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : null);
const day = (v?: string | null) => (v ? formatDate(v) : null);

export default function RevaluationsPage() {
  const { can } = useAuth();
  const [openNew, setOpenNew] = useState(false);
  const [sel, setSel] = useState<any>(null);

  const q = useQuery({
    queryKey: ["revaluations"],
    queryFn: () => api.get<any[]>("/valuation/revaluations"),
    staleTime: 30_000,
  });
  const diff = (r: any) => (r.new_value != null && r.current_nbv != null ? Number(r.new_value) - Number(r.current_nbv) : null);
  const diffLabel = (r: any) => {
    const d = diff(r);
    if (d == null) return "Difference (KES)";
    if (r.doc_type === "IMP" && d < 0) return "Impairment loss (KES)";
    return d < 0 ? "Deficit (KES)" : "Surplus (KES)";
  };
  const assetText = (r: any) => {
    const base = r.asset_no ? `${r.asset_no} — ${r.asset_description ?? ""}` : r.class_code ?? "—";
    return r.line_count > 1 ? `${base} · ${r.line_count} assets` : base;
  };

  return (
    <>
      <PageHeader
        title="Revaluations & impairments"
        description="Revaluations and impairments prepared by the Valuer. You can also start one from an asset's Actions menu."
        actions={can("valuation.revaluation.create") && (
          <Button onClick={() => setOpenNew(true)}><Plus className="size-4" /> New</Button>
        )}
      />

      <ResponsiveTable
        rows={q.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "doc_type", label: "Type", render: (r: any) => <StatusBadge status={r.doc_type} /> },
          { key: "asset_no", label: "Asset", render: (r: any) => assetText(r) },
          { key: "valuation_date", label: "Valuation date", render: (r: any) => day(r.valuation_date) },
          { key: "current_nbv", label: "Value now (KES)", align: "right", render: (r: any) => money(r.current_nbv) ?? "—" },
          { key: "new_value", label: "New value (KES)", align: "right", render: (r: any) => money(r.new_value) ?? "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
        ]}
        onRowClick={setSel}
        empty="No revaluations or impairments yet. Create one here, or from an asset's Actions menu."
      />

      <RecordDialog
        open={!!sel} onOpenChange={(o) => !o && setSel(null)}
        title={sel?.doc_no ?? (sel?.doc_type === "IMP" ? "Impairment" : "Revaluation")} status={sel && <StatusBadge status={sel.state} />}
        description={sel?.doc_type === "IMP" ? "A fall in an asset's value." : "A new value for an asset from a valuation report."}
        fields={sel ? [
          { label: "Asset", value: assetText(sel), wide: true },
          ...(sel.line_count > 1 ? [{ label: "Assets", value: String(sel.line_count) }] : []),
          { label: "Value now (KES)", value: money(sel.current_nbv) }, { label: "New value (KES)", value: money(sel.new_value) },
          { label: diffLabel(sel), value: diff(sel) != null ? money(Math.abs(diff(sel)!)) : null },
          { label: "Valuation date", value: day(sel.valuation_date) },
          { label: "Valuer", value: sel.valuer_name }, { label: "Basis", value: sel.valuation_basis },
          { label: "Notes", value: sel.notes, wide: true }, { label: "Created", value: day(sel.created_at) },
        ] : []}
        footer={sel && <RecordFooter assetId={sel.asset_id} workflowInstanceId={sel.workflow_instance_id} submit={{ type: sel.doc_type, id: sel.id, queryKey: ["revaluations"], draft: ["draft", "returned"].includes(sel.state), onDone: () => setSel(null) }} />}
      >
        {sel && <RecordAttachments ownerType="valuation.revaluation" ownerId={sel.id} attach={["valuation.revaluation.create"]} editable={["draft", "returned"].includes(sel.state)} hint="Valuation report." />}
      </RecordDialog>

      <RevaluationDialog open={openNew} onOpenChange={setOpenNew} />
    </>
  );
}
