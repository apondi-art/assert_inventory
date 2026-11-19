"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <PageHeader title="Number series" description="Gap-free document and asset numbers. A format can only change before its first number is issued." />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Series</TableHead><TableHead>Description</TableHead><TableHead>Format</TableHead><TableHead className="text-right">Issued</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {q.data?.map((s) => (
              <TableRow key={s.key}>
                <TableCell><code className="text-xs font-medium">{s.key}</code></TableCell><TableCell>{s.description}</TableCell>
                <TableCell><code className="text-xs">{s.template}</code></TableCell><TableCell className="tabular text-right">{Number(s.issued ?? 0).toLocaleString("en-KE")}</TableCell>
                <TableCell className="text-right">{can("core.series.configure") && Number(s.issued ?? 0) === 0 && <Button size="sm" variant="ghost" onClick={() => { setEdit(s); setTpl(s.template); }}>Edit</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <FormDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={`Format of ${edit?.key}`} description="Use {DEPT} {FY} {YEAR} {CLASS} and {SEQ:6} for a 6-digit counter." onSubmit={async () => { await api.patch(`/core/number-series/${edit.key}`, { template: tpl }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["series"] }); }}>
        <Field label="Format" htmlFor="tpl"><Input id="tpl" value={tpl} onChange={(e) => setTpl(e.target.value)} className="font-mono" /></Field>
      </FormDialog>
    </>
  );
}
