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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="Code tables" className="max-h-[70vh] overflow-y-auto rounded-xl border bg-card p-1.5">
          {sets.data?.map((s) => (
            <button key={s.code} onClick={() => setSet(s.code)} aria-current={current === s.code} className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-muted", current === s.code && "bg-accent font-medium text-accent-foreground")}>
              <span className="truncate">{s.name}</span><span className="tabular text-xs text-muted-foreground">{s.values}</span>
            </button>
          ))}
        </nav>
        <section className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-medium">{sets.data?.find((s) => s.code === current)?.name}</p>
            {can("core.code_table.create") && <Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" /> Add value</Button>}
          </div>
          <Table>
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead className="text-right">Active</TableHead></TableRow></TableHeader>
            <TableBody>
              {values.data?.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">No values yet.</TableCell></TableRow>}
              {values.data?.map((v) => (
                <TableRow key={v.id} className={cn(!v.active && "opacity-60")}>
                  <TableCell><code className="text-xs">{v.code}</code></TableCell>
                  <TableCell>{v.name}</TableCell>
                  <TableCell className="text-right"><Switch aria-label={`${v.name} active`} checked={v.active} disabled={!can("core.code_table.configure")} onCheckedChange={async (c) => { try { await api.patch(`/core/codes/values/${v.id}`, { active: c, rowVersion: v.row_version }); refresh(); } catch (e) { toast.error(errorMessage(e)); } }} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>
      <FormDialog open={open} onOpenChange={setOpen} title="Add a value" disabled={!f.code.trim() || !f.name.trim()} onSubmit={async () => { await api.post(`/core/codes/${current}`, f); toast.success("Added"); setF({ code: "", name: "" }); refresh(); }}>
        <Field label="Code" htmlFor="c-code" required><Input id="c-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Name" htmlFor="c-name" required><Input id="c-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
