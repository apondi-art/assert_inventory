"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, Pencil, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { RouteFlow, type FlowStep, type FlowType, type Holders } from "@/components/workflow/route-flow";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useOwners, useRoleLabels } from "@/lib/hooks";
import { useFocusOpen } from "@/lib/use-focus-open";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

interface DocType extends FlowType { group_label: string | null; module: string }
interface Route { id: string; document_type: string; name: string; version: number; is_active: boolean; conditions: Record<string, any>; steps: FlowStep[] }
interface StepDraft { name: string; roles: string; scope: string; kind: string; sla: number; canReturn: boolean; esign: boolean }
const blank = (): StepDraft => ({ name: "", roles: "DACO", scope: "initiator_department", kind: "approve", sla: 48, canReturn: true, esign: true });

function WorkflowsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const labels = useRoleLabels();
  const owners = useOwners();
  const types = useQuery({ queryKey: ["doc-types"], queryFn: () => api.get<DocType[]>("/workflow/document-types") });
  const routes = useQuery({ queryKey: ["routes"], queryFn: () => api.get<Route[]>("/workflow/routes") });
  const holders = useQuery({ queryKey: ["role-holders"], queryFn: () => api.get<Holders>("/iam/role-holders"), staleTime: 30_000 });
  const exceptions = useQuery({ queryKey: ["exceptions"], queryFn: () => api.get<any[]>("/workflow/exceptions"), enabled: can("workflow.exception.view") });
  const users = useQuery({ queryKey: ["users-pick"], queryFn: () => api.get<any>("/users", { pageSize: 200, status: "active" }), enabled: can("workflow.exception.resolve") });

  const params = useSearchParams();
  const [open, setOpen] = useState<string | null>(params.get("open"));
  useEffect(() => { const o = params.get("open"); if (o) setOpen(o); }, [params]);
  const focusRef = useFocusOpen(open, !!types.data && !!routes.data);
  const [search, setSearch] = useState("");
  const [dlg, setDlg] = useState(false);
  const [name, setName] = useState("");
  const [docType, setDocType] = useState("REG");
  const [amount, setAmount] = useState("");
  const [dept, setDept] = useState("");
  /** Conditions for "Download a report" only. */
  const [report, setReport] = useState("");
  const [personal, setPersonal] = useState(false);
  const [minRows, setMinRows] = useState("");
  const [asker, setAsker] = useState("");
  const isDownload = docType === "EXP";
  const reports = useQuery({ queryKey: ["datasets"], queryFn: () => api.get<{ key: string; label: string }[]>("/reporting/datasets"), enabled: can("reporting.report.view") });
  const reportName = (key: string) => reports.data?.find((d) => d.key === key)?.label ?? key;
  const resetDownload = () => { setReport(""); setPersonal(false); setMinRows(""); setAsker(""); };
  /** Conditions this dialog does not edit (e.g. "no department"); kept so saving does not drop them. */
  const [extra, setExtra] = useState<Record<string, unknown>>({});
  const [steps, setSteps] = useState<StepDraft[]>([blank()]);
  const [resolve, setResolve] = useState<any>(null);
  const [approver, setApprover] = useState("");
  const [note, setNote] = useState("");

  const holderMap = holders.data ?? {};
  const activeRoutes = (code: string) => (routes.data ?? []).filter((r) => r.document_type === code && r.is_active);
  const names = (roles: string[]) => roles.map(labels.name).join(", ");

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const by = new Map<string, DocType[]>();
    for (const t of types.data ?? []) {
      if (q && !`${t.name} ${t.description ?? ""}`.toLowerCase().includes(q)) continue;
      const g = t.group_label ?? "Other";
      (by.get(g) ?? by.set(g, []).get(g)!).push(t);
    }
    return [...by];
  }, [types.data, search]);

  const conditionWords = (r: Route) => {
    const c = r.conditions ?? {};
    return [c.amount_gte ? `value is at least KES ${Number(c.amount_gte).toLocaleString("en-KE")}` : "", c.department?.length ? `for ${owners.data.find((o) => o.id === c.department[0])?.name ?? "one department"}` : "", c.asset_class?.length ? `asset class ${c.asset_class.join(", ")}` : "", c.no_department ? (r.document_type === "EXP" ? "the person asking belongs to no department" : "it belongs to no department (the Main County Store)") : "", c.dataset?.length ? `the report is ${c.dataset.map(reportName).join(", ")}` : "", c.personal_data ? "the file has personal data" : "", c.rows_gte ? `it has at least ${Number(c.rows_gte).toLocaleString("en-KE")} rows` : "", c.requester_role?.length ? `asked for by ${names(c.requester_role)}` : ""].filter(Boolean).join(" and ");
  };

  const edit = (r: Route) => {
    setDocType(r.document_type); setName(r.name); setAmount(r.conditions?.amount_gte ?? ""); setDept(r.conditions?.department?.[0] ?? ""); setReport(r.conditions?.dataset?.[0] ?? ""); setPersonal(!!r.conditions?.personal_data); setMinRows(r.conditions?.rows_gte ? String(r.conditions.rows_gte) : ""); setAsker(r.conditions?.requester_role?.[0] ?? ""); { const rest = { ...(r.conditions ?? {}) }; delete rest.amount_gte; delete rest.department; if (r.document_type === "EXP") { delete rest.dataset; delete rest.personal_data; delete rest.rows_gte; delete rest.requester_role; } setExtra(rest); }
    setSteps(r.steps.map((s) => ({ name: s.name, roles: s.approver_roles.join(","), scope: s.scope_rule, kind: s.action_kind, sla: s.sla_hours, canReturn: s.can_return, esign: s.esign_required })));
    setDlg(true);
  };
  const move = (i: number, d: number) => setSteps((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const upd = (i: number, p: Partial<StepDraft>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <>
      <PageHeader
        title="Workflows"
        description="The whole process for each asset transaction: who starts it, who approves each step, and what happens at the end."
        actions={can("workflow.route.configure") ? <Button onClick={() => { setName(""); setAmount(""); setDept(""); resetDownload(); setExtra({}); setSteps([blank()]); setDlg(true); }}><Plus className="size-4" /> Add a variation</Button> : undefined}
      />
      <Tabs defaultValue="workflows">
        <TabsList>
          <TabsTrigger value="workflows">Workflows</TabsTrigger>
          {can("workflow.exception.view") && <TabsTrigger value="exceptions">Waiting for an approver{exceptions.data?.length ? ` (${exceptions.data.length})` : ""}</TabsTrigger>}
        </TabsList>

        <TabsContent value="workflows" className="mt-4">
          <div className="relative mb-4 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input aria-label="Search workflows" placeholder="Search, e.g. transfer, disposal, depreciation" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 bg-card pl-9" />
          </div>
          {types.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {groups.length === 0 && !types.isLoading && <EmptyState title="No workflow matches" description="Try a different word." />}
          <div className="grid gap-6">
            {groups.map(([group, list]) => (
              <section key={group} aria-label={group}>
                <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group}</h2>
                <ul className="grid gap-2">
                  {list.map((t) => {
                    const rs = activeRoutes(t.code);
                    const isOpen = open === t.code || (!!search && list.length === 1);
                    const stepCount = rs[0]?.steps.length ?? 0;
                    return (
                      <li key={t.code} ref={focusRef(t.code)} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card">
                        <button type="button" aria-expanded={isOpen} onClick={() => setOpen(open === t.code ? null : t.code)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-medium leading-snug">{t.name}</span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">{t.started_by_system ? "Starts by itself" : `Started by ${names(t.initiator_roles)}`} · {stepCount === 0 ? "no approval needed" : `${stepCount} approval step${stepCount === 1 ? "" : "s"}`}</span>
                          </span>
                          <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-hidden />
                        </button>
                        {isOpen && (
                          <div className="border-t bg-muted/30 p-4 sm:p-5">
                            {t.description && <p className="mb-4 text-sm text-muted-foreground">{t.description}</p>}
                            {rs.length === 0 && (
                              <div className="overflow-x-auto pb-1"><RouteFlow type={t} steps={[]} holders={holderMap} roleName={labels.name} /></div>
                            )}
                            <div className="grid gap-6">
                              {rs.map((r) => (
                                <div key={r.id}>
                                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <p className="text-sm font-medium">{conditionWords(r) ? `When ${conditionWords(r)}` : rs.length > 1 ? "Standard" : "How it works"}</p>
                                    <span className="text-xs text-muted-foreground">version {r.version}</span>
                                    {can("workflow.route.configure") && <Button size="sm" variant="outline" className="ml-auto" onClick={() => edit(r)}><Pencil className="size-3.5" /> Edit approval steps</Button>}
                                  </div>
                                  <div className="overflow-x-auto pb-2"><RouteFlow type={t} steps={r.steps} holders={holderMap} roleName={labels.name} /></div>
                                </div>
                              ))}
                            </div>
                            <p className="mt-4 text-xs text-muted-foreground">Who is allowed to start this is set under <Link className="text-primary underline-offset-4 hover:underline" href="/admin/permissions">Permissions</Link>. Changing the steps affects new requests only; anything already in approval finishes the way it started.</p>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="exceptions" className="mt-4">
          {exceptions.data?.length === 0 && <EmptyState title="Nothing is stuck" description="Every request currently has someone who can approve it." />}
          <ul className="grid gap-2">
            {exceptions.data?.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-medium">{e.document_no}</p><p className="text-sm text-muted-foreground">{e.title} · {e.initiator_name} · {formatDateTime(e.started_at)}</p></div>
                {can("workflow.exception.resolve") && <Button size="sm" onClick={() => { setResolve(e); setApprover(""); setNote(""); }}>Choose an approver</Button>}
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>

      <FormDialog open={dlg} onOpenChange={setDlg} title="Approval steps" description="Saving creates a new version. Requests already in approval are not affected." disabled={name.trim().length < 2 || steps.some((s) => s.name.trim().length < 2)}
        onSubmit={async () => {
          const conditions: Record<string, unknown> = { ...extra };
          if (amount && !isDownload) conditions.amount_gte = amount;
          if (dept) { conditions.department = [dept]; delete conditions.no_department; } // a department and "no department" can never both be true
          if (isDownload) {
            if (report) conditions.dataset = [report];
            if (personal) conditions.personal_data = true;
            if (minRows) conditions.rows_gte = Number(minRows);
            if (asker) conditions.requester_role = [asker];
          }
          await api.post("/workflow/routes", { documentType: docType, name, conditions, steps: steps.map((s, i) => ({ name: s.name, roles: s.roles.split(",").map((r) => r.trim()).filter(Boolean), scope: s.scope, kind: s.kind, sla: s.sla, canReturn: s.canReturn, esign: s.esign, seq: i + 1 })) });
          toast.success("Saved as a new version"); qc.invalidateQueries({ queryKey: ["routes"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Asset transaction"><SearchableSelect value={docType} onChange={setDocType} options={(types.data ?? []).map((t) => ({ value: t.code, label: t.name }))} /></Field>
          <Field label="Name of this variation" htmlFor="rn" required hint="Keep the same name to replace it with a new version"><Input id="rn" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {isDownload ? (
            <>
              <Field label="Only for report"><SearchableSelect value={report} onChange={setReport} placeholder="Any report" options={[{ value: "", label: "Any report" }, ...(reports.data ?? []).map((d) => ({ value: d.key, label: d.label }))]} /></Field>
              <Field label="Only when asked for by"><SearchableSelect value={asker} onChange={setAsker} placeholder="Any role" options={[{ value: "", label: "Any role" }, ...labels.options]} /></Field>
              <Field label="Only at this many rows or more" htmlFor="rr"><Input id="rr" type="number" min={1} value={minRows} onChange={(e) => setMinRows(e.target.value)} /></Field>
              <label className="flex min-h-11 items-center gap-2 text-sm"><Checkbox checked={personal} onCheckedChange={(c) => setPersonal(!!c)} /> Only when the file has personal data</label>
            </>
          ) : (
            <Field label="Only when value is at least (KES)" htmlFor="ra" hint="Adds steps for high-value asset transactions"><Input id="ra" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          )}
          <Field label="Only for department"><SimpleSelect value={dept} onChange={setDept} placeholder="Any department" options={[{ value: "", label: "Any department" }, ...owners.data.map((o) => ({ value: o.id, label: o.name }))]} /></Field>
        </div>
        <div className="grid gap-3">
          {steps.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                <Input aria-label="Step name" placeholder="Step name" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === steps.length - 1}><ArrowDown className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove step" onClick={() => setSteps(steps.filter((_, j) => j !== i))} disabled={steps.length === 1}><Trash2 className="size-4" /></Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Who"><SearchableSelect value={s.roles.split(",")[0]} onChange={(v) => upd(i, { roles: v })} options={labels.options} /></Field>
                <Field label="From where"><SimpleSelect value={s.scope} onChange={(v) => upd(i, { scope: v })} options={[{ value: "initiator_department", label: "Department that started it" }, { value: "receiving_department", label: "Receiving department" }, { value: "county", label: "County level (AMU)" }, { value: "role_only", label: "Anyone in the role" }]} /></Field>
                <Field label="Does what"><SimpleSelect value={s.kind} onChange={(v) => upd(i, { kind: v })} options={[{ value: "approve", label: "Approves" }, { value: "endorse", label: "Endorses" }, { value: "accept", label: "Accepts" }, { value: "validate", label: "Checks and posts" }, { value: "statutory_approve", label: "Gives the legal approval" }]} /></Field>
                <Field label="Time allowed (working hours)"><Input type="number" min={1} value={s.sla} onChange={(e) => upd(i, { sla: Number(e.target.value) })} /></Field>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <label className="flex items-center gap-2"><Checkbox checked={s.canReturn} onCheckedChange={(c) => upd(i, { canReturn: !!c })} /> Can send back</label>
                <label className="flex items-center gap-2"><Checkbox checked={s.esign} onCheckedChange={(c) => upd(i, { esign: !!c })} /> Needs an e-signature</label>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setSteps([...steps, blank()])}><Plus className="size-4" /> Add a step</Button>
        </div>
      </FormDialog>
      <FormDialog open={!!resolve} onOpenChange={(o) => !o && setResolve(null)} title={`Choose an approver for ${resolve?.document_no}`} description="Anyone who started it or already acted on it is not allowed." disabled={!approver || note.trim().length < 3}
        onSubmit={async () => { try { await api.post(`/workflow/exceptions/${resolve.id}/resolve`, { userId: approver, note }); toast.success("Approver chosen"); qc.invalidateQueries({ queryKey: ["exceptions"] }); } catch (e) { toast.error(errorMessage(e)); throw e; } }}>
        <Field label="Approver"><SearchableSelect value={approver} onChange={setApprover} placeholder="Choose a person" options={(users.data?.data ?? []).map((u: any) => ({ value: u.id, label: `${u.full_name}${u.job_title ? ` — ${u.job_title}` : ""}` }))} /></Field>
        <Field label="Why" htmlFor="why2" required><Input id="why2" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </FormDialog>
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <WorkflowsPage />
    </Suspense>
  );
}
