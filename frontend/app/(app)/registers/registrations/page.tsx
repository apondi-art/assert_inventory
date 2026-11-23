"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { plainName } from "@/lib/abbreviations";
import { formatDate, humanize } from "@/lib/format";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";

export default function RegistrationsPage() {
  const router = useRouter();
  const [state, setState] = useState("");
  const [docType, setDocType] = useState("");
  const [page, setPage] = useState(1);

  const q = useQuery({
    queryKey: ["registrations", state, docType, page],
    queryFn: () => api.get<any>("/assets/registrations", { state: state || undefined, docType: docType || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader title="Registrations" description="Documents that add assets to the register or change them: new assets, opening balances, transfers in and donations, amendments, reclassifications, major maintenance and found assets." />
      <div className="mb-4 flex gap-2">
        <SimpleSelect aria-label="Filter by state" value={state} onChange={(v) => { setState(v); setPage(1); }}
          options={[
            { value: "", label: "All states" },
            ...["draft", "submitted", "in_approval", "approved", "posted", "returned", "rejected"].map((s) => ({ value: s, label: humanize(s) })),
          ]}
          className="w-40" />
        <SimpleSelect aria-label="Filter by document type" value={docType} onChange={(v) => { setDocType(v); setPage(1); }}
          options={[
            { value: "", label: "All types" },
            ...["REG","OPN","TIN","AMD","RCL","MNT","FND"].map((d) => ({ value: d, label: plainName(d) })),
          ]}
          className="w-56" />
      </div>
      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "doc_type", label: "Type", render: (r: any) => plainName(r.doc_type) },
          { key: "description", label: "Description" },
          { key: "class_code", label: "Class", render: (r: any) => ASSET_CLASS_LABEL[r.class_code] ?? r.class_code },
          { key: "acquisition_cost", label: "Cost (KES)", align: "right", render: (r: any) => r.acquisition_cost ? Number(r.acquisition_cost).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
        actions={(r: any) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/registrations/${r.id}`)}>View</Button>
        )}
        empty="No registrations. Start one from the Asset register page."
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
    </>
  );
}
