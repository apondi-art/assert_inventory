"use client";

import { BookmarkPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { useAuth } from "@/components/providers/providers";
import { api, errorMessage } from "@/lib/api";
import { useOwners } from "@/lib/hooks";
import type { QueryState } from "@/lib/types";

type Visibility = "personal" | "department" | "county";
interface SavedView { id: string; name: string; visibility: Visibility; definition: QueryState; owner_id: string; owner_name: string | null }

const WHO: Record<Visibility, string> = { personal: "Only you", department: "Department", county: "Everyone" };

interface Props {
  dataset: string;
  /** What "Save current view" stores. */
  current: Pick<QueryState, "filters" | "columns" | "sort" | "search">;
  onApply: (view: QueryState) => void;
}

/** Saved views of one list: open, save (for yourself, a department or the whole county) and delete. */
export function SavedViews({ dataset, current, onApply }: Props) {
  const { me, can } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  // the view stays set while the dialog animates away, so its title does not change under the reader
  const [removing, setRemoving] = useState<SavedView | null>(null);
  const [confirming, setConfirming] = useState(false);
  const views = useQuery({ queryKey: ["views", dataset], queryFn: () => api.get<SavedView[]>("/reporting/views", { dataset }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["views", dataset] });

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="outline" size="sm" className="h-11 min-w-11 gap-1.5 bg-card md:h-9"><BookmarkPlus className="size-4" /> <span className="sr-only md:not-sr-only">Views</span></Button>} />
        <PopoverContent align="end" aria-label="Saved views" className="w-72 max-w-[calc(100vw-1.5rem)]">
          <p className="px-1.5 text-xs font-medium text-muted-foreground">Saved views</p>
          {views.data?.length === 0 && <p className="px-1.5 py-1 text-muted-foreground">None yet. Set filters, then save them here.</p>}
          {views.error && <p role="alert" className="px-1.5 text-destructive">{errorMessage(views.error)}</p>}
          <ul className="max-h-64 overflow-y-auto">
            {views.data?.map((v) => {
              const mine = v.owner_id === me?.user.id;
              return (
                <li key={v.id} className="flex items-center gap-1">
                  <button type="button" className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-md px-1.5 py-1 text-left hover:bg-muted" onClick={() => { onApply(v.definition); setOpen(false); }}>
                    <span className="w-full truncate">{v.name}</span>
                    <span className="w-full truncate text-xs text-muted-foreground">{WHO[v.visibility]}{!mine && v.owner_name ? ` · by ${v.owner_name}` : ""}</span>
                  </button>
                  {(mine || can("reporting.view.publish")) && (
                    <Button variant="ghost" size="icon" className="size-11 shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Delete view ${v.name}`} onClick={() => { setOpen(false); setRemoving(v); setConfirming(true); }}>
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <Button className="h-11" onClick={() => { setOpen(false); setSaveOpen(true); }}>Save current view…</Button>
        </PopoverContent>
      </Popover>

      {saveOpen && <SaveDialog dataset={dataset} current={current} onClose={() => setSaveOpen(false)} onSaved={refresh} />}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete “${removing?.name}”?`}
        description={removing && removing.visibility !== "personal" ? "Everyone it is shared with loses it. The records themselves are not affected." : "The records themselves are not affected."}
        confirmLabel="Delete view"
        destructive
        onConfirm={async () => {
          try {
            await api.del(`/reporting/views/${removing!.id}`);
            toast.success("View deleted");
            await refresh();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e; // keeps the dialog open to try again
          }
        }}
      />
    </>
  );
}

function SaveDialog({ dataset, current, onClose, onSaved }: Pick<Props, "dataset" | "current"> & { onClose: () => void; onSaved: () => void }) {
  const { can } = useAuth();
  const owners = useOwners();
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("personal");
  const [departmentId, setDepartmentId] = useState("");
  // asked of the server: it counts only the grants that allow saving views, extra grants included
  const scope = useQuery({ queryKey: ["view-share-scope"], queryFn: () => api.get<{ countyWide: boolean; departmentIds: string[] }>("/reporting/views/share-scope") });
  const countyWide = !!scope.data?.countyWide;
  const myDepartments = scope.data?.departmentIds ?? [];
  const departments = countyWide ? owners.data : owners.data.filter((o) => myDepartments.includes(o.id));
  const chosen = departmentId || (departments.length === 1 ? departments[0]!.id : "");

  const options = [
    { value: "personal", label: "Only me" },
    ...(countyWide || myDepartments.length ? [{ value: "department", label: "A department" }] : []),
    ...(can("reporting.view.publish") ? [{ value: "county", label: "Everyone in the county" }] : []),
  ];
  const ok = name.trim().length >= 2 && (visibility !== "department" || !!chosen);

  const save = useMutation({
    mutationFn: () => api.post("/reporting/views", { dataset, name: name.trim(), visibility, departmentId: visibility === "department" ? chosen : null, definition: current }),
    onSuccess: () => { toast.success("View saved"); onSaved(); onClose(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (ok && !save.isPending) save.mutate(); }}>
          <DialogHeader><DialogTitle>Save this view</DialogTitle></DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="view-name">Name</Label>
            <Input id="view-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Active staff in Health" className="h-11" />
          </div>
          {options.length > 1 && (
            <div className="grid gap-1.5">
              <Label htmlFor="view-who">Who can use it</Label>
              <SimpleSelect id="view-who" value={visibility} onChange={(v) => setVisibility(v as Visibility)} options={options} />
            </div>
          )}
          {visibility === "department" && departments.length !== 1 && (
            <div className="grid gap-1.5">
              <Label htmlFor="view-dept">Department</Label>
              <SimpleSelect id="view-dept" value={departmentId} onChange={setDepartmentId} options={departments.map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose a department" />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!ok || save.isPending}>{save.isPending ? "Saving…" : "Save view"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
