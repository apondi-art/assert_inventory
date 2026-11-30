"use client";

import { ScanLine } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { AttachmentPicker, RecordAttachments, attachAfterCreate } from "@/components/patterns/attachments";

type Tab = "tags" | "verification" | "overdue" | "requests";

const TABS: { key: Tab; label: string }[] = [
  { key: "tags", label: "Active tags" },
  { key: "verification", label: "Verifications" },
  { key: "overdue", label: "Overdue" },
  { key: "requests", label: "Tag requests" },
];

export default function TaggingPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("tags");
  const [openVerify, setOpenVerify] = useState(false);
  const [verForm, setVerForm] = useState({ assetId: "", result: "found", notes: "", faultDescription: "" });
  const [verFiles, setVerFiles] = useState<File[]>([]);
  const [selVer, setSelVer] = useState<any>(null);

  const tagsQ = useQuery({
    queryKey: ["active-tags"],
    queryFn: () => api.get<any[]>("/tagging/tags"),
    enabled: tab === "tags",
    staleTime: 30_000,
  });

  const verQ = useQuery({
    queryKey: ["verifications"],
    queryFn: () => api.get<any[]>("/tagging/verifications"),
    enabled: tab === "verification",
    staleTime: 30_000,
  });

  const overdueQ = useQuery({
    queryKey: ["overdue-verification"],
    queryFn: () => api.get<any[]>("/tagging/overdue-verification"),
    enabled: tab === "overdue",
    staleTime: 60_000,
  });

  const tagReqQ = useQuery({
    queryKey: ["tag-requests"],
    queryFn: () => api.get<any[]>("/tagging/tag-requests"),
    enabled: tab === "requests",
    staleTime: 30_000,
  });

  return (
    <>
      <PageHeader
        title="Tags & verification"
        description="QR tag registry and physical verification events."
        actions={can("assets.verification.create") && (
          <Button onClick={() => { setVerFiles([]); setOpenVerify(true); }}>
            <ScanLine className="size-4" /> Record verification
          </Button>
        )}
      />

      {/* Inline tab bar (state-based, no route change needed) */}
      <nav aria-label="Sections" className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {TABS.map((t) => (
            <li key={t.key}>
              <button
                onClick={() => setTab(t.key)}
                aria-current={tab === t.key ? "page" : undefined}
                className={cn(
                  "block whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                  tab === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {tab === "tags" && (
        <ResponsiveTable
          rows={tagsQ.data ?? []}
          rowKey={(r: any) => r.id}
          columns={[
            { key: "tag_code", label: "Tag code", render: (r: any) => <span className="font-mono text-xs">{r.tag_code}</span> },
            { key: "asset_no", label: "Asset no." },
            { key: "description", label: "Description" },
            { key: "class_code", label: "Class" },
            { key: "issued_at", label: "Issued", render: (r: any) => formatDate(r.issued_at) },
          ]}
          onRowClick={(r: any) => router.push(`/registers/tagging/labels/${r.id}`)}
          actions={(r: any) => <Button size="sm" variant="outline" onClick={() => router.push(`/registers/tagging/labels/${r.id}`)}>Print label</Button>}
          empty="No active tags. Tags are issued after AMU approves a tag request."
        />
      )}

      {tab === "verification" && (
        <ResponsiveTable
          rows={verQ.data ?? []}
          rowKey={(r: any) => r.id}
          columns={[
            { key: "verified_at", label: "Date", render: (r: any) => formatDate(r.verified_at) },
            { key: "asset_no", label: "Asset no." },
            { key: "description", label: "Description" },
            { key: "result", label: "Result", render: (r: any) => <StatusBadge status={r.result} /> },
            { key: "notes", label: "Notes" },
          ]}
          onRowClick={setSelVer}
          empty="No verification events. Record the first using the button above."
        />
      )}

      {tab === "overdue" && (
        <ResponsiveTable
          rows={overdueQ.data ?? []}
          rowKey={(r: any) => r.id}
          columns={[
            { key: "asset_no", label: "Asset no." },
            { key: "description", label: "Description" },
            { key: "class_code", label: "Class" },
            { key: "last_verified_at", label: "Last verified", render: (r: any) => r.last_verified_at ?? "Never" },
            { key: "days_since_verified", label: "Days since", render: (r: any) => r.days_since_verified ?? "∞" },
            { key: "cycle_days", label: "Cycle (days)" },
          ]}
          empty="All assets up to date — no assets overdue for verification."
        />
      )}

      {tab === "requests" && (
        <ResponsiveTable
          rows={tagReqQ.data ?? []}
          rowKey={(r: any) => r.id}
          columns={[
            { key: "asset_no", label: "Asset no." },
            { key: "description", label: "Description" },
            { key: "is_replacement", label: "Replacement?", render: (r: any) => r.is_replacement ? "Yes" : "No" },
            { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
            { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
            {
              key: "submit", label: "Submit",
              render: (r: any) => r.state === "draft" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await api.post(`/workflow/documents/TAG/${r.id}/submit`);
                      toast.success("Tag request submitted");
                      qc.invalidateQueries({ queryKey: ["tag-requests"] });
                    } catch (err: any) {
                      toast.error(err?.message ?? "Submit failed");
                    }
                  }}
                >
                  Submit
                </Button>
              ) : null,
            },
          ]}
          empty="No tag requests found."
        />
      )}

      {/* Record verification dialog */}
      <FormDialog open={openVerify} onOpenChange={setOpenVerify} title="Record a physical verification"
        description="Scan or type the asset ID, record what you found."
        submitLabel="Save" disabled={!verForm.assetId}
        onSubmit={async () => {
          const v = await api.post<{ id: string }>("/tagging/verifications", {
            assetId: verForm.assetId,
            result: verForm.result,
            notes: verForm.notes || null,
            faultDescription: verForm.result === "fault_reported" ? verForm.faultDescription || null : null,
          });
          await attachAfterCreate("tagging.verification", v.id, verFiles, "Verification recorded.");
          setVerFiles([]);
          qc.invalidateQueries({ queryKey: ["verifications"] });
          qc.invalidateQueries({ queryKey: ["overdue-verification"] });
          qc.invalidateQueries({ queryKey: ["asset"] });
        }}>
        <Field label="Asset ID or scan" htmlFor="v-asset" required>
          <Input id="v-asset" value={verForm.assetId} onChange={(e) => setVerForm({ ...verForm, assetId: e.target.value })} placeholder="Paste asset UUID or scan QR" />
        </Field>
        <Field label="Result" htmlFor="v-result" required>
          <SimpleSelect id="v-result" value={verForm.result} onChange={(v) => setVerForm({ ...verForm, result: v })}
            options={[{ value: "found", label: "Found" }, { value: "not_found", label: "Not found" }, { value: "fault_reported", label: "Fault reported" }]} />
        </Field>
        {verForm.result === "fault_reported" && (
          <Field label="Fault description" htmlFor="v-fault">
            <Input id="v-fault" value={verForm.faultDescription} onChange={(e) => setVerForm({ ...verForm, faultDescription: e.target.value })} />
          </Field>
        )}
        <Field label="Notes" htmlFor="v-notes">
          <Input id="v-notes" value={verForm.notes} onChange={(e) => setVerForm({ ...verForm, notes: e.target.value })} />
        </Field>
        <AttachmentPicker files={verFiles} onChange={setVerFiles} label="Inspection photos" hint="Optional. Photos of the asset, its tag and any fault." camera />
      </FormDialog>

      <RecordDialog
        open={!!selVer} onOpenChange={(o) => !o && setSelVer(null)}
        title={`Verification — ${selVer?.asset_no ?? ""}`} status={selVer && <StatusBadge status={selVer.result} />}
        fields={selVer ? [
          { label: "Asset", value: `${selVer.asset_no ?? "—"} — ${selVer.description ?? ""}`, wide: true },
          { label: "Date", value: formatDate(selVer.verified_at) },
          { label: "Fault", value: selVer.fault_description },
          { label: "Notes", value: selVer.notes, wide: true },
        ] : []}
      >
        {selVer && <RecordAttachments ownerType="tagging.verification" ownerId={selVer.id} attach={["assets.verification.create"]} hint="Inspection photos and notes." />}
      </RecordDialog>
    </>
  );
}
