"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Download, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { EmptyState } from "@/components/patterns/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, downloadFrom, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface TemplateRow {
  register_code: string;
  sheet_title: string;
  layout: { firstDataRow?: number; columns?: string[]; sheetName?: string };
  updated_at: string;
  has_file: boolean;
}

interface DatasetDef {
  key: string;
  label: string;
  module: string;
  columns: { key: string; label: string }[];
}

export default function TreasuryTemplatesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();

  const templatesQ = useQuery({
    queryKey: ["treasury-templates"],
    queryFn: () => api.get<TemplateRow[]>("/reporting/treasury/templates"),
  });

  const datasetsQ = useQuery({
    queryKey: ["datasets"],
    queryFn: () => api.get<DatasetDef[]>("/reporting/datasets"),
  });

  const [configOpen, setConfigOpen] = useState(false);
  const [configCode, setConfigCode] = useState("");
  const [configFirstRow, setConfigFirstRow] = useState("2");
  const [configColumns, setConfigColumns] = useState("");
  const [configSheet, setConfigSheet] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);

  const datasetMap = new Map((datasetsQ.data ?? []).map((d) => [d.key, d]));

  const openConfig = (code: string) => {
    const existing = templatesQ.data?.find((t) => t.register_code === code);
    setConfigCode(code);
    setConfigFirstRow(String(existing?.layout?.firstDataRow ?? 2));
    setConfigColumns((existing?.layout?.columns ?? datasetMap.get(code.toLowerCase())?.columns.map((c) => c.key) ?? []).join(", "));
    setConfigSheet(existing?.layout?.sheetName ?? "");
    setConfigOpen(true);
  };

  const handleExport = async (code: string) => {
    setExporting(code);
    try {
      await downloadFrom(`/reporting/treasury/templates/${code}/export`, {
        method: "POST",
        body: {},
        fallbackName: `treasury-${code}.xlsx`,
      });
      toast.success("Export downloaded");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  // Build a combined list: datasets + any templates not in datasets
  const datasets = datasetsQ.data ?? [];
  const templateCodes = new Set((templatesQ.data ?? []).map((t) => t.register_code));
  const extraTemplates = (templatesQ.data ?? []).filter((t) => !datasets.find((d) => d.key === t.register_code.toLowerCase()));
  const allRows = [
    ...datasets.map((d) => {
      const tpl = (templatesQ.data ?? []).find((t) => t.register_code.toLowerCase() === d.key);
      return { code: d.key, label: d.label, hasFile: tpl?.has_file ?? false, firstDataRow: tpl?.layout?.firstDataRow, columns: tpl?.layout?.columns, hasConfig: !!tpl };
    }),
    ...extraTemplates.map((t) => ({
      code: t.register_code, label: t.sheet_title, hasFile: t.has_file, firstDataRow: t.layout?.firstDataRow, columns: t.layout?.columns, hasConfig: true,
    })),
  ];

  if (!can("reporting.treasury.create") && !can("reporting.treasury.export")) {
    return <div className="p-8 text-muted-foreground">You do not have permission to access Treasury Templates.</div>;
  }

  return (
    <>
      <PageHeader
        title="Treasury Templates"
        description="Configure the layout for each register's county treasury workbook export. Upload an official Excel template to map columns exactly."
      />

      {allRows.length === 0 && !templatesQ.isLoading && (
        <EmptyState icon={FileSpreadsheet} title="No datasets available" description="No datasets have been registered yet." />
      )}

      {allRows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Register</th>
                <th className="px-4 py-3 text-left font-medium">Dataset key</th>
                <th className="px-4 py-3 text-left font-medium">Template file</th>
                <th className="px-4 py-3 text-left font-medium">First data row</th>
                <th className="px-4 py-3 text-left font-medium">Columns configured</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {allRows.map((row) => (
                <tr key={row.code} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-medium">{row.label}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{row.code}</td>
                  <td className="px-4 py-3">
                    {row.hasFile ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                        Uploaded
                      </span>
                    ) : (
                      <span className="text-muted-foreground">— not uploaded</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{row.firstDataRow ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {row.columns ? `${row.columns.length} column${row.columns.length !== 1 ? "s" : ""}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {can("reporting.treasury.create") && (
                        <Button size="sm" variant="outline" onClick={() => openConfig(row.code)}>
                          <Settings2 className="size-3.5" /> Configure
                        </Button>
                      )}
                      {can("reporting.treasury.export") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={exporting === row.code}
                          onClick={() => handleExport(row.code)}
                        >
                          <Download className="size-3.5" />
                          {exporting === row.code ? "Exporting…" : "Export"}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <FormDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        title={`Configure template: ${configCode}`}
        description="Set the first data row and the column keys to write into the official county workbook."
        submitLabel="Save configuration"
        onSubmit={async () => {
          const cols = configColumns.split(",").map((s) => s.trim()).filter(Boolean);
          if (cols.length === 0) throw new Error("At least one column is required");
          await api.put(`/reporting/treasury/templates/${configCode}`, {
            firstDataRow: Number(configFirstRow),
            columns: cols,
            sheetName: configSheet || undefined,
          });
          toast.success("Template configuration saved");
          qc.invalidateQueries({ queryKey: ["treasury-templates"] });
        }}
      >
        <Field label="First data row" htmlFor="t-row" required hint="The row number in the Excel sheet where data rows start (e.g. 3 if rows 1–2 are headers)">
          <Input id="t-row" type="number" min={1} value={configFirstRow} onChange={(e) => setConfigFirstRow(e.target.value)} />
        </Field>
        <Field label="Columns" htmlFor="t-cols" required hint="Comma-separated dataset column keys in the order they appear in the template">
          <Input id="t-cols" value={configColumns} onChange={(e) => setConfigColumns(e.target.value)} placeholder="e.g. asset_no, description, acquired_on, cost" />
          {datasetMap.has(configCode.toLowerCase()) && (
            <p className="mt-1 text-xs text-muted-foreground">
              Available: {(datasetMap.get(configCode.toLowerCase())?.columns ?? []).map((c) => c.key).join(", ")}
            </p>
          )}
        </Field>
        <Field label="Sheet name" htmlFor="t-sheet" hint="Leave blank to use the first sheet in the template workbook">
          <Input id="t-sheet" value={configSheet} onChange={(e) => setConfigSheet(e.target.value)} placeholder="e.g. Motor Vehicles Register" />
        </Field>
      </FormDialog>
    </>
  );
}
