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
import { expand } from "@/lib/abbreviations";
import { formatDate } from "@/lib/format";
import { RecordAttachments } from "@/components/patterns/attachments";

export default function LossesPage() {
  const [sel, setSel] = useState<any>(null);
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);

  const q = useQuery({
    queryKey: ["losses", state, page],
    queryFn: () => api.get<any>("/assets/losses", { state: state || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader title="Loss reports" description="Assets lost, stolen, damaged or destroyed, and written off the register." />
      <div className="mb-4">
        <SimpleSelect value={state} onChange={(v) => { setState(v); setPage(1); }}
          options={[{ value: "", label: "All states" }, ...["draft","submitted","in_approval","posted"].map((s) => ({ value: s, label: s }))]}
          className="w-40" />
      </div>
      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "asset_no", label: "Asset", render: (r: any) => `${r.asset_no ?? "—"} — ${r.asset_description ?? ""}` },
          { key: "incident_type", label: "Type", render: (r: any) => <StatusBadge status={r.incident_type} /> },
          { key: "incident_date", label: "Incident date", render: (r: any) => formatDate(r.incident_date) },
          { key: "police_ref", label: "Police ref.", render: (r: any) => r.police_ref ?? "—" },
          { key: "nbv_at_loss", label: `${expand("NBV")} at loss (KES)`, align: "right", render: (r: any) => r.nbv_at_loss ? Number(r.nbv_at_loss).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
        onRowClick={setSel}
        actions={(r: any) => ["draft", "returned"].includes(r.state) ? <SubmitDraftButton type="LOS" id={r.id} queryKey={["losses"]} /> : null}
        empty="No loss reports. Loss reports are created from an asset's detail page."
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
        title={sel?.doc_no ?? "Loss report"} status={sel && <StatusBadge status={sel.state} />}
        description="Report of a lost, stolen, damaged or destroyed asset."
        fields={sel ? [
          { label: "Asset", value: `${sel.asset_no ?? "—"} — ${sel.asset_description ?? ""}`, wide: true },
          { label: "What happened", value: sel.incident_type }, { label: "Date of incident", value: ((v?: string | null) => (v ? formatDate(v) : null))(sel.incident_date) },
          { label: "Police OB / reference", value: sel.police_ref }, { label: "Investigation reference", value: sel.investigation_ref },
          { label: "Net book value at loss (KES)", value: ((v: unknown) => (v != null && v !== "" ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : null))(sel.nbv_at_loss) },
          { label: "Notes", value: sel.notes, wide: true }, { label: "Created", value: formatDate(sel.created_at) },
        ] : []}
        footer={sel && <RecordFooter assetId={sel.asset_id} workflowInstanceId={sel.workflow_instance_id} submit={{ type: "LOS", id: sel.id, queryKey: ["losses"], draft: ["draft", "returned"].includes(sel.state), onDone: () => setSel(null) }} />}
      >
        {sel && <RecordAttachments ownerType="assets.loss" ownerId={sel.id} attach={["assets.loss.create"]} editable={["draft", "returned"].includes(sel.state)} hint="Police abstract, incident report, photos." />}
      </RecordDialog>
    </>
  );
}
