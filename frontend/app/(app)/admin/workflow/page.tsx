"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { EmptyState } from "@/components/patterns/empty-state";
import { api, errorMessage } from "@/lib/api";
import { RouteFlow, type Holders } from "@/components/workflow/route-flow";
import { formatDateTime } from "@/lib/format";
import { useOwners, useRoleLabels } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";

interface StepDraft { name: string; roles: string; scope: string; kind: string; sla: number; canReturn: boolean; esign: boolean }
const blank = (): StepDraft => ({ name: "", roles: "DACO", scope: "initiator_department", kind: "approve", sla: 48, canReturn: true, esign: true });

export default function WorkflowPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["doc-types"], queryFn: () => api.get<any[]>("/workflow/document-types") });
  const routes = useQuery({ queryKey: ["routes"], queryFn: () => api.get<any[]>("/workflow/routes") });
  const exceptions = useQuery({ queryKey: ["exceptions"], queryFn: () => api.get<any[]>("/workflow/exceptions"), enabled: can("workflow.exception.view") });
  const users = useQuery({ queryKey: ["users-pick"], queryFn: () => api.get<any>("/users", { pageSize: 200, status: "active" }), enabled: can("workflow.exception.resolve") });
  const owners = useOwners();
  const labels = useRoleLabels();
  const holders = useQuery({ queryKey: ["role-holders"], queryFn: () => api.get<Holders>("/iam/role-holders"), staleTime: 30_000 });
  const [type, setType] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [docType, setDocType] = useState("REG");
  const [amount, setAmount] = useState("");
  const [dept, setDept] = useState("");
  const [steps, setSteps] = useState<StepDraft[]>([blank()]);
  const [resolve, setResolve] = useState<any>(null);
  const [approver, setApprover] = useState("");
  const [note, setNote] = useState("");

  const shown = (routes.data ?? []).filter((r) => !type || r.document_type === type);
  const edit = (r: any) => {
    setDocType(r.document_type); setName(r.name); setAmount(r.conditions?.amount_gte ?? ""); setDept(r.conditions?.department?.[0] ?? "");
    setSteps(r.steps.map((s: any) => ({ name: s.name, roles: s.approver_roles.join(","), scope: s.scope_rule, kind: s.action_kind, sla: s.sla_hours, canReturn: s.can_return, esign: s.esign_required })));
    setOpen(true);
  };
  const move = (i: number, d: number) => setSteps((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const upd = (i: number, p: Partial<StepDraft>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <>
      <PageHeader title="Approval routes" description="Who approves what, in which order, within which time. Routes are data: every edit creates a new version, and requests already in approval keep the version they started with." actions={can("workflow.route.configure") ? <Button onClick={() => { setName(""); setAmount(""); setDept(""); setSteps([blank()]); setOpen(true); }}><Plus className="size-4" /> New route</Button> : undefined} />
      <Tabs defaultValue="routes">
        <TabsList><TabsTrigger value="routes">Routes</TabsTrigger>{can("workflow.exception.view") && <TabsTrigger value="exceptions">Exception queue{exceptions.data?.length ? ` (${exceptions.data.length})` : ""}</TabsTrigger>}</TabsList>
        <TabsContent value="routes" className="mt-4 grid gap-3">
          <SimpleSelect className="w-full sm:w-72" aria-label="Asset transaction" value={type || "all"} onChange={(v) => setType(v === "all" ? "" : v)} options={[{ value: "all", label: "All asset transactions" }, ...(types.data ?? []).map((t) => ({ value: t.code, label: t.name }))]} />
          {shown.map((r) => {
            const dt = types.data?.find((t) => t.code === r.document_type);
            const cond = r.conditions ?? {};
            const when = [cond.amount_gte ? `value is at least KES ${Number(cond.amount_gte).toLocaleString("en-KE")}` : "", cond.department?.length ? `for ${owners.data.find((o) => o.id === cond.department[0])?.name ?? "one department"}` : "", cond.asset_class?.length ? `asset class ${cond.asset_class.join(", ")}` : ""].filter(Boolean).join(" · ");
            return (
              <section key={r.id} className="rounded-xl border bg-muted/30 p-4 sm:p-5" aria-label={dt?.name ?? r.name}>
                <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-semibold leading-snug">{dt?.name ?? r.name}</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{when ? `Used when ${when}` : r.name.replace(/ — default$/, "") === dt?.name ? "Standard route" : r.name}</p>
                  </div>
                  <StatusBadge status={r.is_active ? "active" : "closed"} label={r.is_active ? `Active · version ${r.version}` : `Replaced · version ${r.version}`} />
                  {r.is_active && can("workflow.route.configure") && <Button size="sm" variant="outline" onClick={() => edit(r)}>Change this route</Button>}
                </div>
                <div className="overflow-x-auto pb-1"><RouteFlow steps={r.steps} holders={holders.data ?? {}} roleName={labels.name} /></div>
              </section>
            );
          })}
        </TabsContent>
        <TabsContent value="exceptions" className="mt-4">
          {exceptions.data?.length === 0 && <EmptyState title="No exceptions" description="Every request currently has an eligible approver." />}
          <ul className="grid gap-2">
            {exceptions.data?.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-medium">{e.document_no}</p><p className="text-sm text-muted-foreground">{e.title} · {e.initiator_name} · {formatDateTime(e.started_at)}</p></div>
                {can("workflow.exception.resolve") && <Button size="sm" onClick={() => { setResolve(e); setApprover(""); setNote(""); }}>Assign approver</Button>}
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>

      <FormDialog wide open={open} onOpenChange={setOpen} title="Save approval route" description="Saving creates a new version. Requests already in approval are not affected." disabled={name.trim().length < 2 || steps.some((s) => s.name.trim().length < 2)}
        onSubmit={async () => {
          const conditions: Record<string, unknown> = {};
          if (amount) conditions.amount_gte = amount;
          if (dept) conditions.department = [dept];
          await api.post("/workflow/routes", { documentType: docType, name, conditions, steps: steps.map((s, i) => ({ name: s.name, roles: s.roles.split(",").map((r) => r.trim()).filter(Boolean), scope: s.scope, kind: s.kind, sla: s.sla, canReturn: s.canReturn, esign: s.esign, seq: i + 1 })) });
          toast.success("Route saved as a new version"); qc.invalidateQueries({ queryKey: ["routes"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Asset transaction"><SimpleSelect value={docType} onChange={setDocType} options={(types.data ?? []).map((t) => ({ value: t.code, label: t.name }))} /></Field>
          <Field label="Route name" htmlFor="rn" required><Input id="rn" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Only when value is at least (KES)" htmlFor="ra" hint="Adds steps for high-value asset transactions"><Input id="ra" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Only for department"><SimpleSelect value={dept} onChange={setDept} placeholder="Any department" options={[{ value: "", label: "Any department" }, ...owners.data.map((o) => ({ value: o.id, label: o.name }))]} /></Field>
        </div>
        <div className="grid gap-3">
          {steps.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                <Input aria-label="Step name" placeholder="Step name" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === steps.length - 1}><ArrowDown className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove step" onClick={() => setSteps(steps.filter((_, j) => j !== i))} disabled={steps.length === 1}><Trash2 className="size-4" /></Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Role"><SimpleSelect value={s.roles.split(",")[0]} onChange={(v) => upd(i, { roles: v })} options={labels.options} /></Field>
                <Field label="Whose scope"><SimpleSelect value={s.scope} onChange={(v) => upd(i, { scope: v })} options={[{ value: "initiator_department", label: "Initiator's department" }, { value: "receiving_department", label: "Receiving department" }, { value: "county", label: "County (AMU)" }]} /></Field>
                <Field label="Action"><SimpleSelect value={s.kind} onChange={(v) => upd(i, { kind: v })} options={["approve", "endorse", "accept", "validate", "statutory_approve"].map((k) => ({ value: k, label: k.replace("_", " ") }))} /></Field>
                <Field label="SLA (working h)"><Input type="number" min={1} value={s.sla} onChange={(e) => upd(i, { sla: Number(e.target.value) })} /></Field>
              </div>
              <div className="flex gap-6 text-sm">
                <label className="flex items-center gap-2"><Checkbox checked={s.canReturn} onCheckedChange={(c) => upd(i, { canReturn: !!c })} /> Can return</label>
                <label className="flex items-center gap-2"><Checkbox checked={s.esign} onCheckedChange={(c) => upd(i, { esign: !!c })} /> E-signature</label>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setSteps([...steps, blank()])}><Plus className="size-4" /> Add step</Button>
        </div>
      </FormDialog>
      <FormDialog open={!!resolve} onOpenChange={(o) => !o && setResolve(null)} title={`Assign an approver for ${resolve?.document_no}`} description="Anyone who initiated or already acted on the document is refused." disabled={!approver || note.trim().length < 3}
        onSubmit={async () => { try { await api.post(`/workflow/exceptions/${resolve.id}/resolve`, { userId: approver, note }); toast.success("Approver assigned"); qc.invalidateQueries({ queryKey: ["exceptions"] }); } catch (e) { toast.error(errorMessage(e)); throw e; } }}>
        <Field label="Approver"><SimpleSelect value={approver} onChange={setApprover} placeholder="Choose a person" options={(users.data?.data ?? []).map((u: any) => ({ value: u.id, label: `${u.full_name} — ${u.job_title ?? ""}` }))} /></Field>
        <Field label="Why" htmlFor="why2" required><Input id="why2" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </FormDialog>
    </>
  );
}
