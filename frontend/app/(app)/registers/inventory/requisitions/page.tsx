"use client";

import { Plus, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { useAuth } from "@/components/providers/providers";

interface StoreOption { id: string; code: string; name: string; store_type: "main" | "departmental" }
interface DeptOption { id: string; name: string }
interface ReqRow {
  id: string;
  doc_no?: string;
  store_name: string;
  dept_name?: string;
  purpose?: string;
  required_by?: string;
  state: string;
}

export default function RequisitionsPage() {
  const { can, me } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  // Derive the user's own department from their first dept-scoped role
  const userDeptId = me?.user.roles.find((r) => r.scopeType === "department")?.scopeIds[0] ?? "";

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ storeId: "", requestingDeptId: userDeptId, purpose: "", requiredBy: "", notes: "" });

  const storesQ = useQuery<StoreOption[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 60_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-departments"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 300_000,
  });

  const reqsQ = useQuery<ReqRow[]>({
    queryKey: ["inventory-requisitions"],
    queryFn: () => api.get("/inventory/requisitions"),
    staleTime: 15_000,
  });

  const canCreate = can("inventory.requisition.create");
  // Only main stores can be requested from (departmental stores receive via transfer, not requisition)
  const mainStores = (storesQ.data ?? []).filter((s) => s.store_type === "main");
  const depts = deptsQ.data ?? [];
  const reqs = reqsQ.data ?? [];
  const formOk = !!form.storeId && !!form.requestingDeptId;

  return (
    <>
      <PageHeader
        title="Requisitions & Issues"
        description={`Departments request stock from a store. ${expand("MSK")} reviews and issues in one or more partial deliveries.`}
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ storeId: "", requestingDeptId: userDeptId, purpose: "", requiredBy: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New requisition
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={reqs}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: `${expand("REQ")} No.`,
            render: (r) => (
              <span className="font-mono text-sm">
                {r.doc_no ?? <span className="italic text-muted-foreground">Draft</span>}
              </span>
            ),
          },
          {
            key: "state",
            label: "State",
            render: (r) => <StatusBadge status={r.state} />,
          },
          { key: "store_name", label: "Store" },
          { key: "dept_name", label: "Department", render: (r) => r.dept_name ?? "—" },
          { key: "purpose", label: "Purpose", render: (r) => r.purpose ?? "—" },
          {
            key: "required_by",
            label: "Required by",
            render: (r) => r.required_by
              ? new Date(r.required_by).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })
              : "—",
          },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/inventory/requisitions/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No requisitions yet. Click 'New requisition' to request stock from a store."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New stock requisition"
        description={`Request stock from the Main Store. Add line items (what you need and how many) after creating the requisition, then submit for ${expand("MSK")} review.`}
        submitLabel="Create requisition"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/inventory/requisitions", {
            storeId: form.storeId,
            requestingDeptId: form.requestingDeptId || null,
            purpose: form.purpose || null,
            requiredBy: form.requiredBy || null,
            notes: form.notes || null,
          });
          toast.success("Requisition created. Now add line items.");
          qc.invalidateQueries({ queryKey: ["inventory-requisitions"] });
          router.push(`/registers/inventory/requisitions/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Requesting department" htmlFor="req-dept" required>
            <SimpleSelect
              id="req-dept"
              value={form.requestingDeptId}
              onChange={(v) => setForm({ ...form, requestingDeptId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>
          <Field label="Request from store" htmlFor="req-store" required>
            <SimpleSelect
              id="req-store"
              value={form.storeId}
              onChange={(v) => setForm({ ...form, storeId: v })}
              options={mainStores.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
              placeholder="Choose a store…"
            />
          </Field>
          <Field label="Required by date" htmlFor="req-date">
            <Input
              id="req-date"
              type="date"
              value={form.requiredBy}
              onChange={(e) => setForm({ ...form, requiredBy: e.target.value })}
            />
          </Field>
          <Field label="Purpose" htmlFor="req-purpose" className="sm:col-span-2">
            <Input
              id="req-purpose"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              placeholder="e.g. Monthly stationery supply for Health department"
            />
          </Field>
          <Field label="Notes" htmlFor="req-notes" className="sm:col-span-2">
            <Input
              id="req-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional"
            />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
