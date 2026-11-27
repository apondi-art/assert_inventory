"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, ChevronDown, ClipboardCheck, LogOut, QrCode, Scale, ScrollText, ShieldAlert, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SimpleSelect } from "@/components/ui/simple-select";
import { BorrowerPicker, CodeValuePicker, DepartmentPicker } from "@/components/patterns/pickers";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { useAuth } from "@/components/providers/providers";
import { RevaluationDialog } from "@/components/assets/revaluation-dialog";
import { api } from "@/lib/api";
import { AttachmentPicker, attachAfterCreate } from "@/components/patterns/attachments";

type Dlg = null | "signout" | "maintenance" | "owner" | "dispose" | "loss" | "tag" | "verify" | "revalue";

/**
 * Everything you can do to an asset, in one menu. Each entry opens a short form that already knows
 * which asset it is for; what is offered depends on the asset's state and the person's permissions.
 */
export function AssetActions({ asset }: { asset: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const id: string = asset.id;
  const active = asset.lifecycle_status === "active";
  const [dlg, setDlg] = useState<Dlg>(null);

  const [signout, setSignout] = useState({ borrowerId: "", purpose: "", expectedReturnDate: "", notes: "" });
  const [maint, setMaint] = useState({ maintenanceDate: "", description: "", cost: "", contractor: "", notes: "" });
  const [owner, setOwner] = useState({ toUnitId: "", reason: "", notes: "" });
  const [dispose, setDispose] = useState({ conditionAssessment: "", expectedProceeds: "", disposalDate: "", notes: "" });
  const [loss, setLoss] = useState({ incidentType: "", incidentDate: "", policeRef: "", notes: "" });
  const [tagReason, setTagReason] = useState("");
  const [verify, setVerify] = useState({ result: "", conditionId: "", faultDescription: "", notes: "" });
  // Files chosen on whichever form is open; attached to the record once it is saved.
  const [files, setFiles] = useState<File[]>([]);

  const open = (d: Dlg) => {
    setSignout({ borrowerId: "", purpose: "", expectedReturnDate: "", notes: "" });
    setMaint({ maintenanceDate: "", description: "", cost: "", contractor: "", notes: "" });
    setOwner({ toUnitId: "", reason: "", notes: "" });
    setDispose({ conditionAssessment: "", expectedProceeds: "", disposalDate: "", notes: "" });
    setLoss({ incidentType: "", incidentDate: "", policeRef: "", notes: "" });
    setTagReason(""); setVerify({ result: "", conditionId: "", faultDescription: "", notes: "" });
    setFiles([]);
    setDlg(d);
  };
  const refresh = () => { qc.invalidateQueries({ queryKey: ["asset", id] }); qc.invalidateQueries({ queryKey: ["asset-history", id] }); qc.invalidateQueries({ queryKey: ["maintenance-logs", id] }); };

  const items = [
    { group: "Use", entries: [
      active && can("assets.signout.create") && { key: "signout" as const, label: "Sign out to a person", icon: LogOut },
      can("assets.registration.create") && { key: "maintenance" as const, label: "Log maintenance", icon: Wrench },
    ] },
    { group: "Value", entries: [
      active && can("valuation.revaluation.create") && { key: "revalue" as const, label: "Revalue or impair", icon: Scale },
    ] },
    { group: "Ownership", entries: [
      active && can("assets.transfer.create") && { key: "owner" as const, label: "Change owning department", icon: ArrowLeftRight },
    ] },
    { group: "Tagging and checks", entries: [
      can("assets.tag.request_reprint") && { key: "tag" as const, label: asset.tag?.tag_code ? "Replace tag" : "Request a tag", icon: QrCode },
      can("assets.verification.create") && { key: "verify" as const, label: "Verify physically", icon: ClipboardCheck },
    ] },
    { group: "End of life", entries: [
      active && can("assets.disposal.create") && { key: "dispose" as const, label: "Dispose", icon: ScrollText },
      active && can("assets.loss.create") && { key: "loss" as const, label: "Report loss or damage", icon: ShieldAlert },
    ] },
  ].map((g) => ({ ...g, entries: g.entries.filter(Boolean) as { key: Exclude<Dlg, null>; label: string; icon: typeof Wrench }[] })).filter((g) => g.entries.length);

  if (!items.length) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button>Actions <ChevronDown className="size-4" /></Button>} />
        <DropdownMenuContent align="end" className="w-60">
          {items.map((g, i) => (
            <DropdownMenuGroup key={g.group}>
              {i > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{g.group}</DropdownMenuLabel>
              {g.entries.map((e) => <DropdownMenuItem key={e.key} onClick={() => open(e.key)}><e.icon className="size-4" /> {e.label}</DropdownMenuItem>)}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {dlg === "revalue" && (
        <RevaluationDialog open onOpenChange={(o) => !o && setDlg(null)} assetId={id} onCreated={() => router.push("/registers/valuation/revaluations")} />
      )}

      <FormDialog open={dlg === "signout"} onOpenChange={(o) => !o && setDlg(null)} title="Sign out this asset" description="Record the asset going out to a borrower."
        submitLabel="Sign out" disabled={!signout.borrowerId || !signout.purpose.trim() || !signout.expectedReturnDate}
        onSubmit={async () => {
          const so = await api.post<{ id: string }>("/assets/signouts", { assetId: id, borrowerId: signout.borrowerId, purpose: signout.purpose, expectedReturnDate: signout.expectedReturnDate, notes: signout.notes || null });
          await attachAfterCreate("assets.signout", so.id, files, "Signed out."); refresh();
        }}>
        <Field label="Borrower" htmlFor="so-b" required><BorrowerPicker id="so-b" value={signout.borrowerId} onChange={(v) => setSignout({ ...signout, borrowerId: v })} /></Field>
        <Field label="Purpose" htmlFor="so-p" required><Input id="so-p" value={signout.purpose} onChange={(e) => setSignout({ ...signout, purpose: e.target.value })} /></Field>
        <Field label="Expected return date" htmlFor="so-d" required><Input id="so-d" type="date" value={signout.expectedReturnDate} onChange={(e) => setSignout({ ...signout, expectedReturnDate: e.target.value })} /></Field>
        <Field label="Notes" htmlFor="so-n"><Input id="so-n" value={signout.notes} onChange={(e) => setSignout({ ...signout, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} hint="Optional. The signed sign-out form, photos of the asset's condition." camera />
      </FormDialog>

      <FormDialog open={dlg === "maintenance"} onOpenChange={(o) => !o && setDlg(null)} title="Log maintenance" description="Record routine maintenance or a repair on this asset."
        disabled={!maint.maintenanceDate || !maint.description.trim()}
        onSubmit={async () => {
          const ml = await api.post<{ id: string }>("/assets/maintenance-logs", { assetId: id, maintenanceDate: maint.maintenanceDate, description: maint.description, cost: maint.cost ? Number(maint.cost).toFixed(2) : null, contractor: maint.contractor || null, notes: maint.notes || null });
          await attachAfterCreate("assets.maintenance_log", ml.id, files, "Maintenance logged."); refresh();
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="m-d" required><Input id="m-d" type="date" value={maint.maintenanceDate} onChange={(e) => setMaint({ ...maint, maintenanceDate: e.target.value })} /></Field>
          <Field label="Cost (KES)" htmlFor="m-c"><Input id="m-c" type="number" inputMode="decimal" min="0" step="0.01" value={maint.cost} onChange={(e) => setMaint({ ...maint, cost: e.target.value })} /></Field>
        </div>
        <Field label="What was done" htmlFor="m-w" required><Input id="m-w" value={maint.description} onChange={(e) => setMaint({ ...maint, description: e.target.value })} /></Field>
        <Field label="Contractor" htmlFor="m-k"><Input id="m-k" value={maint.contractor} onChange={(e) => setMaint({ ...maint, contractor: e.target.value })} /></Field>
        <Field label="Notes" htmlFor="m-n"><Input id="m-n" value={maint.notes} onChange={(e) => setMaint({ ...maint, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} hint="Optional. Job card, invoice, before and after photos." camera />
      </FormDialog>

      <FormDialog open={dlg === "owner"} onOpenChange={(o) => !o && setDlg(null)} title="Change owning department" description="Ask to move this asset to another department. It goes for approval first."
        submitLabel="Save draft" disabled={!owner.toUnitId || !owner.reason.trim()}
        onSubmit={async () => {
          const oc = await api.post<{ id: string }>("/assets/owner-changes", { assetId: id, toUnitId: owner.toUnitId, reason: owner.reason, notes: owner.notes || null });
          await attachAfterCreate("assets.owner_change", oc.id, files, "Owner change saved. Submit it for approval from the list."); router.push("/registers/owner-changes");
        }}>
        <Field label="New owning department" htmlFor="o-u" required><DepartmentPicker id="o-u" value={owner.toUnitId} onChange={(v) => setOwner({ ...owner, toUnitId: v })} /></Field>
        <Field label="Reason" htmlFor="o-r" required><Input id="o-r" value={owner.reason} onChange={(e) => setOwner({ ...owner, reason: e.target.value })} /></Field>
        <Field label="Notes" htmlFor="o-n"><Input id="o-n" value={owner.notes} onChange={(e) => setOwner({ ...owner, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} hint="Optional. Approval letter or handover form." />
      </FormDialog>

      <FormDialog open={dlg === "dispose"} onOpenChange={(o) => !o && setDlg(null)} title="Request disposal" description="Ask to dispose of this asset. It goes for approval before it leaves the register."
        submitLabel="Save draft" disabled={!dispose.conditionAssessment.trim()}
        onSubmit={async () => {
          const d = await api.post<{ id: string }>("/assets/disposals", { assetId: id, conditionAssessment: dispose.conditionAssessment, expectedProceeds: dispose.expectedProceeds ? Number(dispose.expectedProceeds).toFixed(2) : null, disposalDate: dispose.disposalDate || null, notes: dispose.notes || null });
          await attachAfterCreate("assets.disposal", d.id, files, "Disposal request saved. Submit it for approval from the list."); router.push("/registers/disposals");
        }}>
        <Field label="Condition assessment" htmlFor="d-c" required hint="Why is this asset being disposed of?"><Input id="d-c" value={dispose.conditionAssessment} onChange={(e) => setDispose({ ...dispose, conditionAssessment: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expected proceeds (KES)" htmlFor="d-p"><Input id="d-p" type="number" inputMode="decimal" min="0" step="0.01" value={dispose.expectedProceeds} onChange={(e) => setDispose({ ...dispose, expectedProceeds: e.target.value })} /></Field>
          <Field label="Planned disposal date" htmlFor="d-d"><Input id="d-d" type="date" value={dispose.disposalDate} onChange={(e) => setDispose({ ...dispose, disposalDate: e.target.value })} /></Field>
        </div>
        <Field label="Notes" htmlFor="d-n"><Input id="d-n" value={dispose.notes} onChange={(e) => setDispose({ ...dispose, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} hint="Optional. Board of survey report, valuation, photos of the asset's condition." camera />
      </FormDialog>

      <FormDialog open={dlg === "loss"} onOpenChange={(o) => !o && setDlg(null)} title="Report loss or damage" description="Report this asset as lost, stolen, damaged or destroyed."
        submitLabel="Save draft" disabled={!loss.incidentType || !loss.incidentDate}
        onSubmit={async () => {
          const l = await api.post<{ id: string }>("/assets/losses", { assetId: id, incidentType: loss.incidentType, incidentDate: loss.incidentDate, policeRef: loss.policeRef || null, notes: loss.notes || null });
          await attachAfterCreate("assets.loss", l.id, files, "Loss report saved. Submit it for approval from the list."); router.push("/registers/losses");
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What happened" htmlFor="l-t" required><SimpleSelect id="l-t" value={loss.incidentType} onChange={(v) => setLoss({ ...loss, incidentType: v })} options={[{ value: "loss", label: "Lost" }, { value: "theft", label: "Stolen" }, { value: "damage", label: "Damaged" }, { value: "destruction", label: "Destroyed" }]} placeholder="Choose…" /></Field>
          <Field label="Date of incident" htmlFor="l-d" required><Input id="l-d" type="date" value={loss.incidentDate} onChange={(e) => setLoss({ ...loss, incidentDate: e.target.value })} /></Field>
        </div>
        <Field label="Police OB / reference" htmlFor="l-p"><Input id="l-p" value={loss.policeRef} onChange={(e) => setLoss({ ...loss, policeRef: e.target.value })} /></Field>
        <Field label="Notes" htmlFor="l-n"><Input id="l-n" value={loss.notes} onChange={(e) => setLoss({ ...loss, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} hint="Optional. Police abstract, incident report, photos of the damage." camera />
      </FormDialog>

      <FormDialog open={dlg === "tag"} onOpenChange={(o) => !o && setDlg(null)} title={asset.tag?.tag_code ? "Replace this asset's tag" : "Request a tag"}
        description="The Asset Management Unit approves and prints the QR label." submitLabel="Send request" disabled={!!asset.tag?.tag_code && !tagReason.trim()}
        onSubmit={async () => {
          const existing = await api.get<any[]>("/tagging/tag-requests", { assetId: id });
          const draft = (Array.isArray(existing) ? existing : []).find((t) => ["draft", "returned"].includes(t.state));
          const tr = draft ?? (await api.post<{ id: string }>("/tagging/tag-requests", { assetId: id, isReplacement: !!asset.tag?.tag_code, replaceReason: tagReason || null }));
          await api.post(`/workflow/documents/TAG/${tr.id}/submit`, {}, { idempotent: true });
          toast.success("Tag request sent for approval"); refresh();
        }}>
        {asset.tag?.tag_code && <Field label="Why does it need replacing?" htmlFor="t-r" required><Input id="t-r" value={tagReason} onChange={(e) => setTagReason(e.target.value)} placeholder="e.g. label damaged or unreadable" /></Field>}
        {!asset.tag?.tag_code && <p className="text-sm text-muted-foreground">This asset has no tag yet. A QR label will be issued once the request is approved.</p>}
      </FormDialog>

      <FormDialog open={dlg === "verify"} onOpenChange={(o) => !o && setDlg(null)} title="Verify this asset" description="Record what you found when you checked the asset in person."
        submitLabel="Record" disabled={!verify.result || (verify.result === "fault_reported" && !verify.faultDescription.trim())}
        onSubmit={async () => {
          const v = await api.post<{ id: string }>("/tagging/verifications", { assetId: id, result: verify.result, conditionId: verify.conditionId || null, faultDescription: verify.faultDescription || null, notes: verify.notes || null });
          await attachAfterCreate("tagging.verification", v.id, files, "Verification recorded."); refresh();
        }}>
        <Field label="Result" htmlFor="v-r" required><SimpleSelect id="v-r" value={verify.result} onChange={(v) => setVerify({ ...verify, result: v })} options={[{ value: "found", label: "Found, as expected" }, { value: "fault_reported", label: "Found, with a fault" }, { value: "not_found", label: "Not found" }]} placeholder="Choose…" /></Field>
        {verify.result === "fault_reported" && <Field label="What is wrong?" htmlFor="v-f" required><Input id="v-f" value={verify.faultDescription} onChange={(e) => setVerify({ ...verify, faultDescription: e.target.value })} /></Field>}
        {verify.result !== "not_found" && <Field label="Condition" htmlFor="v-c"><CodeValuePicker id="v-c" set="condition" value={verify.conditionId} onChange={(v) => setVerify({ ...verify, conditionId: v })} /></Field>}
        <Field label="Notes" htmlFor="v-n"><Input id="v-n" value={verify.notes} onChange={(e) => setVerify({ ...verify, notes: e.target.value })} /></Field>
        <AttachmentPicker files={files} onChange={setFiles} label="Inspection photos" hint="Optional. Photos of the asset, its tag and any fault." camera />
      </FormDialog>
    </>
  );
}
