"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { expand } from "@/lib/abbreviations";
import { formatDate } from "@/lib/format";

export default function TransfersPage() {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);

  const q = useQuery({
    queryKey: ["transfers", state, page],
    queryFn: () => api.get<any>("/assets/transfers", { state: state || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader title="Transfers" description={`${expand("TRF")} documents: assets moving from one department to another.`} />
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
          { key: "from_dept_id", label: "From", render: (r: any) => <span className="font-mono text-xs">{r.from_dept_id}</span> },
          { key: "to_dept_id", label: "To", render: (r: any) => <span className="font-mono text-xs">{r.to_dept_id}</span> },
          { key: "transferred_on", label: "Transfer date", render: (r: any) => formatDate(r.transferred_on) },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
        empty="No transfers. Transfers are created from the asset register."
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
