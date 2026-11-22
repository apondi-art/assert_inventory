"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Trash2, Plus, Check, X } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { loadAbbreviations } from "@/lib/abbreviations";
import { useAuth } from "@/components/providers/providers";

interface AbbreviationRow { code: string; meaning: string }

export default function AbbreviationsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const canEdit = can("core.code_table.configure");

  const q = useQuery<AbbreviationRow[]>({
    queryKey: ["abbreviations"],
    queryFn: () => api.get("/core/abbreviations"),
    staleTime: 60_000,
  });

  const rows = q.data ?? [];

  // ── Add new ───────────────────────────────────────────────────────────────
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ code: "", meaning: "" });
  const addOk = form.code.trim().length > 0 && form.meaning.trim().length >= 2;

  // ── Inline edit ───────────────────────────────────────────────────────────
  const [editing, setEditing] = useState<string | null>(null);
  const [editMeaning, setEditMeaning] = useState("");

  function startEdit(row: AbbreviationRow) {
    setEditing(row.code);
    setEditMeaning(row.meaning);
  }

  async function saveEdit(code: string) {
    await api.put(`/core/abbreviations/${code}`, { meaning: editMeaning });
    toast.success(`${code} updated`);
    await qc.invalidateQueries({ queryKey: ["abbreviations"] });
    loadAbbreviations([{ code, meaning: editMeaning }]);
    setEditing(null);
  }

  async function deleteRow(code: string) {
    if (!confirm(`Delete "${code}"? Pages using expand("${code}") will fall back to showing just "${code}".`)) return;
    await api.delete(`/core/abbreviations/${code}`);
    toast.success(`${code} removed`);
    qc.invalidateQueries({ queryKey: ["abbreviations"] });
  }

  return (
    <>
      <PageHeader
        title="Abbreviations"
        description="Every short code shown in the system with its full meaning. Add a new row here and it appears everywhere — no code change needed."
        actions={
          canEdit && (
            <Button onClick={() => { setForm({ code: "", meaning: "" }); setOpenAdd(true); }}>
              <Plus className="size-4" /> Add abbreviation
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.code}
        columns={[
          {
            key: "code",
            label: "Short code",
            render: (r) => <span className="font-mono font-semibold">{r.code}</span>,
          },
          {
            key: "meaning",
            label: "Full meaning",
            render: (r) =>
              editing === r.code ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={editMeaning}
                    onChange={(e) => setEditMeaning(e.target.value)}
                    className="h-8 w-72"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveEdit(r.code);
                      if (e.key === "Escape") setEditing(null);
                    }}
                  />
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => saveEdit(r.code)}>
                    <Check className="size-3.5 text-green-600" />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => setEditing(null)}>
                    <X className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ) : (
                r.meaning
              ),
          },
          {
            key: "preview",
            label: "Renders as",
            render: (r) => (
              <span className="text-sm text-muted-foreground">
                {r.code} ({r.meaning})
              </span>
            ),
          },
        ]}
        actions={
          canEdit
            ? (r) => (
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => startEdit(r)}>
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => deleteRow(r.code)}>
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              )
            : undefined
        }
        empty="No abbreviations yet."
      />

      <FormDialog
        open={openAdd}
        onOpenChange={setOpenAdd}
        title="Add abbreviation"
        description="Enter the short code and its full meaning. It will appear across all pages immediately."
        submitLabel="Add"
        disabled={!addOk}
        onSubmit={async () => {
          const created = await api.post<AbbreviationRow>("/core/abbreviations", {
            code: form.code.trim().toUpperCase(),
            meaning: form.meaning.trim(),
          });
          toast.success(`${created.code} added`);
          await qc.invalidateQueries({ queryKey: ["abbreviations"] });
          loadAbbreviations([created]);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Short code" htmlFor="abbr-code" required hint='e.g. "PTC" — will be uppercased automatically'>
            <Input
              id="abbr-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="e.g. PTC"
              className="font-mono"
            />
          </Field>
          <Field label="Full meaning" htmlFor="abbr-meaning" required hint='e.g. "Petty Cash"'>
            <Input
              id="abbr-meaning"
              value={form.meaning}
              onChange={(e) => setForm({ ...form, meaning: e.target.value })}
              placeholder="e.g. Petty Cash"
            />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
