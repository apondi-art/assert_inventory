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
      <PageHeader title="Registrations" description="Asset registration documents: REG (Register new asset), OPN (Opening balance), TIN (Transfer in / donation), AMD (Amendment), RCL (Reclassification), MNT (Major maintenance), FND (Found / recovered asset)." />
      <div className="mb-4 flex gap-2">
        <SimpleSelect value={state} onChange={(v) => { setState(v); setPage(1); }}
          options={[{ value: "", label: "All states" }, "draft", "submitted", "in_approval", "approved", "posted", "returned", "rejected"].map((s) => typeof s === "string" ? { value: s, label: s } : s)}
          className="w-40" />
        <SimpleSelect value={docType} onChange={(v) => { setDocType(v); setPage(1); }}
          options={[
            { value: "", label: "All types" },
            { value: "REG", label: "REG — Register new asset" },
            { value: "OPN", label: "OPN — Opening balance" },
            { value: "TIN", label: "TIN — Transfer in / donation" },
            { value: "AMD", label: "AMD — Amendment" },
            { value: "RCL", label: "RCL — Reclassification" },
            { value: "MNT", label: "MNT — Major maintenance" },
            { value: "FND", label: "FND — Found / recovered asset" },
          ]}
          className="w-32" />
      </div>
      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "doc_type", label: "Type" },
          { key: "description", label: "Description" },
          { key: "class_code", label: "Class", render: (r: any) => ASSET_CLASS_LABEL[r.class_code] ?? r.class_code },
          { key: "acquisition_cost", label: "Cost (KES)", align: "right", render: (r: any) => r.acquisition_cost ? Number(r.acquisition_cost).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => r.created_at?.slice(0, 10) },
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
