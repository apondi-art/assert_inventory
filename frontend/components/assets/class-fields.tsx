"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Map as MapIcon, MapPin, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Field } from "@/components/patterns/field";
import { api } from "@/lib/api";
import { formatGps, gpsListProblems, gpsPoint, parseGps, pointLabel } from "@/lib/gps";

export interface ClassField {
  key: string;
  label: string;
  /** `gps` is "latitude, longitude" in decimal degrees; `gps_list` is several, labelled A, B, C… */
  type: "text" | "number" | "date" | "select" | "gps" | "gps_list";
  options?: string[];
  required?: boolean;
  hint?: string;
  unit?: string;
  /** Choosing a value pre-fills another field (e.g. class of road → type of road). */
  fills?: { key: string; values: Record<string, string> };
  /** `gps_list`: rows shown on a new form, and how many points a list must have if given. */
  points?: { shown: number; min: number; max: number };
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

/** Form values by field key. A `gps_list` is held as text, one point per line (blank rows included). */
export type ClassValues = Record<string, string>;

/** True when every required field for the class has a value. */
export function classFieldsComplete(fields: ClassField[], values: ClassValues): boolean {
  return fields.every((f) => !f.required || (values[f.key] ?? "").trim() !== "");
}

/** True when every GPS value typed so far is one the server will accept. */
export function classFieldsValid(fields: ClassField[], values: ClassValues): boolean {
  return fields.every((f) => {
    const v = values[f.key] ?? "";
    if (f.type === "gps") return v.trim() === "" || parseGps(v) !== null;
    if (f.type === "gps_list") return gpsListProblems(v, f.points ?? { min: 1, max: 26 }).length === 0;
    return true;
  });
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
          // content-start: a field beside a taller one keeps its hint under its own box.
          // A list of corners is tall, so it gets a row of its own.
          <Field key={f.key} label={label} htmlFor={id} required={f.required} hint={f.hint}
            className={f.type === "gps_list" ? "content-start sm:col-span-2" : "content-start"}>
            {f.type === "gps" ? (
              <GpsInput id={id} value={values[f.key] ?? ""} onChange={(v) => onChange(f.key, v)} />
            ) : f.type === "gps_list" ? (
              <GpsListInput id={id} value={values[f.key] ?? ""} onChange={(v) => onChange(f.key, v)} points={f.points ?? { shown: 4, min: 3, max: 26 }} />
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

/** Where to get coordinates, for anyone filling a GPS field without a GPS device. */
export function GpsHelp() {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none">How to get the coordinates</summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        <li>Standing at the spot: press the location button next to the box.</li>
        <li>On a map: in Google Maps, press and hold (or right-click) the spot. The coordinates appear at the top; copy them and paste them here.</li>
        <li>Latitude first, then longitude, in decimal degrees. Kisumu is about -0.09, 34.77.</li>
        <li>Once a point is entered, the map button opens it so you can check it is in the right place.</li>
      </ul>
    </details>
  );
}

/** OpenStreetMap at a point. */
const mapUrl = (p: { lat: number; lng: number }) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;

/**
 * A "latitude, longitude" text box with a button that fills it from the device's location,
 * a link to check the point on a map, and an error once a value that is not a point is left.
 * `help` adds a short how-to under the box (lists show it once for all their rows).
 */
export function GpsInput({ id, value, onChange, help = true, label }: {
  id: string; value: string; onChange: (v: string) => void; help?: boolean;
  /** Accessible name for the box when it has no visible label of its own (e.g. "Corner B"). */
  label?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [left, setLeft] = useState(false);
  const point = gpsPoint(value);
  const bad = left && value.trim() !== "" && !point;
  const locate = () => {
    if (!("geolocation" in navigator)) { toast.error("This browser cannot share its location. Type the coordinates instead."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange(formatGps(pos.coords.latitude, pos.coords.longitude));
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
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => setLeft(true)}
          placeholder="-0.0917, 34.7680" inputMode="decimal" autoComplete="off" aria-label={label}
          aria-invalid={bad || undefined} aria-describedby={bad ? errorId : undefined} />
        <Button type="button" variant="outline" size="icon" onClick={locate} disabled={locating}
          aria-label={label ? `Use my current location for ${label}` : "Use my current location"} title="Use my current location">
          <LocateFixed className={locating ? "size-4 animate-pulse" : "size-4"} />
        </Button>
        {point ? (
          <a href={mapUrl(point)} target="_blank" rel="noopener noreferrer" title="Check this point on a map"
            className={buttonVariants({ variant: "outline", size: "icon" })}
            aria-label={label ? `Check ${label} on a map (opens a map)` : "Check this point on a map (opens a map)"}>
            <MapIcon className="size-4" aria-hidden />
          </a>
        ) : (
          <Button type="button" variant="outline" size="icon" disabled title="Enter a point to check it on a map" aria-label="Check this point on a map">
            <MapIcon className="size-4" aria-hidden />
          </Button>
        )}
        <span className="sr-only" role="status" aria-live="polite">{locating ? "Finding your location…" : ""}</span>
      </div>
      {bad && (
        <p id={errorId} className="text-xs text-destructive">
          Not a point. Type latitude, then longitude, in decimal degrees, e.g. -0.0917, 34.7680.
        </p>
      )}
      {help && <GpsHelp />}
    </div>
  );
}

/**
 * A list of GPS points (a plot's boundary corners), one row per corner labelled A, B, C…,
 * held as text with one point per line. Starts with `points.shown` rows; more can be added
 * up to `points.max`, and the added ones removed.
 */
export function GpsListInput({ id, value, onChange, points }: {
  id: string; value: string; onChange: (v: string) => void; points: { shown: number; min: number; max: number };
}) {
  const typed = value === "" ? [] : value.split("\n");
  const rows = typed.length >= points.shown ? typed : [...typed, ...Array(points.shown - typed.length).fill("")];
  // All blank and no rows added: store nothing. Added rows are kept even while blank.
  const set = (next: string[]) => onChange(next.length <= points.shown && next.every((r) => r.trim() === "") ? "" : next.join("\n"));
  const problems = gpsListProblems(value, points).filter((p) => !/is not a point/.test(p)); // each row shows its own
  return (
    <div className="max-w-xl space-y-2" id={id}>
      <GpsHelp />
      {rows.map((r, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-2 w-5 shrink-0 text-center text-sm font-medium text-muted-foreground" aria-hidden>{pointLabel(i)}</span>
          <div className="min-w-0 flex-1">
            <GpsInput id={`${id}-${i}`} value={r} help={false} label={`Corner ${pointLabel(i)}`}
              onChange={(v) => set(rows.map((x, j) => (j === i ? v : x)))} />
          </div>
          {/* Blank rows at the end don't count, so only rows added beyond the starting ones need removing. */}
          {rows.length > points.shown && (
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove corner ${pointLabel(i)}`} title="Remove this corner"
              onClick={() => set(rows.filter((_, j) => j !== i))}>
              <X className="size-4" />
            </Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        {rows.length < points.max && (
          <Button type="button" variant="outline" size="sm" onClick={() => set([...rows, ""])}>
            <Plus className="size-4" /> Add corner
          </Button>
        )}
        <span className="text-xs text-muted-foreground">Optional. At least {points.min} corners if used.</span>
      </div>
      {problems.length > 0 && typed.some((t) => t.trim() !== "") && (
        <ul className="text-xs text-destructive" aria-live="polite">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
    </div>
  );
}

/** Link that opens a "lat, lng" point on OpenStreetMap; plain text when the value is not a point. */
export function GpsValue({ value }: { value: string }) {
  const p = gpsPoint(value);
  if (!p) return <>{value}</>;
  const href = mapUrl(p);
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
              <dd className="text-right sm:text-left">
                {f.type === "gps_list" && Array.isArray(v) ? (
                  <ol className="space-y-0.5">
                    {v.map((p, i) => <li key={i}><span className="mr-1 text-muted-foreground">{pointLabel(i)}</span><GpsValue value={String(p)} /></li>)}
                  </ol>
                ) : f.type === "gps" ? <GpsValue value={shown} /> : f.unit === "KES" && f.type === "number" ? `KES ${shown}` : shown}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
