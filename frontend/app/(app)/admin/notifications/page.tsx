"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function NotificationTextsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["templates"], queryFn: () => api.get<any[]>("/notifications/templates") });
  const [edit, setEdit] = useState<any>(null);
  const [f, setF] = useState({ title: "", body: "" });
  return (
    <>
      <PageHeader title="Notification texts" description="The wording of in-app and email notifications. Use {{placeholders}} exactly as shown." />
      <ul className="grid gap-2">
        {q.data?.map((t) => (
          <li key={t.event_type} className="flex items-start gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t.description} {t.mandatory && <span className="ml-1 rounded bg-gold-soft px-1.5 py-0.5 text-[11px] font-normal text-gold-soft-foreground">mandatory</span>}</p>
              <p className="mt-1 truncate text-sm text-muted-foreground">{t.title_tpl}</p>
              <p className="truncate text-xs text-muted-foreground">{t.body_tpl}</p>
            </div>
            {can("notifications.template.configure") && <Button size="sm" variant="outline" onClick={() => { setEdit(t); setF({ title: t.title_tpl, body: t.body_tpl }); }}>Edit</Button>}
          </li>
        ))}
      </ul>
      <FormDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.description ?? ""} wide onSubmit={async () => { await api.put(`/notifications/templates/${edit.event_type}`, { titleTpl: f.title, bodyTpl: f.body }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["templates"] }); }}>
        <Field label="Title" htmlFor="t-title"><Input id="t-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Message" htmlFor="t-body"><Textarea id="t-body" rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
