"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { expand } from "@/lib/abbreviations";
import { formatDate } from "@/lib/format";

export default function SignoutsPage() {
  const qc = useQueryClient();
  const [returned, setReturned] = useState("");
  const [page, setPage] = useState(1);
  const [openCreate, setOpenCreate] = useState(false);
  const [openReturn, setOpenReturn] = useState<string | null>(null);

  const [form, setForm] = useState({
    assetId: "", borrowerId: "", purpose: "", expectedReturnDate: "", notes: "",
  });
  const [returnForm, setReturnForm] = useState({ returnNotes: "", returnedConditionId: "" });

  const q = useQuery({
    queryKey: ["signouts", returned, page],
    queryFn: () => api.get<any>("/assets/signouts", { returned: returned || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Sign-outs"
        description={`${expand("SGO")} / ${expand("SGI")} — Equipment sign-out and return records.`}
        actions={
          <Button onClick={() => setOpenCreate(true)}>Create sign-out</Button>
        }
      />

      <div className="mb-4">
        <SimpleSelect
          value={returned}
          onChange={(v) => { setReturned(v); setPage(1); }}
          options={[
            { value: "", label: "All" },
            { value: "false", label: "Outstanding" },
            { value: "true", label: "Returned" },
          ]}
          className="w-44"
        />
      </div>

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "asset_id", label: "Asset ID", render: (r: any) => <span className="font-mono text-xs">{r.asset_id}</span> },
          { key: "borrower_id", label: "Borrower", render: (r: any) => <span className="font-mono text-xs">{r.borrower_id}</span> },
          { key: "purpose", label: "Purpose" },
          { key: "expected_return_date", label: "Expected return", render: (r: any) => formatDate(r.expected_return_date) },
          { key: "returned_at", label: "Returned at", render: (r: any) => r.returned_at ? formatDate(r.returned_at) : <StatusBadge status="outstanding" /> },
          { key: "signed_out_at", label: "Signed out", render: (r: any) => formatDate(r.signed_out_at) },
          {
            key: "actions", label: "",
            render: (r: any) => !r.returned_at ? (
              <Button size="sm" variant="outline" onClick={() => { setOpenReturn(r.id); setReturnForm({ returnNotes: "", returnedConditionId: "" }); }}>
                Record return
              </Button>
            ) : null,
          },
        ]}
        empty="No sign-outs found."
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

      {/* Create sign-out dialog */}
      <FormDialog
        open={openCreate}
        onOpenChange={(o) => { setOpenCreate(o); if (!o) setForm({ assetId: "", borrowerId: "", purpose: "", expectedReturnDate: "", notes: "" }); }}
        title="Create sign-out"
        description="Record equipment being signed out to a borrower."
        submitLabel="Create sign-out"
        disabled={!form.assetId || !form.borrowerId || !form.purpose || !form.expectedReturnDate}
        onSubmit={async () => {
          await api.post("/assets/signouts", {
            assetId: form.assetId,
            borrowerId: form.borrowerId,
            purpose: form.purpose,
            expectedReturnDate: form.expectedReturnDate,
            notes: form.notes || null,
          });
          toast.success("Sign-out created");
          qc.invalidateQueries({ queryKey: ["signouts"] });
        }}
      >
        <Field label="Asset ID" htmlFor="so-asset" required>
          <Input id="so-asset" value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} placeholder="Asset UUID" />
        </Field>
        <Field label="Borrower ID" htmlFor="so-borrower" required>
          <Input id="so-borrower" value={form.borrowerId} onChange={(e) => setForm({ ...form, borrowerId: e.target.value })} placeholder="User UUID" />
        </Field>
        <Field label="Purpose" htmlFor="so-purpose" required>
          <Input id="so-purpose" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="Purpose of sign-out" />
        </Field>
        <Field label="Expected return date" htmlFor="so-date" required>
          <Input id="so-date" type="date" value={form.expectedReturnDate} onChange={(e) => setForm({ ...form, expectedReturnDate: e.target.value })} />
        </Field>
        <Field label="Notes" htmlFor="so-notes">
          <Input id="so-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>

      {/* Record return dialog */}
      <FormDialog
        open={openReturn !== null}
        onOpenChange={(o) => { if (!o) setOpenReturn(null); }}
        title="Record return"
        description="Record the return of the signed-out asset."
        submitLabel="Record return"
        onSubmit={async () => {
          await api.patch(`/assets/signouts/${openReturn}/return`, {
            returnNotes: returnForm.returnNotes || null,
            returnedConditionId: returnForm.returnedConditionId || null,
          });
          toast.success("Return recorded");
          qc.invalidateQueries({ queryKey: ["signouts"] });
        }}
      >
        <Field label="Return notes" htmlFor="ret-notes">
          <Input id="ret-notes" value={returnForm.returnNotes} onChange={(e) => setReturnForm({ ...returnForm, returnNotes: e.target.value })} placeholder="Condition notes on return" />
        </Field>
        <Field label="Condition ID (optional)" htmlFor="ret-cond">
          <Input id="ret-cond" value={returnForm.returnedConditionId} onChange={(e) => setReturnForm({ ...returnForm, returnedConditionId: e.target.value })} placeholder="Condition code value UUID" />
        </Field>
      </FormDialog>
    </>
  );
}
