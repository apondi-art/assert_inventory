"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface Role { code: string; shortName: string; name: string; description: string; scope: string; userCount: number; permissionCount: number }
export interface Perm { key: string; label: string; description: string; group: string; statutory: boolean }
export interface Matrix { roles: Role[]; permissions: Perm[]; grants: Record<string, string[]> }
export interface Change { role: string; permissionKey: string; grant: boolean }

interface Ctx {
  matrix: Matrix | undefined;
  loading: boolean;
  has: (role: string, key: string) => boolean;
  isChanged: (role: string, key: string) => boolean;
  toggle: (role: string, key: string, value: boolean) => void;
  pending: Change[];
  discard: () => void;
  openReview: () => void;
  roleName: (code: string) => string;
  permLabel: (key: string) => string;
}
const DraftContext = createContext<Ctx | null>(null);
export const usePermissionDraft = () => {
  const c = useContext(DraftContext);
  if (!c) throw new Error("usePermissionDraft outside provider");
  return c;
};

/** Holds unsaved permission edits while the user moves between the role list and individual roles. */
export function PermissionDraftProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["matrix"], queryFn: () => api.get<Matrix>("/iam/matrix") });
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [review, setReview] = useState(false);
  const [reason, setReason] = useState("");
  const m = q.data;
  const granted = useMemo(() => new Set(Object.entries(m?.grants ?? {}).flatMap(([r, ks]) => ks.map((k) => `${r}|${k}`))), [m]);
  const has = useCallback((r: string, k: string) => (`${r}|${k}` in draft ? draft[`${r}|${k}`]! : granted.has(`${r}|${k}`)), [draft, granted]);
  const isChanged = useCallback((r: string, k: string) => `${r}|${k}` in draft && draft[`${r}|${k}`] !== granted.has(`${r}|${k}`), [draft, granted]);
  const pending = useMemo<Change[]>(() => Object.entries(draft).filter(([k, v]) => granted.has(k) !== v).map(([k, grant]) => { const [role, permissionKey] = k.split("|"); return { role: role!, permissionKey: permissionKey!, grant }; }), [draft, granted]);
  const roleName = useCallback((c: string) => m?.roles.find((r) => r.code === c)?.name ?? c, [m]);
  const permLabel = useCallback((k: string) => m?.permissions.find((p) => p.key === k)?.label ?? k, [m]);
  const propose = useMutation({
    mutationFn: () => api.post("/iam/matrix/changes", { changes: pending, reason }),
    onSuccess: () => { toast.success("Sent for review. A second officer must approve it before anything changes."); setDraft({}); setReason(""); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); },
  });
  const value: Ctx = {
    matrix: m, loading: q.isLoading, has, isChanged, pending, roleName, permLabel,
    toggle: (r, k, v) => setDraft((d) => ({ ...d, [`${r}|${k}`]: v })),
    discard: () => setDraft({}),
    openReview: () => setReview(true),
  };
  return (
    <DraftContext.Provider value={value}>
      {children}
      <FormDialog wide open={review} onOpenChange={setReview} title={`Send ${pending.length} change${pending.length === 1 ? "" : "s"} for review`} description="A different Head of AMU or AMU Officer must approve before anything changes." submitLabel="Send for review" disabled={reason.trim().length < 5 || pending.length === 0} onSubmit={() => propose.mutateAsync()}>
        <ul className="grid max-h-56 gap-1.5 overflow-y-auto text-sm">
          {pending.map((c) => (
            <li key={c.role + c.permissionKey} className={cn("rounded-md px-2.5 py-1.5", c.grant ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground")}>
              {c.grant ? "Allow" : "Remove"} <strong>{permLabel(c.permissionKey)}</strong> {c.grant ? "for" : "from"} {roleName(c.role)}
            </li>
          ))}
        </ul>
        <Field label="Why are you making this change?" htmlFor="why" required><Textarea id="why" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </FormDialog>
    </DraftContext.Provider>
  );
}

/** Appears whenever there are unsaved edits, on every permissions page. Full-width and thumb-friendly on phones. */
export function SaveBar() {
  const { pending, discard, openReview } = usePermissionDraft();
  if (!pending.length) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.3)] backdrop-blur lg:left-64">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center">
        <p className="text-sm sm:mr-auto"><strong>{pending.length}</strong> unsaved change{pending.length === 1 ? "" : "s"}</p>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="outline" onClick={discard}>Discard</Button>
          <Button onClick={openReview}>Review and send</Button>
        </div>
      </div>
    </div>
  );
}
