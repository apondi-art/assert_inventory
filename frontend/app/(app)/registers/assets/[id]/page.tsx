"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, QrCode } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { ClassFieldsView } from "@/components/assets/class-fields";
import { DocumentsPanel } from "@/components/assets/documents";
import { AssetActions } from "@/components/assets/asset-actions";
import { AssetHistory } from "@/components/assets/asset-history";
import { useAuth } from "@/components/providers/providers";

const fmt = (v: unknown) => v == null ? "—" : String(v);
const money = (v: unknown) => v == null ? "—" : Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const q = useQuery({
    queryKey: ["asset", id],
    queryFn: () => api.get<any>(`/assets/assets/${id}`),
  });
  const maintQ = useQuery({
    queryKey: ["maintenance-logs", id],
    queryFn: () => api.get<any>("/assets/maintenance-logs", { assetId: id, pageSize: 50 }),
  });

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
              <Link href={`/registers/tagging/labels/${a.tag.id}`} title="Print this tag's label" className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 font-mono text-sm hover:bg-muted">
                <QrCode className="size-4 text-muted-foreground" /> {a.tag.tag_code}
              </Link>
            )}
            <AssetActions asset={a} />
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        <StatusBadge status={a.lifecycle_status ?? "draft"} />
        <StatusBadge status={a.tag_status ?? "draft"} />
        <StatusBadge status={a.verification_status ?? "pending"} />
      </div>

      <Tabs defaultValue="details">
        <TabsList className="max-w-full overflow-x-auto overflow-y-hidden">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="financials">Financials</TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="mt-4">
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
          {a.latestVerification && (
            <div className="mt-6 rounded-lg border p-4">
              <h3 className="mb-2 text-sm font-semibold">Latest verification</h3>
              <div className="grid gap-2 text-sm sm:grid-cols-3">
                <Row label="Date" value={formatDate(a.latestVerification.verified_at)} />
                <Row label="Result" value={a.latestVerification.result} />
                <Row label="Notes" value={fmt(a.latestVerification.notes)} />
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <AssetHistory assetId={id} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsPanel ownerType="asset" ownerId={id} classCode={a.class_code} canAttach={can("assets.registration.create")} className="rounded-lg border bg-card p-4" />
        </TabsContent>

        <TabsContent value="financials" className="mt-4 space-y-8">
          <div>
            <h3 className="mb-3 text-sm font-semibold">Asset ledger</h3>
            {a.ledger?.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40">
                    <tr>
                      {(["Date", "Event", "Tx type", "Ref"] as const).map((h) => <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground">{h}</th>)}
                      {(["Debit", "Credit", "Opening NBV", "Closing NBV"] as const).map((h) => <th key={h} className="px-3 py-2 text-right font-medium text-muted-foreground">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {a.ledger.map((l: any) => (
                      <tr key={l.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-3 py-2 tabular-nums">{formatDate(l.posted_at)}</td>
                        <td className="px-3 py-2 capitalize">{l.event?.replace(/_/g, " ") ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{l.tx_type ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{l.tx_ref_no ?? "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{l.debit != null ? money(l.debit) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{l.credit != null ? money(l.credit) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{l.opening_nbv != null ? money(l.opening_nbv) : "—"}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">{l.closing_nbv != null ? money(l.closing_nbv) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-muted-foreground">No ledger entries yet.</p>}
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold">Maintenance log</h3>
            {maintQ.data?.data?.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40">
                    <tr>{["Date", "Description", "Contractor", "Cost (KES)"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {maintQ.data.data.map((ml: any) => (
                      <tr key={ml.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-3 py-2 tabular-nums">{formatDate(ml.maintenance_date)}</td>
                        <td className="px-3 py-2">{ml.description}</td>
                        <td className="px-3 py-2">{ml.contractor ?? "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{ml.cost != null ? money(ml.cost) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-muted-foreground">No maintenance entries. Use Actions → Log maintenance.</p>}
          </div>
        </TabsContent>
      </Tabs>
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
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={highlight ? "min-w-0 break-words text-right font-semibold tabular-nums" : "min-w-0 break-words text-right tabular-nums"}>{value}</dd>
    </div>
  );
}
