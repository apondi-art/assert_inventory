"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { RecordFooter } from "@/components/assets/record-footer";
import { SubmitDraftButton } from "@/components/assets/submit-draft";
import { formatDate } from "@/lib/format";
import { RecordAttachments } from "@/components/patterns/attachments";

export default function DisposalsPage() {
  const [sel, setSel] = useState<any>(null);
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);

  const q = useQuery({
    queryKey: ["disposals", state, page],
    queryFn: () => api.get<any>("/assets/disposals", { state: state || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader title="Disposal requests" description="Assets being taken off the register through the statutory disposal process." />
      <div className="mb-4">
        <SimpleSelect value={state} onChange={(v) => { setState(v); setPage(1); }}
          options={[{ value: "", label: "All states" }, ...["draft","submitted","in_approval","approved","posted","returned","rejected","cancelled"].map((s) => ({ value: s, label: s }))]}
          className="w-40" />
      </div>
      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "asset_no", label: "Asset", render: (r: any) => `${r.asset_no ?? "—"} — ${r.asset_description ?? ""}` },
          { key: "expected_proceeds", label: "Expected proceeds (KES)", align: "right", render: (r: any) => r.expected_proceeds ? Number(r.expected_proceeds).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—" },
          { key: "actual_proceeds", label: "Actual proceeds (KES)", align: "right", render: (r: any) => r.actual_proceeds ? Number(r.actual_proceeds).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—" },
          { key: "gain_loss", label: "Gain / (loss)", align: "right", render: (r: any) => r.gain_loss != null ? <span className={Number(r.gain_loss) < 0 ? "text-destructive" : "text-green-600"}>{Number(r.gain_loss).toLocaleString("en-KE", { minimumFractionDigits: 2 })}</span> : "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
        onRowClick={setSel}
        actions={(r: any) => ["draft", "returned"].includes(r.state) ? <SubmitDraftButton type="DSP" id={r.id} queryKey={["disposals"]} /> : null}
        empty="No disposal requests. Disposal requests are created from an asset's detail page."
      />

      {total > pageSize && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}

      <RecordDialog
        open={!!sel} onOpenChange={(o) => !o && setSel(null)}
        title={sel?.doc_no ?? "Disposal"} status={sel && <StatusBadge status={sel.state} />}
        description="Request to dispose of an asset."
        fields={sel ? [
          { label: "Asset", value: `${sel.asset_no ?? "—"} — ${sel.asset_description ?? ""}`, wide: true },
          { label: "Condition assessment", value: sel.condition_assessment, wide: true },
          { label: "Expected proceeds (KES)", value: ((v: unknown) => (v != null && v !== "" ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : null))(sel.expected_proceeds) }, { label: "Actual proceeds (KES)", value: ((v: unknown) => (v != null && v !== "" ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : null))(sel.actual_proceeds) },
          { label: "Gain / (loss) (KES)", value: ((v: unknown) => (v != null && v !== "" ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : null))(sel.gain_loss) }, { label: "Planned disposal date", value: ((v?: string | null) => (v ? formatDate(v) : null))(sel.disposal_date) },
          { label: "Notes", value: sel.notes, wide: true }, { label: "Created", value: formatDate(sel.created_at) },
        ] : []}
        footer={sel && <RecordFooter assetId={sel.asset_id} workflowInstanceId={sel.workflow_instance_id} submit={{ type: "DSP", id: sel.id, queryKey: ["disposals"], draft: ["draft", "returned"].includes(sel.state), onDone: () => setSel(null) }} />}
      >
        {sel && <RecordAttachments ownerType="assets.disposal" ownerId={sel.id} attach={["assets.disposal.create"]} editable={["draft", "returned"].includes(sel.state)} hint="Board of survey report, valuation, photos." />}
      </RecordDialog>
    </>
  );
}
