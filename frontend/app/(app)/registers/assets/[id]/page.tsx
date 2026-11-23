"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, QrCode } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { useOwners } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { ClassFieldsView } from "@/components/assets/class-fields";
import { DocumentsPanel } from "@/components/assets/documents";
import { useAuth } from "@/components/providers/providers";

const fmt = (v: unknown) => v == null ? "—" : String(v);
const money = (v: unknown) => v == null ? "—" : Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { can } = useAuth();
  const owners = useOwners();
  const router = useRouter();
  const q = useQuery({
    queryKey: ["asset", id],
    queryFn: () => api.get<any>(`/assets/assets/${id}`),
  });
  const maintQ = useQuery({
    queryKey: ["maintenance-logs", id],
    queryFn: () => api.get<any>("/assets/maintenance-logs", { assetId: id, pageSize: 50 }),
  });

  const [openMaint, setOpenMaint] = useState(false);
  const [openOwner, setOpenOwner] = useState(false);
  const [maintForm, setMaintForm] = useState({ maintenanceDate: "", description: "", cost: "", contractor: "", notes: "" });
  const [openDispose, setOpenDispose] = useState(false);
  const [openLoss, setOpenLoss] = useState(false);
  const [disposeForm, setDisposeForm] = useState({ conditionAssessment: "", expectedProceeds: "", disposalDate: "", notes: "" });
  const [lossForm, setLossForm] = useState({ incidentType: "", incidentDate: "", policeRef: "", notes: "" });
  const [ownerForm, setOwnerForm] = useState({ toUnitId: "", reason: "", notes: "" });

  const a = q.data;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!a) return <div className="p-8 text-destructive">Asset not found</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/assets" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Asset register
        </Link>
      </div>
      <PageHeader
        title={a.asset_no ?? "Draft asset"}
        description={a.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {a.tag?.tag_code && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm font-mono">
                <QrCode className="size-4 text-muted-foreground" /> {a.tag.tag_code}
              </span>
            )}
            <Button size="sm" variant="outline" onClick={() => { setMaintForm({ maintenanceDate: "", description: "", cost: "", contractor: "", notes: "" }); setOpenMaint(true); }}>
              Add maintenance
            </Button>
            {a.lifecycle_status === "active" && (
              <Button size="sm" variant="outline" onClick={() => { setOwnerForm({ toUnitId: "", reason: "", notes: "" }); setOpenOwner(true); }}>
                Change owner
              </Button>
            )}
            {a.lifecycle_status === "active" && can("assets.disposal.create") && (
              <Button size="sm" variant="outline" onClick={() => { setDisposeForm({ conditionAssessment: "", expectedProceeds: "", disposalDate: "", notes: "" }); setOpenDispose(true); }}>
                Dispose
              </Button>
            )}
            {a.lifecycle_status === "active" && can("assets.loss.create") && (
              <Button size="sm" variant="outline" onClick={() => { setLossForm({ incidentType: "", incidentDate: "", policeRef: "", notes: "" }); setOpenLoss(true); }}>
                Report loss
              </Button>
            )}
          </div>
        }
      />

      {/* Status row */}
      <div className="mb-6 flex flex-wrap gap-2">
        <StatusBadge status={a.lifecycle_status ?? "draft"} />
        <StatusBadge status={a.tag_status ?? "draft"} />
        <StatusBadge status={a.verification_status ?? "pending"} />
      </div>

      {/* Detail grid */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Section title="Identification">
          <Row label="Asset no." value={fmt(a.asset_no)} />
          <Row label="Class" value={ASSET_CLASS_LABEL[a.class_code] ?? a.class_code} />
          {a.serial_no && <Row label="Serial no." value={a.serial_no} />}
          {a.make && <Row label="Make" value={a.make} />}
          {a.model && <Row label="Model" value={a.model} />}
          {a.year_of_purchase && <Row label="Year of purchase" value={String(a.year_of_purchase)} />}
        </Section>
        <Section title="Value">
          <Row label="Acquisition cost" value={`KES ${money(a.acquisition_cost)}`} />
          <Row label="Accumulated dep." value={`KES ${money(a.accumulated_dep)}`} />
          <Row label="Net book value" value={`KES ${money(a.nbv)}`} highlight />
          <Row label="Acquisition date" value={fmt(a.acquisition_date)} />
          <Row label="Source of funds" value={fmt(a.source_of_funds_name)} />
          <Row label="Mode of acquisition" value={fmt(a.mode_of_acquisition_name)} />
        </Section>
        <Section title="Location">
          <Row label="Department" value={fmt(a.owner_name)} />
          <Row label="Location" value={fmt(a.location_name)} />
          <Row label="Condition" value={fmt(a.condition_name)} />
          <Row label="Last verified" value={fmt(a.last_verified_at)} />
        </Section>
      </div>

      <ClassFieldsView classCode={a.class_code} attrs={a.attrs} className="mt-6 rounded-lg border bg-card p-4" />

      <DocumentsPanel ownerType="asset" ownerId={id} classCode={a.class_code} canAttach={can("assets.registration.create")} className="mt-6 rounded-lg border bg-card p-4" />

      {/* Ledger */}
      {a.ledger?.length > 0 && (
        <div className="mt-8">
          <h3 className="mb-3 text-sm font-semibold">Asset ledger</h3>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  {(["Date", "Event", "Tx type", "Ref"] as const).map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground">{h}</th>
                  ))}
                  {(["Debit", "Credit", "Opening NBV", "Closing NBV"] as const).map((h) => (
                    <th key={h} className="px-3 py-2 text-right font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.ledger.map((l: any) => (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-3 py-2 tabular-nums">{l.posted_at?.slice(0, 10)}</td>
                    <td className="px-3 py-2 capitalize">{l.event?.replace(/_/g, " ") ?? "—"}</td>
                    <td className="px-3 py-2 font-mono text-xs">{l.tx_type ?? "—"}</td>
                    <td className="px-3 py-2 font-mono text-xs">{l.tx_ref_no ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-right">{l.debit != null ? money(l.debit) : "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-right text-muted-foreground">{l.credit != null ? money(l.credit) : "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-right text-muted-foreground">{l.opening_nbv != null ? money(l.opening_nbv) : "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-right font-medium">{l.closing_nbv != null ? money(l.closing_nbv) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Latest verification */}
      {a.latestVerification && (
        <div className="mt-6 rounded-lg border p-4">
          <h3 className="mb-2 text-sm font-semibold">Latest verification</h3>
          <div className="grid gap-2 sm:grid-cols-3 text-sm">
            <Row label="Date" value={a.latestVerification.verified_at?.slice(0, 10)} />
            <Row label="Result" value={a.latestVerification.result} />
            <Row label="Notes" value={fmt(a.latestVerification.notes)} />
          </div>
        </div>
      )}

      {/* Maintenance log */}
      <div className="mt-8">
        <h3 className="mb-3 text-sm font-semibold">Maintenance log</h3>
        {maintQ.data?.data?.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  {["Date", "Description", "Contractor", "Cost (KES)"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {maintQ.data.data.map((ml: any) => (
                  <tr key={ml.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-3 py-2 tabular-nums">{ml.maintenance_date}</td>
                    <td className="px-3 py-2">{ml.description}</td>
                    <td className="px-3 py-2">{ml.contractor ?? "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{ml.cost != null ? money(ml.cost) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No maintenance entries. Use &apos;Add maintenance&apos; to log routine maintenance or repairs.</p>
        )}
      </div>

      {/* Add maintenance log dialog */}
      <FormDialog
        open={openMaint}
        onOpenChange={setOpenMaint}
        title="Add maintenance entry"
        description="Log a routine maintenance or repair event for this asset."
        submitLabel="Save"
        disabled={!maintForm.maintenanceDate || !maintForm.description}
        onSubmit={async () => {
          await api.post("/assets/maintenance-logs", {
            assetId: id,
            maintenanceDate: maintForm.maintenanceDate,
            description: maintForm.description,
            cost: maintForm.cost || null,
            contractor: maintForm.contractor || null,
            notes: maintForm.notes || null,
          });
          toast.success("Maintenance entry added");
          qc.invalidateQueries({ queryKey: ["maintenance-logs", id] });
        }}
      >
        <Field label="Maintenance date" htmlFor="mnt-date" required>
          <Input id="mnt-date" type="date" value={maintForm.maintenanceDate} onChange={(e) => setMaintForm({ ...maintForm, maintenanceDate: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="mnt-desc" required>
          <Input id="mnt-desc" value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} placeholder="What was done" />
        </Field>
        <Field label="Contractor" htmlFor="mnt-contractor">
          <Input id="mnt-contractor" value={maintForm.contractor} onChange={(e) => setMaintForm({ ...maintForm, contractor: e.target.value })} placeholder="Contractor or workshop name" />
        </Field>
        <Field label="Cost (KES)" htmlFor="mnt-cost">
          <Input id="mnt-cost" value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} placeholder="e.g. 15000.00" />
        </Field>
        <Field label="Notes" htmlFor="mnt-notes">
          <Input id="mnt-notes" value={maintForm.notes} onChange={(e) => setMaintForm({ ...maintForm, notes: e.target.value })} />
        </Field>
      </FormDialog>

      {/* Dispose dialog */}
      <FormDialog
        open={openDispose}
        onOpenChange={setOpenDispose}
        title="Request disposal"
        description="Ask to dispose of this asset. It goes for approval before it leaves the register."
        submitLabel="Save draft"
        disabled={!disposeForm.conditionAssessment.trim()}
        onSubmit={async () => {
          await api.post("/assets/disposals", {
            assetId: id,
            conditionAssessment: disposeForm.conditionAssessment,
            expectedProceeds: disposeForm.expectedProceeds ? Number(disposeForm.expectedProceeds).toFixed(2) : null,
            disposalDate: disposeForm.disposalDate || null,
            notes: disposeForm.notes || null,
          });
          toast.success("Disposal request saved. Submit it for approval from the list.");
          router.push("/registers/disposals");
        }}
      >
        <Field label="Condition assessment" htmlFor="dsp-cond" required hint="Why is this asset being disposed of?">
          <Input id="dsp-cond" value={disposeForm.conditionAssessment} onChange={(e) => setDisposeForm({ ...disposeForm, conditionAssessment: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expected proceeds (KES)" htmlFor="dsp-proceeds">
            <Input id="dsp-proceeds" type="number" inputMode="decimal" min="0" step="0.01" value={disposeForm.expectedProceeds} onChange={(e) => setDisposeForm({ ...disposeForm, expectedProceeds: e.target.value })} />
          </Field>
          <Field label="Planned disposal date" htmlFor="dsp-date">
            <Input id="dsp-date" type="date" value={disposeForm.disposalDate} onChange={(e) => setDisposeForm({ ...disposeForm, disposalDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="dsp-notes">
          <Input id="dsp-notes" value={disposeForm.notes} onChange={(e) => setDisposeForm({ ...disposeForm, notes: e.target.value })} />
        </Field>
      </FormDialog>

      {/* Report loss dialog */}
      <FormDialog
        open={openLoss}
        onOpenChange={setOpenLoss}
        title="Report a loss"
        description="Report this asset as lost, stolen, damaged or destroyed."
        submitLabel="Save draft"
        disabled={!lossForm.incidentType || !lossForm.incidentDate}
        onSubmit={async () => {
          await api.post("/assets/losses", {
            assetId: id,
            incidentType: lossForm.incidentType,
            incidentDate: lossForm.incidentDate,
            policeRef: lossForm.policeRef || null,
            notes: lossForm.notes || null,
          });
          toast.success("Loss report saved. Submit it for approval from the list.");
          router.push("/registers/losses");
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What happened" htmlFor="los-type" required>
            <SimpleSelect id="los-type" value={lossForm.incidentType} onChange={(v) => setLossForm({ ...lossForm, incidentType: v })}
              options={[{ value: "loss", label: "Lost" }, { value: "theft", label: "Stolen" }, { value: "damage", label: "Damaged" }, { value: "destruction", label: "Destroyed" }]} placeholder="Choose…" />
          </Field>
          <Field label="Date of incident" htmlFor="los-date" required>
            <Input id="los-date" type="date" value={lossForm.incidentDate} onChange={(e) => setLossForm({ ...lossForm, incidentDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Police OB / reference" htmlFor="los-police">
          <Input id="los-police" value={lossForm.policeRef} onChange={(e) => setLossForm({ ...lossForm, policeRef: e.target.value })} />
        </Field>
        <Field label="Notes" htmlFor="los-notes">
          <Input id="los-notes" value={lossForm.notes} onChange={(e) => setLossForm({ ...lossForm, notes: e.target.value })} />
        </Field>
      </FormDialog>

      {/* Change owner dialog */}
      <FormDialog
        open={openOwner}
        onOpenChange={setOpenOwner}
        title="Change owning department"
        description="Initiate a workflow to transfer ownership of this asset to another department."
        submitLabel="Submit request"
        disabled={!ownerForm.toUnitId || !ownerForm.reason}
        onSubmit={async () => {
          await api.post("/assets/owner-changes", {
            assetId: id,
            toUnitId: ownerForm.toUnitId,
            reason: ownerForm.reason,
            notes: ownerForm.notes || null,
          });
          toast.success("Owner change request created — submit via Approvals");
          qc.invalidateQueries({ queryKey: ["asset", id] });
        }}
      >
        <Field label="New owning department" htmlFor="own-unit" required>
          <SimpleSelect id="own-unit" value={ownerForm.toUnitId} onChange={(v) => setOwnerForm({ ...ownerForm, toUnitId: v })}
            options={owners.data.filter((o) => o.id !== a.owner_unit_id).map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose a department…" />
        </Field>
        <Field label="Reason" htmlFor="own-reason" required>
          <Input id="own-reason" value={ownerForm.reason} onChange={(e) => setOwnerForm({ ...ownerForm, reason: e.target.value })} placeholder="Reason for ownership change" />
        </Field>
        <Field label="Notes" htmlFor="own-notes">
          <Input id="own-notes" value={ownerForm.notes} onChange={(e) => setOwnerForm({ ...ownerForm, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className="space-y-2">{children}</dl>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between gap-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={highlight ? "font-semibold tabular-nums" : "tabular-nums text-right"}>{value}</dd>
    </div>
  );
}
