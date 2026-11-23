"use client";

import { ArrowDown, ArrowRight, CheckCircle2, Clock, Flag, Undo2, UserX, Cog } from "lucide-react";
import { Fragment } from "react";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FlowStep {
  id: string; seq: number; name: string; approver_roles: string[]; scope_rule: string; action_kind: string; sla_hours: number; can_return: boolean; esign_required: boolean;
}
export interface FlowType {
  code: string; name: string; description: string | null; start_text: string | null; outcome_text: string | null; initiator_roles: string[]; started_by_system: boolean;
}
export type Holders = Record<string, { id: string; name: string; title: string | null; scope: string }[]>;

const ACTION: Record<string, string> = {
  approve: "Approves", endorse: "Endorses", accept: "Accepts", validate: "Checks and posts", statutory_approve: "Gives the legal approval",
};
const SCOPE: Record<string, string> = {
  initiator_department: "from the department that started it",
  receiving_department: "from the receiving department",
  county: "county level",
  role_only: "wherever they work",
  named_user: "a named officer",
};

function Person({ name, hint }: { name: string; hint?: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground">{initials(name)}</span>
      <span className="min-w-0 text-sm leading-tight">
        <span className="block truncate">{name}</span>
        {hint && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
      </span>
    </li>
  );
}

function RoleBlock({ role, holders, roleName }: { role: string; holders: Holders; roleName: (c: string) => string }) {
  const people = holders[role] ?? [];
  const shown = people.slice(0, 3);
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{roleName(role)}</p>
      {people.length === 0 ? (
        <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-2 py-1 text-xs text-warning-soft-foreground"><UserX className="size-3.5" aria-hidden /> No one holds this role yet</p>
      ) : (
        <ul className="mt-1.5 grid gap-1.5">
          {shown.map((p) => <Person key={p.id} name={p.name} hint={p.scope} />)}
          {people.length > shown.length && <li className="pl-8 text-xs text-muted-foreground">and {people.length - shown.length} more</li>}
        </ul>
      )}
    </div>
  );
}

function StartCard({ type, holders, roleName }: { type: FlowType; holders: Holders; roleName: (c: string) => string }) {
  return (
    <div className="flex h-full flex-col rounded-xl border-2 border-primary/30 bg-accent/60 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">{type.started_by_system ? <Cog className="size-3.5" aria-hidden /> : <Flag className="size-3.5" aria-hidden />}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug">{type.started_by_system ? "Starts by itself" : "Who starts it"}</p>
          {type.start_text && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{type.start_text}</p>}
        </div>
      </div>
      {!type.started_by_system && (
        <div className="mt-3 grid gap-3">{type.initiator_roles.map((r) => <RoleBlock key={r} role={r} holders={holders} roleName={roleName} />)}</div>
      )}
    </div>
  );
}

function StepCard({ step, index, holders, roleName }: { step: FlowStep; index: number; holders: Holders; roleName: (c: string) => string }) {
  return (
    <div className="flex h-full flex-col rounded-xl border bg-card p-3.5 shadow-sm">
      <div className="flex items-start gap-2.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{index}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug">{step.name}</p>
          <p className="text-xs text-muted-foreground">{ACTION[step.action_kind] ?? "Approves"} · {SCOPE[step.scope_rule] ?? ""}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3">{step.approver_roles.map((role) => <RoleBlock key={role} role={role} holders={holders} roleName={roleName} />)}</div>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden /> within {step.sla_hours} working hours</span>
        {step.can_return && <span className="inline-flex items-center gap-1"><Undo2 className="size-3.5" aria-hidden /> can send back</span>}
      </div>
    </div>
  );
}

function EndCard({ type, steps }: { type: FlowType; steps: number }) {
  return (
    <div className="flex h-full flex-col rounded-xl border-2 border-success/30 bg-success-soft p-3.5">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-soft-foreground" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug text-success-soft-foreground">{steps === 0 ? "Done straight away" : "When it is approved"}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-success-soft-foreground/90">{type.outcome_text ?? "It is posted to the register."}</p>
        </div>
      </div>
    </div>
  );
}

const Connector = () => (
  <div aria-hidden className="grid place-items-center text-muted-foreground">
    <ArrowDown className="size-5 md:hidden" />
    <ArrowRight className="hidden size-5 md:block" />
  </div>
);

/** The whole process: who starts it → each step with its people → what is true at the end. Same-order steps run at the same time. */
export function RouteFlow({ type, steps, holders, roleName }: { type: FlowType; steps: FlowStep[]; holders: Holders; roleName: (c: string) => string }) {
  const groups: FlowStep[][] = [];
  for (const s of steps) {
    const last = groups[groups.length - 1];
    if (last && last[0]!.seq === s.seq) last.push(s);
    else groups.push([s]);
  }
  let n = 0;
  const col = "min-w-0 md:w-64 md:shrink-0";
  return (
    <ol className="flex flex-col items-stretch gap-2 md:flex-row md:flex-nowrap md:items-stretch md:gap-3">
      <li className={col}><StartCard type={type} holders={holders} roleName={roleName} /></li>
      {groups.map((g) => (
        <Fragment key={g[0]!.seq}>
          <li className="flex items-center justify-center md:shrink-0"><Connector /></li>
          <li className={cn(col, g.length > 1 && "rounded-2xl border border-dashed p-2")}>
            {g.length > 1 && <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">At the same time — all must approve</p>}
            <div className="grid gap-2">{g.map((s) => <StepCard key={s.id} step={s} index={++n} holders={holders} roleName={roleName} />)}</div>
          </li>
        </Fragment>
      ))}
      <li className="flex items-center justify-center md:shrink-0"><Connector /></li>
      <li className={col}><EndCard type={type} steps={steps.length} /></li>
    </ol>
  );
}
