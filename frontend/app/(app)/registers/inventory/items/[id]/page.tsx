"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, AlertCircle } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { useCodes } from "@/lib/hooks";
import { SerialRegister } from "@/components/inventory/serials";

interface Variant {
  id: string;
  code: string;
  name: string;
  make?: string;
  model?: string;
  specification?: string;
  reorder_level: number;
  capitalisation_flag: boolean;
  capitalisation_threshold?: string;
  asset_class_code?: string;
  serial_tracked: boolean;
  active: boolean;
}

interface ItemDetail {
  id: string;
  code: string;
  name: string;
  category_name: string;
  unit_of_measure: string;
  description?: string;
  variants: Variant[];
}

export default function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const assetClassesQ = useCodes("asset_class"); // pulled from database — HAMU manages via Code Tables
  const assetClasses = (assetClassesQ.data ?? []).filter((c: any) => c.code !== "WIP");

  const [openVariant, setOpenVariant] = useState(false);
  const [form, setForm] = useState({
    code: "", name: "", make: "", model: "", specification: "",
    reorderLevel: "0", capitalisationFlag: false, capitalisationThreshold: "", assetClassCode: "", serialTracked: false,
  });

  const q = useQuery<ItemDetail>({
    queryKey: ["inventory-item", id],
    queryFn: () => api.get(`/inventory/items/${id}`),
    staleTime: 30_000,
  });

  const canCreate = can("inventory.item.create");
  const item = q.data;

  const formOk = form.code.trim().length >= 2 && form.name.trim().length >= 2 &&
    (!form.capitalisationFlag || (!!form.capitalisationThreshold && Number(form.capitalisationThreshold) > 0 && !!form.assetClassCode));

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!item) return <div className="p-8 text-destructive">Item not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/inventory/items" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Stock items
        </Link>
      </div>

      <PageHeader
        title={item.name}
        description={`${item.code} · ${item.category_name} · ${item.unit_of_measure}`}
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ code: "", name: "", make: "", model: "", specification: "", reorderLevel: "0", capitalisationFlag: false, capitalisationThreshold: "", assetClassCode: "", serialTracked: false }); setOpenVariant(true); }}>
              <Plus className="size-4" /> Add variant
            </Button>
          )
        }
      />

      {/* Item metadata */}
      <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Item code</div>
          <div className="font-mono font-medium">{item.code}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Category</div>
          <div>{item.category_name}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Unit of measure</div>
          <div>{item.unit_of_measure}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Variants</div>
          <div>{item.variants.length}</div>
        </div>
        {item.description && (
          <div className="col-span-2 sm:col-span-4">
            <div className="text-xs text-muted-foreground">Description</div>
            <div>{item.description}</div>
          </div>
        )}
      </div>

      {/* Variants table */}
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">
        Variants — specific makes and models
      </h2>

      <ResponsiveTable
        rows={item.variants}
        rowKey={(r) => r.id}
        columns={[
          { key: "code", label: "Variant code" },
          { key: "name", label: "Name / description" },
          { key: "make", label: "Make", render: (r) => r.make ?? "—" },
          { key: "model", label: "Model", render: (r) => r.model ?? "—" },
          {
            key: "reorder_level",
            label: "Reorder level",
            align: "right",
            render: (r) => r.reorder_level > 0 ? r.reorder_level.toLocaleString() : "—",
          },
          {
            key: "capitalisation_flag",
            label: "Capitalise",
            render: (r) =>
              r.capitalisation_flag ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  ✓ KES {Number(r.capitalisation_threshold).toLocaleString()}
                </span>
              ) : (
                <span className="text-muted-foreground text-xs">No</span>
              ),
          },
          {
            key: "serial_tracked",
            label: "Serial nos.",
            render: (r) => r.serial_tracked
              ? <span className="inline-flex items-center rounded-full bg-info-soft px-2 py-0.5 text-xs font-medium text-info-soft-foreground">Tracked</span>
              : <span className="text-muted-foreground text-xs">No</span>,
          },
          {
            key: "asset_class_code",
            label: "Asset class",
            render: (r) => r.asset_class_code
              ? (assetClasses.find((c: any) => c.code === r.asset_class_code)?.name ?? r.asset_class_code)
              : "—",
          },
        ]}
        empty="No variants yet. Click 'Add variant' to define the specific makes and models for this item."
      />

      {item.variants.filter((v) => v.serial_tracked).map((v) => (
        <SerialRegister key={v.id} variantId={v.id} title={v.name} />
      ))}

      {/* Add Variant dialog */}
      <FormDialog
        open={openVariant}
        onOpenChange={setOpenVariant}
        title={`Add variant to ${item.name}`}
        description={`A variant is a specific make/model — e.g. 'Bic Cristal Blue 1.0mm' for item 'Pens'. Stock balances are tracked at the variant level.`}
        submitLabel="Add variant"
        disabled={!formOk}
        onSubmit={async () => {
          await api.post(`/inventory/items/${id}/variants`, {
            code: form.code.toUpperCase(),
            name: form.name,
            make: form.make || null,
            model: form.model || null,
            specification: form.specification || null,
            reorderLevel: Number(form.reorderLevel) || 0,
            capitalisationFlag: form.capitalisationFlag,
            capitalisationThreshold: form.capitalisationFlag && form.capitalisationThreshold ? Number(form.capitalisationThreshold) : null,
            assetClassCode: form.capitalisationFlag && form.assetClassCode ? form.assetClassCode : null,
            serialTracked: form.serialTracked,
          });
          toast.success(`Variant "${form.name}" added.`);
          qc.invalidateQueries({ queryKey: ["inventory-item", id] });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Variant name" htmlFor="v-name" required>
            <Input
              id="v-name"
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                const slug = name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
                const code = slug ? `${item.code}-${slug}` : "";
                setForm({ ...form, name, code });
              }}
              placeholder="e.g. Bic Cristal Blue 1.0mm"
            />
          </Field>
          <Field label="Variant code" htmlFor="v-code" required hint="Auto-generated — edit if needed">
            <Input
              id="v-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder={`e.g. ${item.code}-BIC-BLUE`}
              maxLength={40}
            />
          </Field>
          <Field label="Make / brand" htmlFor="v-make">
            <Input
              id="v-make"
              value={form.make}
              onChange={(e) => setForm({ ...form, make: e.target.value })}
              placeholder="e.g. Bic"
            />
          </Field>
          <Field label="Model" htmlFor="v-model">
            <Input
              id="v-model"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder="e.g. Cristal 1.0mm"
            />
          </Field>
          <Field label={`Reorder level (${item.unit_of_measure})`} htmlFor="v-reorder">
            <Input
              id="v-reorder"
              type="number"
              min="0"
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
            />
          </Field>
          <Field label="Specification" htmlFor="v-spec">
            <Input
              id="v-spec"
              value={form.specification}
              onChange={(e) => setForm({ ...form, specification: e.target.value })}
              placeholder="e.g. Blue ink, ballpoint"
            />
          </Field>
        </div>

        {/* Serial numbers */}
        <div className="rounded-lg border bg-muted/40 p-4">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={form.serialTracked}
              onChange={(e) => setForm({ ...form, serialTracked: e.target.checked })}
              className="size-4 rounded"
            />
            <div>
              <div className="font-medium text-sm">Track serial numbers</div>
              <div className="text-xs text-muted-foreground">
                Each unit has its own serial number (laptops, phones, meters…). It is recorded on the GRN, and issues and transfers name the units that move. Quantities are whole units.
              </div>
            </div>
          </label>
        </div>

        {/* Capitalisation toggle */}
        <div className="rounded-lg border bg-muted/40 p-4">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={form.capitalisationFlag}
              onChange={(e) => setForm({ ...form, capitalisationFlag: e.target.checked, capitalisationThreshold: "", assetClassCode: "" })}
              className="size-4 rounded"
            />
            <div>
              <div className="font-medium text-sm">Capitalise on receipt</div>
              <div className="text-xs text-muted-foreground">
                When this variant arrives on a GRN and costs more than the threshold, automatically create an asset registration.
              </div>
            </div>
          </label>

          {form.capitalisationFlag && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Capitalisation threshold (KES)" htmlFor="v-threshold" required>
                <Input
                  id="v-threshold"
                  type="number"
                  min="1"
                  step="1"
                  value={form.capitalisationThreshold}
                  onChange={(e) => setForm({ ...form, capitalisationThreshold: e.target.value })}
                  placeholder="e.g. 85000"
                />
              </Field>
              <Field label="Asset class" htmlFor="v-class" required>
                <select
                  id="v-class"
                  value={form.assetClassCode}
                  onChange={(e) => setForm({ ...form, assetClassCode: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                >
                  <option value="">Choose…</option>
                  {assetClasses.map((c: any) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 flex items-start gap-2 text-xs text-amber-700 bg-amber-50 rounded-md px-3 py-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                Any receipt of this variant above KES {form.capitalisationThreshold ? Number(form.capitalisationThreshold).toLocaleString() : "…"} will auto-create an asset registration in the {assetClasses.find((c: any) => c.code === form.assetClassCode)?.name ?? "chosen"} class.
              </div>
            </div>
          )}
        </div>
      </FormDialog>
    </>
  );
}
