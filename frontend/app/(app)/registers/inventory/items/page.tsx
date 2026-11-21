"use client";

import { Plus, Tag, ChevronRight } from "lucide-react";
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

interface Category { id: string; code: string; name: string; description?: string }
interface Item { id: string; code: string; name: string; category_name: string; unit_of_measure: string; active: boolean }

export default function InventoryItemsPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [filterCategory, setFilterCategory] = useState("");
  const [filterQ, setFilterQ] = useState("");
  const [openNewCategory, setOpenNewCategory] = useState(false);
  const [openNewItem, setOpenNewItem] = useState(false);

  const [catForm, setCatForm] = useState({ code: "", name: "", description: "" });
  const [itemForm, setItemForm] = useState({ code: "", name: "", categoryId: "", unitOfMeasure: "", description: "" });

  const categoriesQ = useQuery<Category[]>({
    queryKey: ["inventory-categories"],
    queryFn: () => api.get("/inventory/categories"),
    staleTime: 60_000,
  });

  const itemsQ = useQuery<Item[]>({
    queryKey: ["inventory-items", filterCategory],
    queryFn: () => api.get("/inventory/items", filterCategory ? { categoryId: filterCategory } : undefined),
    staleTime: 30_000,
  });

  const canCreate = can("inventory.item.create");
  const categories = categoriesQ.data ?? [];

  const filteredItems = (itemsQ.data ?? []).filter((i) =>
    !filterQ || i.name.toLowerCase().includes(filterQ.toLowerCase()) || i.code.toLowerCase().includes(filterQ.toLowerCase())
  );

  const catFormOk = catForm.code.trim().length >= 2 && catForm.name.trim().length >= 2;
  const itemFormOk = itemForm.code.trim().length >= 2 && itemForm.name.trim().length >= 2 && !!itemForm.categoryId && itemForm.unitOfMeasure.trim().length >= 1;

  return (
    <>
      <PageHeader
        title="Stock items"
        description="Item master: categories, items, and their variants (makes and models)."
        actions={
          canCreate && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setCatForm({ code: "", name: "", description: "" }); setOpenNewCategory(true); }}>
                <Tag className="size-4" /> New category
              </Button>
              <Button onClick={() => { setItemForm({ code: "", name: "", categoryId: "", unitOfMeasure: "", description: "" }); setOpenNewItem(true); }}>
                <Plus className="size-4" /> New item
              </Button>
            </div>
          )
        }
      />

      {/* Filter bar */}
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          placeholder="Search items…"
          value={filterQ}
          onChange={(e) => setFilterQ(e.target.value)}
          className="w-56"
        />
        <SimpleSelect
          value={filterCategory}
          onChange={setFilterCategory}
          options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          className="w-52"
        />
      </div>

      {/* Category chips */}
      {categories.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setFilterCategory(filterCategory === c.id ? "" : c.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filterCategory === c.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-muted text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              <Tag className="size-3" />
              {c.code} · {c.name}
            </button>
          ))}
        </div>
      )}

      <ResponsiveTable
        rows={filteredItems}
        rowKey={(r) => r.id}
        columns={[
          { key: "code", label: "Item code" },
          { key: "name", label: "Item name" },
          { key: "category_name", label: "Category" },
          { key: "unit_of_measure", label: "Unit" },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/inventory/items/${r.id}`)}>
            View variants <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No items found. Create a category first, then add items to it."
      />

      {/* New Category dialog */}
      <FormDialog
        open={openNewCategory}
        onOpenChange={setOpenNewCategory}
        title="New item category"
        description="Categories group related items together — e.g. Stationery, Fuel, IT Equipment, Cleaning Supplies."
        submitLabel="Create category"
        disabled={!catFormOk}
        onSubmit={async () => {
          await api.post("/inventory/categories", {
            code: catForm.code.toUpperCase(),
            name: catForm.name,
            description: catForm.description || null,
          });
          toast.success(`Category "${catForm.name}" created.`);
          qc.invalidateQueries({ queryKey: ["inventory-categories"] });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" htmlFor="cat-code" required>
            <Input
              id="cat-code"
              value={catForm.code}
              onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })}
              placeholder="e.g. STAT"
              maxLength={20}
            />
          </Field>
          <Field label="Name" htmlFor="cat-name" required>
            <Input
              id="cat-name"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              placeholder="e.g. Stationery"
            />
          </Field>
        </div>
        <Field label="Description" htmlFor="cat-desc">
          <Input
            id="cat-desc"
            value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
            placeholder="Optional — what belongs in this category"
          />
        </Field>
      </FormDialog>

      {/* New Item dialog */}
      <FormDialog
        open={openNewItem}
        onOpenChange={setOpenNewItem}
        title="New stock item"
        description="An item is a type of thing stored in the county stores — e.g. Pens, Printer Paper, Diesel. After creating the item, open it to add specific variants (makes and models)."
        submitLabel="Create item"
        disabled={!itemFormOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/inventory/items", {
            code: itemForm.code.toUpperCase(),
            name: itemForm.name,
            categoryId: itemForm.categoryId,
            unitOfMeasure: itemForm.unitOfMeasure,
            description: itemForm.description || null,
          });
          toast.success(`Item "${itemForm.name}" created. Now add variants to it.`);
          qc.invalidateQueries({ queryKey: ["inventory-items"] });
          router.push(`/registers/inventory/items/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="item-cat" required>
            <SimpleSelect
              id="item-cat"
              value={itemForm.categoryId}
              onChange={(v) => setItemForm({ ...itemForm, categoryId: v })}
              options={categories.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))}
              placeholder="Choose a category…"
            />
          </Field>
          <Field label="Unit of measure" htmlFor="item-uom" required>
            <SimpleSelect
              id="item-uom"
              value={itemForm.unitOfMeasure}
              onChange={(v) => setItemForm({ ...itemForm, unitOfMeasure: v })}
              options={[
                { value: "Pieces", label: "Pieces" },
                { value: "Reams", label: "Reams" },
                { value: "Litres", label: "Litres" },
                { value: "Kilograms", label: "Kilograms" },
                { value: "Metres", label: "Metres" },
                { value: "Boxes", label: "Boxes" },
                { value: "Cartons", label: "Cartons" },
                { value: "Pairs", label: "Pairs" },
                { value: "Sets", label: "Sets" },
                { value: "Rolls", label: "Rolls" },
              ]}
              placeholder="Choose…"
            />
          </Field>
          <Field label="Item code" htmlFor="item-code" required>
            <Input
              id="item-code"
              value={itemForm.code}
              onChange={(e) => setItemForm({ ...itemForm, code: e.target.value.toUpperCase() })}
              placeholder="e.g. PEN"
              maxLength={30}
            />
          </Field>
          <Field label="Item name" htmlFor="item-name" required>
            <Input
              id="item-name"
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              placeholder="e.g. Pens"
            />
          </Field>
        </div>
        <Field label="Description" htmlFor="item-desc">
          <Input
            id="item-desc"
            value={itemForm.description}
            onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
            placeholder="Optional"
          />
        </Field>
      </FormDialog>
    </>
  );
}
