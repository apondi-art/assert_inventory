"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function NumberSeriesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["series"], queryFn: () => api.get<any[]>("/core/number-series") });
  const [edit, setEdit] = useState<any>(null);
  const [tpl, setTpl] = useState("");
  return (
    <>
      <PageHeader title="Number series" description="Gap-free reference numbers for asset transactions and assets. A format can only change before its first number is issued." />
      <ResponsiveTable
        rows={q.data ?? []}
        rowKey={(s) => s.key}
        columns={[
          { key: "description", label: "Series", primary: true, render: (s) => <>{s.description} <code className="ml-1 text-xs text-muted-foreground">{s.key}</code></> },
          { key: "template", label: "Format", render: (s) => <code className="text-xs">{s.template}</code> },
          { key: "issued", label: "Issued", align: "right", render: (s) => <span className="tabular">{Number(s.issued ?? 0).toLocaleString("en-KE")}</span> },
        ]}
        actions={(s) => (can("core.series.configure") && Number(s.issued ?? 0) === 0 ? <Button size="sm" variant="outline" onClick={() => { setEdit(s); setTpl(s.template); }}>Edit format</Button> : null)}
      />
      <FormDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={`Format of ${edit?.key}`} description="Use {DEPT} {FY} {YEAR} {CLASS} and {SEQ:6} for a 6-digit counter." onSubmit={async () => { await api.patch(`/core/number-series/${edit.key}`, { template: tpl }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["series"] }); }}>
        <Field label="Format" htmlFor="tpl"><Input id="tpl" value={tpl} onChange={(e) => setTpl(e.target.value)} className="font-mono" /></Field>
      </FormDialog>
    </>
  );
}
