"use client";

import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Plus, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { BackToReports } from "@/components/patterns/back-to-reports";
import { rememberReport } from "@/lib/recent-reports";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { FormDialog } from "@/components/patterns/form-dialog";
import { StatusBadge } from "@/components/patterns/status-badge";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { Button } from "@/components/ui/button";
import { SimpleSelect } from "@/components/ui/simple-select";
import { api, downloadFrom, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { useOwners } from "@/lib/hooks";
import { formatDate } from "@/lib/format";

interface PackRow {
  id: string;
  pack_no: string;
  period_label: string;
  financial_year: string;
  scope: string;
  status: "pending" | "generating" | "ready" | "failed";
  register_count: number | null;
  generated_at: string;
  generated_by: string;
}

export default function TreasuryPackPage() {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const owners = useOwners();

  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    fy: "",
    quarter: "",
    scope: "county" as "county" | "department",
    departmentId: "",
  });
  const [downloading, setDownloading] = useState<string | null>(null);

  // whoever generates packs or submits them (downloads) may see them
  const canSee = can("reporting.treasury.create") || can("reporting.treasury.export");

  const userId = me?.user.id;
  useEffect(() => { if (userId && canSee) rememberReport(userId, "/reports/treasury-pack"); }, [userId, canSee]);

  const packsQ = useQuery({
    queryKey: ["treasury-packs"],
    queryFn: () => api.get<PackRow[]>("/reporting/treasury/packs"),
    enabled: canSee,
  });

  // Auto-refresh while any pack is pending or generating
  const hasActive = (packsQ.data ?? []).some((p) => p.status === "pending" || p.status === "generating");
  useEffect(() => {
    if (!hasActive) return;
    const id = setInterval(() => {
      qc.invalidateQueries({ queryKey: ["treasury-packs"] });
    }, 10_000);
    return () => clearInterval(id);
  }, [hasActive, qc]);

  const handleDownload = async (packId: string, packNo: string) => {
    setDownloading(packId);
    try {
      await downloadFrom(`/reporting/treasury/packs/${packId}/download`, {
        fallbackName: `treasury-pack-${packNo}.zip`,
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  if (!canSee) {
    return <div className="p-8 text-muted-foreground">You do not have permission to access Treasury Packs.</div>;
  }

  const packs = packsQ.data ?? [];
  const isOk = !!f.fy && !!f.quarter && (f.scope !== "department" || !!f.departmentId);

  // Build FY dropdown options: current FY ± 2 years
  const fyOptions = (() => {
    const now = new Date();
    const baseYear = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    return [-2, -1, 0, 1].map((offset) => {
      const y = baseYear + offset;
      const label = `${y}/${String(y + 1).slice(-2)}`;
      return { value: label, label: `FY ${label}` };
    });
  })();

  const QUARTERS = [
    { value: "Q1", label: "Q1 (Jul – Sep)" },
    { value: "Q2", label: "Q2 (Oct – Dec)" },
    { value: "Q3", label: "Q3 (Jan – Mar)" },
    { value: "Q4", label: "Q4 (Apr – Jun)" },
  ];

  return (
    <>
      <BackToReports />
      <PageHeader
        title="Quarterly Treasury Pack"
        description="Generate a single ZIP containing every register (Excel + PDF) for submission to the County Treasury. Each pack gets a serial number and is locked."
        actions={
          can("reporting.treasury.create") && (
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" /> Generate pack
            </Button>
          )
        }
      />

      {packs.length === 0 && !packsQ.isLoading && (
        <EmptyState
          icon={Archive}
          title="No treasury packs yet"
          description={can("reporting.treasury.create") ? "Generate a quarterly pack to bundle all registers for the County Treasury." : "Packs appear here once an AMU Officer or the Finance Accountant generates them."}
        />
      )}

      {packs.length > 0 && (
        <ResponsiveTable
          rows={packs}
          rowKey={(p) => p.id}
          columns={[
            { key: "pack_no", label: "Pack no.", render: (p) => <span className="font-mono text-xs">{p.pack_no}</span> },
            { key: "period_label", label: "Period" },
            { key: "financial_year", label: "FY" },
            { key: "scope", label: "Scope", render: (p) => <span className="capitalize">{p.scope}</span> },
            { key: "status", label: "Status", render: (p) => (
              <span className="inline-flex items-center gap-2">
                <StatusBadge status={p.status} />
                {(p.status === "pending" || p.status === "generating") && <span className="size-2 animate-pulse rounded-full bg-primary" aria-hidden />}
              </span>
            ) },
            { key: "register_count", label: "Registers", render: (p) => p.register_count ?? "—" },
            { key: "generated_at", label: "Generated", render: (p) => formatDate(p.generated_at) },
          ]}
          actions={(pack) => (
            <>
              {pack.status === "ready" && can("reporting.treasury.export") && (
                <Button size="sm" variant="outline" disabled={downloading === pack.id} onClick={() => handleDownload(pack.id, pack.pack_no)}>
                  <Download className="size-3.5" />
                  {downloading === pack.id ? "Downloading…" : "Download"}
                </Button>
              )}
              {(pack.status === "pending" || pack.status === "generating") && <span className="text-xs text-muted-foreground">Generating…</span>}
              {pack.status === "failed" && <span className="text-xs text-destructive">Failed</span>}
            </>
          )}
        />
      )}

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Generate Treasury Pack"
        description="A pack includes all registers in Excel and PDF, bundled into a single ZIP file. This may take a few minutes."
        submitLabel="Generate pack"
        disabled={!isOk}
        onSubmit={async () => {
          const { packNo } = await api.post<{ id: string; packNo: string }>("/reporting/treasury/packs", {
            periodLabel: `${f.quarter} FY ${f.fy}`,
            financialYear: f.fy,
            scope: f.scope,
            departmentId: f.scope === "department" ? f.departmentId || null : null,
          });
          toast.success(`Pack ${packNo} queued — it will be ready in a few minutes`);
          qc.invalidateQueries({ queryKey: ["treasury-packs"] });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Financial year" htmlFor="p-fy" required>
            <SimpleSelect
              id="p-fy"
              value={f.fy}
              onChange={(v) => setF({ ...f, fy: v })}
              options={fyOptions}
              placeholder="Select FY…"
            />
          </Field>
          <Field label="Quarter" htmlFor="p-quarter" required>
            <SimpleSelect
              id="p-quarter"
              value={f.quarter}
              onChange={(v) => setF({ ...f, quarter: v })}
              options={QUARTERS}
              placeholder="Select quarter…"
            />
          </Field>
        </div>
        <Field label="Scope" htmlFor="p-scope">
          <SimpleSelect
            id="p-scope"
            value={f.scope}
            onChange={(v) => setF({ ...f, scope: v as "county" | "department", departmentId: "" })}
            options={[
              { value: "county", label: "County-wide" },
              { value: "department", label: "Single department" },
            ]}
          />
        </Field>
        {f.scope === "department" && (
          <Field label="Department" htmlFor="p-dept" required>
            <SimpleSelect
              id="p-dept"
              value={f.departmentId}
              onChange={(v) => setF({ ...f, departmentId: v })}
              options={owners.data.map((o) => ({ value: o.id, label: o.name }))}
              placeholder="Select department…"
            />
          </Field>
        )}
      </FormDialog>
    </>
  );
}
