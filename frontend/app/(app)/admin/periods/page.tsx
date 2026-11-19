"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";

export default function PeriodsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const fys = useQuery({ queryKey: ["fys"], queryFn: () => api.get<any[]>("/core/financial-years") });
  const periods = useQuery({ queryKey: ["periods"], queryFn: () => api.get<any[]>("/core/periods") });
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(String(new Date().getFullYear() + 1));
  const [act, setAct] = useState<{ id: string; status: "open" | "soft_closed" | "closed"; name: string } | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["periods"] }); qc.invalidateQueries({ queryKey: ["fys"] }); };
  const fyCode = (id: string) => fys.data?.find((f) => f.id === id)?.code;
  return (
    <>
      <PageHeader title="Financial periods" description="Open, soft-closed (AMU only) or closed. Posting into a closed period is refused; corrections go in the current open period." actions={can("core.period.configure") ? <Button onClick={() => setOpen(true)}><Plus className="size-4" /> New financial year</Button> : undefined} />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Year</TableHead><TableHead>Period</TableHead><TableHead>From</TableHead><TableHead>To</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {periods.data?.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{fyCode(p.financial_year_id)}</TableCell>
                <TableCell>{p.is_adjustment ? "Adjustment" : `P${p.number}`}</TableCell>
                <TableCell>{formatDate(p.starts_on)}</TableCell><TableCell>{formatDate(p.ends_on)}</TableCell>
                <TableCell><StatusBadge status={p.status} /></TableCell>
                <TableCell className="space-x-1.5 text-right">
                  {p.status === "open" && can("core.period.configure") && <Button size="sm" variant="outline" onClick={() => setAct({ id: p.id, status: "soft_closed", name: `P${p.number}` })}>Soft-close</Button>}
                  {p.status === "soft_closed" && can("core.period.close") && <Button size="sm" variant="outline" onClick={() => setAct({ id: p.id, status: "closed", name: `P${p.number}` })}>Close</Button>}
                  {p.status !== "open" && can("core.period.configure") && <Button size="sm" variant="ghost" onClick={() => setAct({ id: p.id, status: "open", name: `P${p.number}` })}>Reopen</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <FormDialog open={open} onOpenChange={setOpen} title="New financial year" description="July to June: 12 monthly periods plus a year-end adjustment period." onSubmit={async () => { await api.post("/core/financial-years", { startYear: Number(year) }); toast.success("Financial year created"); refresh(); }}>
        <Field label="Starts in July of" htmlFor="fy"><Input id="fy" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} /></Field>
      </FormDialog>
      <ConfirmDialog open={!!act} onOpenChange={(o) => !o && setAct(null)} title={act?.status === "closed" ? `Close ${act?.name}?` : act?.status === "soft_closed" ? `Soft-close ${act?.name}?` : `Reopen ${act?.name}?`}
        description={act?.status === "closed" ? "A different officer from the one who soft-closed it must close it. Nothing more can be posted." : act?.status === "soft_closed" ? "Only the AMU can post into it afterwards." : "Reopening a closed period needs a reason and is logged."}
        askReason={act?.status === "open"} confirmLabel="Confirm" onConfirm={async (reason) => { try { await api.post(`/core/periods/${act!.id}/status`, { status: act!.status, reason: reason || undefined }); toast.success("Updated"); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
