"use client";

import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Plus, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { StatusBadge } from "@/components/patterns/status-badge";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const { can } = useAuth();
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

  const packsQ = useQuery({
    queryKey: ["treasury-packs"],
    queryFn: () => api.get<PackRow[]>("/reporting/treasury/packs"),
    enabled: can("reporting.treasury.create"),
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

  if (!can("reporting.treasury.create")) {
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
          description="Generate a quarterly pack to bundle all registers for the County Treasury."
        />
      )}

      {packs.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Pack no.</th>
                <th className="px-4 py-3 text-left font-medium">Period</th>
                <th className="px-4 py-3 text-left font-medium">FY</th>
                <th className="px-4 py-3 text-left font-medium">Scope</th>
                <th className="px-4 py-3 text-left font-medium">Status</th>
                <th className="px-4 py-3 text-left font-medium">Registers</th>
                <th className="px-4 py-3 text-left font-medium">Generated</th>
                <th className="px-4 py-3 text-right font-medium">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {packs.map((pack) => (
                <tr key={pack.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono text-xs">{pack.pack_no}</td>
                  <td className="px-4 py-3">{pack.period_label}</td>
                  <td className="px-4 py-3 text-muted-foreground">{pack.financial_year}</td>
                  <td className="px-4 py-3 capitalize text-muted-foreground">{pack.scope}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={pack.status} />
                      {(pack.status === "pending" || pack.status === "generating") && (
                        <span className="size-2 rounded-full bg-blue-500 animate-pulse" aria-hidden />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{pack.register_count ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(pack.generated_at)}</td>
                  <td className="px-4 py-3 text-right">
                    {pack.status === "ready" && can("reporting.treasury.export") && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={downloading === pack.id}
                        onClick={() => handleDownload(pack.id, pack.pack_no)}
                      >
                        <Download className="size-3.5" />
                        {downloading === pack.id ? "Downloading…" : "Download"}
                      </Button>
                    )}
                    {pack.status === "failed" && (
                      <span className="text-xs text-destructive">Failed</span>
                    )}
                    {(pack.status === "pending" || pack.status === "generating") && (
                      <span className="text-xs text-muted-foreground">Generating…</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
