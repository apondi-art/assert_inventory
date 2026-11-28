"use client";

import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Field } from "@/components/patterns/field";
import { api } from "@/lib/api";

export interface ClassField {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  options?: string[];
  required?: boolean;
  hint?: string;
  unit?: string;
}

/** A document a class expects (title deed, log book…). `supporting` is the catch-all every class has. */
export interface ClassDocument { docType: string; label: string; hint?: string }

/** Standard columns a class asks for beyond the common ones; the value is the label to show. */
export interface StandardFieldUse {
  serialNo?: string; makeModel?: string; acquisitionDate?: string; commissionedDate?: string;
  yearOfPurchase?: string; modeOfAcquisition?: string; condition?: string;
}

/** Extra registration fields, and which standard fields apply, per asset class. The server owns the list. */
export function useClassFields() {
  return useQuery({
    queryKey: ["asset-class-fields"],
    queryFn: () => api.get<Record<string, { fields: ClassField[]; standard: StandardFieldUse; documents: ClassDocument[] }>>("/assets/class-fields"),
    staleTime: 600_000,
  });
}

export type ClassValues = Record<string, string>;

/** True when every required field for the class has a value. */
export function classFieldsComplete(fields: ClassField[], values: ClassValues): boolean {
  return fields.every((f) => !f.required || (values[f.key] ?? "").trim() !== "");
}

/** Form inputs for the fields of one asset class. Renders nothing for a class with none. */
export function ClassFieldInputs({ fields, values, onChange }: {
  fields: ClassField[];
  values: ClassValues;
  onChange: (key: string, value: string) => void;
}) {
  if (!fields.length) return null;
  return (
    <>
      {fields.map((f) => {
        const id = `cf-${f.key}`;
        const label = f.unit && f.unit !== "KES" ? `${f.label} (${f.unit})` : f.unit === "KES" ? `${f.label} (KES)` : f.label;
        return (
          <Field key={f.key} label={label} htmlFor={id} required={f.required} hint={f.hint}>
            {f.type === "select" ? (
              <SimpleSelect id={id} value={values[f.key] ?? ""} onChange={(v) => onChange(f.key, v)}
                options={f.options!.map((o) => ({ value: o, label: o }))} placeholder="Choose…" />
            ) : (
              <Input id={id} value={values[f.key] ?? ""} onChange={(e) => onChange(f.key, e.target.value)}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                inputMode={f.type === "number" ? "decimal" : undefined} min={f.type === "number" ? "0" : undefined}
                step={f.type === "number" ? "any" : undefined} />
            )}
          </Field>
        );
      })}
    </>
  );
}

/** Read-only list of the class details an asset or registration holds. */
export function ClassFieldsView({ classCode, attrs, className }: {
  classCode: string;
  attrs: Record<string, unknown> | null | undefined;
  className?: string;
}) {
  const q = useClassFields();
  const fields = (q.data?.[classCode]?.fields ?? []).filter((f) => attrs?.[f.key] != null && attrs[f.key] !== "");
  if (!fields.length) return null;
  return (
    <div className={className ?? "rounded-lg border bg-card p-4"}>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Class details</h3>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => {
          const v = attrs![f.key];
          const shown = f.type === "number" ? `${Number(v).toLocaleString("en-KE")}${f.unit && f.unit !== "KES" ? ` ${f.unit}` : ""}` : String(v);
          return (
            <div key={f.key} className="flex justify-between gap-2 text-sm sm:block">
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="text-right sm:text-left">{f.unit === "KES" && f.type === "number" ? `KES ${shown}` : shown}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
