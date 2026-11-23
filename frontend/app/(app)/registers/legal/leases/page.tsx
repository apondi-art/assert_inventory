"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";

interface LeaseRow {
  id: string;
  doc_no?: string;
  state: string;
  lease_type: string;
  owner_unit_name?: string | null;
  lessor_name?: string;
  lessee_name?: string;
  start_date: string;
  end_date?: string;
  annual_rent?: string;
  description: string;
}

const STATE_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-100 text-blue-800",
  in_approval: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  posted: "bg-green-100 text-green-800",
  returned: "bg-orange-100 text-orange-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const TYPE_BADGE: Record<string, string> = {
  in: "bg-blue-100 text-blue-800",
  out: "bg-purple-100 text-purple-800",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function LeasesListPage() {
  const router = useRouter();

  const q = useQuery<LeaseRow[]>({
    queryKey: ["legal-leases"],
    queryFn: () => api.get("/legal/leases"),
    staleTime: 15_000,
  });

  const rows = q.data ?? [];

  return (
    <>
      <PageHeader
        title="Lease Register"
        description="County leases — land and buildings leased in or out. Leases are created through the LSE workflow in the asset module."
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "doc_no", label: "LSE no.", render: (r) => r.doc_no ?? "DRAFT" },
          {
            key: "lease_type",
            label: "Type",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium uppercase ${TYPE_BADGE[r.lease_type] ?? "bg-muted text-muted-foreground"}`}>
                {r.lease_type}
              </span>
            ),
          },
          { key: "description", label: "Description" },
          { key: "owner_unit_name", label: "Department", render: (r) => r.owner_unit_name ?? "—" },
          { key: "lessor_name", label: "Lessor", render: (r) => r.lessor_name ?? "—" },
          { key: "lessee_name", label: "Lessee", render: (r) => r.lessee_name ?? "—" },
          { key: "start_date", label: "Start", render: (r) => fmtDate(r.start_date) },
          { key: "end_date", label: "End", render: (r) => fmtDate(r.end_date) },
          { key: "annual_rent", label: "Annual rent (KES)", align: "right", render: (r) => r.annual_rent ? fmt(r.annual_rent) : "—" },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state.replace(/_/g, " ")}
              </span>
            ),
          },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/legal/leases/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No leases found."
      />
    </>
  );
}
