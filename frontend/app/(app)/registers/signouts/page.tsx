"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAssetOptions, useCodes, useUserOptions } from "@/lib/hooks";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { RecordFooter } from "@/components/assets/record-footer";
import { expand } from "@/lib/abbreviations";

export default function SignoutsPage() {
  const qc = useQueryClient();
  const conditions = useCodes("condition");
  const [sel, setSel] = useState<any>(null);
  const assets = useAssetOptions();
  const people = useUserOptions();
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
          { key: "asset_no", label: "Asset", render: (r: any) => `${r.asset_no ?? "—"} — ${r.asset_description ?? ""}` },
          { key: "borrower_name", label: "Borrower", render: (r: any) => r.borrower_name ?? "—" },
          { key: "purpose", label: "Purpose" },
          { key: "expected_return_date", label: "Expected return" },
          { key: "returned_at", label: "Returned at", render: (r: any) => r.returned_at ? r.returned_at.slice(0, 10) : <StatusBadge status="outstanding" /> },
          { key: "signed_out_at", label: "Signed out", render: (r: any) => r.signed_out_at?.slice(0, 10) },
          {
            key: "actions", label: "",
            render: (r: any) => !r.returned_at ? (
              <Button size="sm" variant="outline" onClick={() => { setOpenReturn(r.id); setReturnForm({ returnNotes: "", returnedConditionId: "" }); }}>
                Record return
              </Button>
            ) : null,
          },
        ]}
        onRowClick={setSel}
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
        <Field label="Asset" htmlFor="so-asset" required>
          <SearchableSelect id="so-asset" value={form.assetId} onChange={(v) => setForm({ ...form, assetId: v })} options={assets.options} placeholder="Search by asset no. or description" />
        </Field>
        <Field label="Borrower" htmlFor="so-borrower" required>
          <SearchableSelect id="so-borrower" value={form.borrowerId} onChange={(v) => setForm({ ...form, borrowerId: v })} options={people.options} placeholder="Search for a person" />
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

      <RecordDialog
        open={!!sel} onOpenChange={(o) => !o && setSel(null)}
        title={sel?.doc_no ?? "Sign-out"} status={sel && <StatusBadge status={sel.returned_at ? "returned" : "outstanding"} />}
        description="Equipment signed out to a borrower."
        fields={sel ? [
          { label: "Asset", value: `${sel.asset_no ?? "—"} — ${sel.asset_description ?? ""}`, wide: true },
          { label: "Borrower", value: sel.borrower_name }, { label: "Purpose", value: sel.purpose },
          { label: "Signed out", value: ((v?: string | null) => (v ? v.slice(0, 10) : null))(sel.signed_out_at) }, { label: "Expected return", value: ((v?: string | null) => (v ? v.slice(0, 10) : null))(sel.expected_return_date) },
          { label: "Returned at", value: ((v?: string | null) => (v ? v.slice(0, 10) : null))(sel.returned_at) }, { label: "Return notes", value: sel.return_notes, wide: true },
          { label: "Notes", value: sel.notes, wide: true },
        ] : []}
        footer={sel && (
          <RecordFooter assetId={sel.asset_id} workflowInstanceId={sel.workflow_instance_id}>
            {!sel.returned_at && <Button size="sm" onClick={() => { setOpenReturn(sel.id); setReturnForm({ returnNotes: "", returnedConditionId: "" }); setSel(null); }}>Record return</Button>}
          </RecordFooter>
        )}
      />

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
        <Field label="Condition on return" htmlFor="ret-cond">
          <SimpleSelect id="ret-cond" value={returnForm.returnedConditionId} onChange={(v) => setReturnForm({ ...returnForm, returnedConditionId: v })}
            options={conditions.data?.map((c: any) => ({ value: c.id, label: c.name })) ?? []} placeholder="Choose…" />
        </Field>
      </FormDialog>
    </>
  );
}
