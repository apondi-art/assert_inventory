"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { SimpleSelect } from "@/components/ui/simple-select";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

export default function CodesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const sets = useQuery({ queryKey: ["code-sets"], queryFn: () => api.get<any[]>("/core/codes") });
  const [set, setSet] = useState<string>("");
  const current = set || sets.data?.[0]?.code;
  const values = useQuery({ queryKey: ["code-values", current], queryFn: () => api.get<any[]>(`/core/codes/${current}`, { includeInactive: true }), enabled: !!current });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: "", name: "" });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["code-values", current] }); qc.invalidateQueries({ queryKey: ["code-sets"] }); qc.invalidateQueries({ queryKey: ["codes"] }); };
  return (
    <>
      <PageHeader title="Code tables" description="Classes, sources of funds, conditions, reasons, suppliers and other lists the whole system uses. Only the AMU maintains them." />
      <div className="mb-3 md:hidden">
        <SimpleSelect aria-label="Code table" value={current ?? ""} onChange={setSet} options={(sets.data ?? []).map((s) => ({ value: s.code, label: `${s.name} (${s.values})` }))} />
      </div>
      <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="Code tables" className="hidden max-h-[70vh] overflow-y-auto rounded-xl border bg-card p-1.5 md:block">
          {sets.data?.map((s) => (
            <button key={s.code} onClick={() => setSet(s.code)} aria-current={current === s.code} className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-muted", current === s.code && "bg-accent font-medium text-accent-foreground")}>
              <span className="truncate">{s.name}</span><span className="tabular text-xs text-muted-foreground">{s.values}</span>
            </button>
          ))}
        </nav>
        <section className="min-w-0">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">{sets.data?.find((s) => s.code === current)?.name}</p>
            {can("core.code_table.create") && <Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" /> Add value</Button>}
          </div>
          <ResponsiveTable
            rows={values.data ?? []}
            rowKey={(v) => v.id}
            rowClassName={(v) => (v.active ? undefined : "opacity-60")}
            empty="No values yet."
            columns={[
              { key: "name", label: "Name", primary: true },
              { key: "code", label: "Code", render: (v) => <code className="text-xs">{v.code}</code> },
              { key: "active", label: "Active", align: "right", render: (v) => <Switch aria-label={`${v.name} active`} checked={v.active} disabled={!can("core.code_table.configure")} onCheckedChange={async (c) => { try { await api.patch(`/core/codes/values/${v.id}`, { active: c, rowVersion: v.row_version }); refresh(); } catch (e) { toast.error(errorMessage(e)); } }} /> },
            ]}
          />
        </section>
      </div>
      <FormDialog open={open} onOpenChange={setOpen} title="Add a value" disabled={!f.code.trim() || !f.name.trim()} onSubmit={async () => { await api.post(`/core/codes/${current}`, f); toast.success("Added"); setF({ code: "", name: "" }); refresh(); }}>
        <Field label="Code" htmlFor="c-code" required><Input id="c-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Name" htmlFor="c-name" required><Input id="c-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
