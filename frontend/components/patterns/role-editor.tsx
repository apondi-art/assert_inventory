"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SimpleSelect } from "@/components/ui/simple-select";
import { useOrg, useOwners } from "@/lib/hooks";
import { ROLE_OPTIONS, defaultScope } from "@/lib/roles";
import type { RoleCode } from "@/lib/types";

export interface RoleAssignment {
  role: RoleCode;
  scopeType: string;
  scopeIds: string[];
}

/** Role + scope picker: department / store roles need the departments or stores they cover. */
export function RoleEditor({ value, onChange }: { value: RoleAssignment[]; onChange: (v: RoleAssignment[]) => void }) {
  const owners = useOwners();
  const stores = useOrg("store");
  const set = (i: number, p: Partial<RoleAssignment>) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="grid gap-3">
      {value.map((r, i) => {
        const options = r.scopeType === "store" ? stores.data ?? [] : owners.data;
        return (
          <div key={i} className="grid gap-2 rounded-lg border bg-muted/30 p-3">
            <div className="flex items-center gap-2">
              <SimpleSelect aria-label="Role" value={r.role} onChange={(v) => set(i, { role: v as RoleCode, scopeType: defaultScope(v as RoleCode), scopeIds: [] })} options={ROLE_OPTIONS} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove role" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
            {(r.scopeType === "department" || r.scopeType === "store") && (
              <fieldset className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border bg-card p-2">
                <legend className="px-1 text-xs text-muted-foreground">{r.scopeType === "store" ? "Stores covered" : "Departments covered"}</legend>
                {options.map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={r.scopeIds.includes(o.id)} onCheckedChange={(c) => set(i, { scopeIds: c ? [...r.scopeIds, o.id] : r.scopeIds.filter((x) => x !== o.id) })} /> {o.name}
                  </label>
                ))}
              </fieldset>
            )}
            {r.scopeType === "own" && <p className="text-xs text-muted-foreground">Sees only the assets assigned to this person.</p>}
            {r.scopeType === "county" && <p className="text-xs text-muted-foreground">County-wide.</p>}
          </div>
        );
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange([...value, { role: "DASO", scopeType: "department", scopeIds: [] }])}><Plus className="size-4" /> Add role</Button>
    </div>
  );
}
