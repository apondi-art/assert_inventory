"use client";

import { Plus, Store, Upload, BarChart2 } from "lucide-react";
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
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface DeptOption { id: string; name: string }
interface StoreRow {
  id: string;
  code: string;
  name: string;
  store_type: "main" | "departmental";
  department_name?: string;
  location?: string;
  active: boolean;
}

export default function InventoryStoresPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", storeType: "departmental" as "main" | "departmental", departmentId: "", location: "" });

  const storesQ = useQuery<StoreRow[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 60_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-departments"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 300_000,
  });

  const canCreate = can("inventory.store.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const stores = storesQ.data ?? [];
  const depts = deptsQ.data ?? [];
  const deptRequired = form.storeType === "departmental";
  const formOk = form.code.trim().length >= 2 && form.name.trim().length >= 2
    && (!deptRequired || !!form.departmentId);

  return (
    <>
      <PageHeader
        title="Stores"
        description="County stores where stock is received, held, and issued from."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/stores")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ code: "", name: "", storeType: "departmental", departmentId: "", location: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New store
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={stores}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "store_type",
            label: "Type",
            render: (r) => (
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                r.store_type === "main"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-muted text-muted-foreground"
              }`}>
                <Store className="size-3" />
                {r.store_type === "main" ? "Main store" : "Departmental"}
              </span>
            ),
          },
          { key: "code", label: "Code" },
          { key: "name", label: "Store name" },
          { key: "department_name", label: "Department", render: (r) => r.department_name ?? "—" },
          { key: "location", label: "Location", render: (r) => r.location ?? "—" },
        ]}
        empty="No stores found."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New store"
        description="A store holds physical stock. The Main County Store receives from suppliers; departmental stores receive from the main store via issue notes."
        submitLabel="Create store"
        disabled={!formOk}
        onSubmit={async () => {
          await api.post("/inventory/stores", {
            code: form.code.toUpperCase(),
            name: form.name,
            storeType: form.storeType,
            departmentId: form.departmentId || null,
            location: form.location || null,
          });
          toast.success(`Store "${form.name}" created.`);
          qc.invalidateQueries({ queryKey: ["inventory-stores"] });
          setOpenNew(false);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store type" htmlFor="st-type" required>
            <SimpleSelect
              id="st-type"
              value={form.storeType}
              onChange={(v) => setForm({ ...form, storeType: v as "main" | "departmental", departmentId: "" })}
              options={[
                { value: "main", label: "Main County Store" },
                { value: "departmental", label: "Departmental store" },
              ]}
            />
          </Field>
          {deptRequired && (
            <Field label="Department" htmlFor="st-dept" required>
              <SimpleSelect
                id="st-dept"
                value={form.departmentId}
                onChange={(v) => setForm({ ...form, departmentId: v })}
                options={depts.map((d) => ({ value: d.id, label: d.name }))}
                placeholder="Choose department…"
              />
            </Field>
          )}
          <Field label="Location" htmlFor="st-loc">
            <Input
              id="st-loc"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Finance Block, Ground Floor"
            />
          </Field>
          <Field label="Store code" htmlFor="st-code" required>
            <Input
              id="st-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="e.g. HEALTHSTORE"
              maxLength={20}
            />
          </Field>
          <Field label="Store name" htmlFor="st-name" required>
            <Input
              id="st-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Health Departmental Store"
            />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
