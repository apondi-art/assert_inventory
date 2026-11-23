"use client";

import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "@/components/patterns/field";
import { useAuth } from "@/components/providers/providers";
import { api, errorMessage } from "@/lib/api";

const SIZES = {
  small: { label: "Small, 50 × 25 mm (thermal)", w: 50, h: 25, pad: 1.5, org: 4.2, no: 6.2, desc: 4.6, code: 4.8 },
  large: { label: "Large, 100 × 50 mm", w: 100, h: 50, pad: 3, org: 8, no: 12.4, desc: 9, code: 9.5 },
} as const;
type SizeKey = keyof typeof SIZES;

/** The tag label as it prints: QR code that opens the asset, asset number, description and tag code. */
export default function LabelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const [size, setSize] = useState<SizeKey>("small");
  const q = useQuery({ queryKey: ["tag", id], queryFn: () => api.get<any>(`/tagging/tags/${id}`) });
  const s = SIZES[size];

  if (q.isLoading) return <Skeleton className="h-72 rounded-xl" />;
  const t = q.data;
  if (!t) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;

  const print = async () => {
    try { if (can("assets.tag.create")) await api.post(`/tagging/tags/${id}/printed`, {}); } catch { /* printing still works if the record call fails */ }
    window.print();
    toast.success("Sent to the printer. The print is recorded against the asset.");
  };

  return (
    <>
      {/* Print only the label, at its real size, whatever else is on the page. */}
      <style>{`
        @media print {
          @page { size: ${s.w}mm ${s.h}mm; margin: 0; }
          body * { visibility: hidden !important; }
          .tag-label, .tag-label * { visibility: visible !important; }
          .tag-label { position: fixed; left: 0; top: 0; zoom: 1 !important; border: 0 !important; box-shadow: none !important; }
        }
      `}</style>

      <div className="mb-4 print:hidden">
        <Link href={`/registers/assets/${t.asset_id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {t.asset_no}
        </Link>
      </div>
      <div className="print:hidden">
        <PageHeader title="Print tag label" description="Stick it on the asset. Anyone with access can scan the QR code with a phone to open the asset."
          actions={<Button onClick={print}><Printer className="size-4" /> Print label</Button>} />
      </div>

      <div className="mb-6 grid max-w-sm gap-4 print:hidden">
        <Field label="Label size" htmlFor="lbl-size">
          <SimpleSelect id="lbl-size" value={size} onChange={(v) => setSize(v as SizeKey)} options={Object.entries(SIZES).map(([k, v]) => ({ value: k, label: v.label }))} />
        </Field>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-muted/40 p-6 print:border-0 print:bg-transparent print:p-0">
        <div
          className="tag-label flex items-stretch gap-[1.5mm] border border-neutral-300 bg-white text-black shadow-sm [zoom:2.4] sm:[zoom:3]"
          style={{ width: `${s.w}mm`, height: `${s.h}mm`, padding: `${s.pad}mm`, boxSizing: "border-box", fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          <img src={`/api/v1/tagging/tags/${id}/qr.svg`} alt={`QR code for ${t.tag_code}`} style={{ height: "100%", aspectRatio: "1 / 1" }} />
          <div className="flex min-w-0 flex-1 flex-col justify-between" style={{ lineHeight: 1.15 }}>
            <div>
              <div style={{ fontSize: `${s.org}pt`, letterSpacing: "0.04em", fontWeight: 700 }}>COUNTY GOVERNMENT OF KISUMU</div>
              <div style={{ fontSize: `${s.org}pt`, color: "#444" }}>Property of the County</div>
            </div>
            <div className="min-w-0">
              <div style={{ fontSize: `${s.no}pt`, fontWeight: 700 }}>{t.asset_no}</div>
              <div style={{ fontSize: `${s.desc}pt`, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{t.description}</div>
            </div>
            <div style={{ fontSize: `${s.code}pt`, fontFamily: "ui-monospace, monospace", color: "#222" }}>{t.tag_code}</div>
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-muted-foreground print:hidden">The QR code opens <span className="font-mono break-all">{t.scan_url}</span></p>
    </>
  );
}
