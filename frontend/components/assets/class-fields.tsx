"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Field } from "@/components/patterns/field";
import { api } from "@/lib/api";

export interface ClassField {
  key: string;
  label: string;
  /** `gps` is "latitude, longitude" in decimal degrees. */
  type: "text" | "number" | "date" | "select" | "gps";
  options?: string[];
  required?: boolean;
  hint?: string;
  unit?: string;
  /** Choosing a value pre-fills another field (e.g. class of road → type of road). */
  fills?: { key: string; values: Record<string, string> };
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

/**
 * Apply one field change, plus whatever it pre-fills (`fills`). The filled field is replaced
 * only while it is empty, or still holds the value the previous choice filled in and the
 * person has not set it themselves (`touched`). So a value picked by hand is never
 * overwritten, even one that matches the default.
 */
export function applyClassFieldChange(
  fields: ClassField[], values: ClassValues, key: string, value: string, touched: ReadonlySet<string> = new Set(),
): ClassValues {
  const next = { ...values, [key]: value };
  const fills = fields.find((f) => f.key === key)?.fills;
  if (fills) {
    const current = values[fills.key] ?? "";
    const previousFill = fills.values[values[key] ?? ""] ?? "";
    if (current === "" || (!touched.has(fills.key) && current === previousFill)) next[fills.key] = fills.values[value] ?? "";
  }
  return next;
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
            {f.type === "gps" ? (
              <GpsInput id={id} value={values[f.key] ?? ""} onChange={(v) => onChange(f.key, v)} />
            ) : f.type === "select" ? (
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

/** A "latitude, longitude" text box with a button that fills it from the device's location. */
function GpsInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!("geolocation" in navigator)) { toast.error("This browser cannot share its location. Type the coordinates instead."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const round = (n: number) => String(Number(n.toFixed(6)));
        onChange(`${round(pos.coords.latitude)}, ${round(pos.coords.longitude)}`);
        const metres = Math.round(pos.coords.accuracy);
        if (metres > 50) toast.warning(`Location captured, but only accurate to about ${metres} m. Move to open ground and try again, or type the coordinates.`);
        else toast.success(`Location captured (accurate to about ${metres} m).`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Location access was refused. Allow it in the browser, or type the coordinates." : "Could not get the location. Type the coordinates instead.");
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  };
  return (
    <div className="flex gap-2">
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="-0.0917, 34.7680" inputMode="decimal" autoComplete="off" />
      <Button type="button" variant="outline" size="icon" onClick={locate} disabled={locating}
        aria-label="Use my current location" title="Use my current location">
        <LocateFixed className={locating ? "size-4 animate-pulse" : "size-4"} />
      </Button>
      <span className="sr-only" role="status" aria-live="polite">{locating ? "Finding your location…" : ""}</span>
    </div>
  );
}

/** Link that opens a "lat, lng" point on OpenStreetMap; plain text when the value is not a point. */
function GpsValue({ value }: { value: string }) {
  const m = /^\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)\s*$/.exec(value);
  if (!m) return <>{value}</>;
  const href = `https://www.openstreetmap.org/?mlat=${m[1]}&mlon=${m[2]}#map=17/${m[1]}/${m[2]}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
      <MapPin className="size-3.5" aria-hidden />{value}<span className="sr-only"> (opens a map)</span>
    </a>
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
              <dd className="text-right sm:text-left">{f.type === "gps" ? <GpsValue value={shown} /> : f.unit === "KES" && f.type === "number" ? `KES ${shown}` : shown}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
