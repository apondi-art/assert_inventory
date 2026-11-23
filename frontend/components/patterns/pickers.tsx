"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { Option } from "@/components/ui/simple-select";
import { api } from "@/lib/api";

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

interface PickerProps {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}

type AssetRow = { id: string; asset_no: string; description: string; owner_name?: string | null };
const assetLabel = (a: AssetRow) => `${a.asset_no} — ${a.description}${a.owner_name ? ` (${a.owner_name})` : ""}`;

/**
 * Pick an asset from the register by number, description or serial number.
 * Searches on the server, so it works however large the register is.
 */
export function AssetPicker({ value, onChange, placeholder = "Search by asset number, description or serial", ...rest }: PickerProps) {
  const [text, setText] = useState("");
  const q = useDebounced(text.trim());
  const [picked, setPicked] = useState<Option | null>(null);

  const list = useQuery({
    queryKey: ["asset-picker", q],
    queryFn: () => api.get<{ data: AssetRow[] }>("/assets/assets", { q: q || undefined, pageSize: 20 }),
    staleTime: 30_000,
  });
  // Resolve the label of a value set from outside (e.g. a pre-filled form).
  const current = useQuery({
    queryKey: ["asset", value],
    queryFn: () => api.get<AssetRow>(`/assets/assets/${value}`),
    enabled: !!value && picked?.value !== value,
    staleTime: 300_000,
  });

  const options: Option[] = (list.data?.data ?? []).map((a) => ({ value: a.id, label: assetLabel(a) }));
  const selected = picked?.value === value ? picked : current.data ? { value, label: assetLabel(current.data) } : null;
  if (selected && !options.some((o) => o.value === selected.value)) options.unshift(selected);

  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={(v) => { setPicked(options.find((o) => o.value === v) ?? null); onChange(v); }}
      options={options}
      placeholder={placeholder}
      onSearchChange={setText}
      loading={list.isFetching && !list.data}
      emptyText="No assets found."
    />
  );
}

type DeptRow = { id: string; name: string };

/** Pick a department by name. */
export function DepartmentPicker({ value, onChange, placeholder = "Choose a department", ...rest }: PickerProps) {
  const q = useQuery<DeptRow[]>({
    queryKey: ["core-departments"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 300_000,
  });
  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={onChange}
      options={(q.data ?? []).map((d) => ({ value: d.id, label: d.name }))}
      placeholder={placeholder}
      emptyText={q.isLoading ? "Loading departments…" : "No departments."}
    />
  );
}

type CodeValueRow = { id: string; name: string };

/** Pick a value from a code table (e.g. "condition"). */
export function CodeValuePicker({ set, value, onChange, placeholder = "Choose…", ...rest }: PickerProps & { set: string }) {
  const q = useQuery<CodeValueRow[]>({
    queryKey: ["code-values", set],
    queryFn: () => api.get(`/core/codes/${set}`),
    staleTime: 300_000,
  });
  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={onChange}
      options={(q.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
      placeholder={placeholder}
      emptyText={q.isLoading ? "Loading…" : "Nothing to choose from."}
    />
  );
}

type StoreRow = { id: string; name: string; code: string };

/** Pick an active inventory store. */
export function StorePicker({ value, onChange, placeholder = "Choose a store", ...rest }: PickerProps) {
  const q = useQuery<StoreRow[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 300_000,
  });
  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={onChange}
      options={(q.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
      placeholder={placeholder}
      emptyText={q.isLoading ? "Loading stores…" : "No stores."}
    />
  );
}

type StockRow = { variant_id: string; variant_name: string; item_name: string; quantity: string | number; unit_of_measure: string };

/** Pick an item held in a store, showing the quantity on hand. Disabled until a store is chosen. */
export function StoreItemPicker({ storeId, value, onChange, placeholder, ...rest }: PickerProps & { storeId: string }) {
  const q = useQuery<StockRow[]>({
    queryKey: ["inventory-store-stock", storeId],
    queryFn: () => api.get(`/inventory/stores/${storeId}/stock`),
    enabled: !!storeId,
    staleTime: 30_000,
  });
  const options = (q.data ?? []).map((r) => ({
    value: r.variant_id,
    label: `${r.item_name} — ${r.variant_name} (${Number(r.quantity).toLocaleString("en-KE")} ${r.unit_of_measure} on hand)`,
  }));
  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={onChange}
      options={options}
      placeholder={placeholder ?? (storeId ? "Choose an item" : "Choose a store first")}
      emptyText={!storeId ? "Choose a store first." : q.isLoading ? "Loading items…" : "This store holds no items."}
    />
  );
}

type BorrowerRow = { id: string; full_name: string; job_title?: string | null; department_name?: string | null };
const borrowerLabel = (b: BorrowerRow) =>
  `${b.full_name}${b.job_title ? `, ${b.job_title}` : ""}${b.department_name ? ` (${b.department_name})` : ""}`;

/**
 * Pick a person to sign an asset out to. Uses the sign-out people search, so it
 * works for anyone who can create sign-outs and lists only people in their scope.
 */
export function BorrowerPicker({ value, onChange, placeholder = "Search by name or personal number", ...rest }: PickerProps) {
  const [text, setText] = useState("");
  const q = useDebounced(text.trim());
  const [picked, setPicked] = useState<Option | null>(null);

  const list = useQuery({
    queryKey: ["borrower-picker", q],
    queryFn: () => api.get<BorrowerRow[]>("/assets/signouts/borrowers", { q: q || undefined, limit: 20 }),
    staleTime: 30_000,
  });
  const current = useQuery({
    queryKey: ["borrower", value],
    queryFn: () => api.get<BorrowerRow>(`/assets/signouts/borrowers/${value}`),
    enabled: !!value && picked?.value !== value,
    staleTime: 300_000,
  });

  const options: Option[] = (list.data ?? []).map((b) => ({ value: b.id, label: borrowerLabel(b) }));
  const selected = picked?.value === value ? picked : current.data ? { value, label: borrowerLabel(current.data) } : null;
  if (selected && !options.some((o) => o.value === selected.value)) options.unshift(selected);

  return (
    <SearchableSelect
      {...rest}
      value={value || null}
      onChange={(v) => { setPicked(options.find((o) => o.value === v) ?? null); onChange(v); }}
      options={options}
      placeholder={placeholder}
      onSearchChange={setText}
      loading={list.isFetching && !list.data}
      emptyText="No people found."
    />
  );
}
