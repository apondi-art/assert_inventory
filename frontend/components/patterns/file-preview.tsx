"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { SampleFile } from "@/lib/exports";
import { cn } from "@/lib/utils";

const BOX = "h-[45dvh] overflow-auto rounded-lg border lg:h-[60dvh]";

/** The start of the file exactly as the chosen format will produce it. */
export function FilePreview({ file }: { file: SampleFile | undefined }) {
  if (!file) return <Skeleton className={BOX} aria-label="Preparing the preview" />;
  if (file.sheets) return <Spreadsheet sheets={file.sheets} />;
  if (file.pdf) return <Pdf data={file.pdf} />;
  return <pre aria-label="CSV preview" tabIndex={0} className={cn(BOX, "bg-card p-3 font-mono text-xs leading-5")}>{file.text?.replace(/^\uFEFF/, "")}</pre>;
}

const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Laid out like the workbook: lettered columns, numbered rows, and a tab for each sheet. */
function Spreadsheet({ sheets }: { sheets: { name: string; rows: string[][] }[] }) {
  const [at, setAt] = useState(0);
  const sheet = sheets[at] ?? sheets[0]!;
  const headed = at === 0; // the first sheet is the table; its first row is the header
  return (
    <div className="grid gap-0 overflow-hidden rounded-lg border">
      <div className="h-[40dvh] overflow-auto bg-card lg:h-[54dvh]">
        <table className="border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted text-muted-foreground">
              <th className="sticky left-0 w-9 border bg-muted" />
              {sheet.rows[0]?.map((_, i) => <th key={i} scope="col" className="min-w-24 border px-2 py-1 font-normal">{letter(i)}</th>)}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="sticky left-0 border bg-muted px-2 py-1 text-right font-normal text-muted-foreground">{r + 1}</th>
                {row.map((cell, c) => <td key={c} className={cn("max-w-64 truncate whitespace-nowrap border px-2 py-1", headed && r === 0 && "bg-[#062B40] font-semibold text-white")} title={cell}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div role="tablist" aria-label="Sheets" className="flex gap-1 border-t bg-muted p-1">
        {sheets.map((s, i) => (
          <button key={s.name} type="button" role="tab" aria-selected={i === at} onClick={() => setAt(i)}
            className={cn("min-h-9 rounded px-3 text-xs font-medium", i === at ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>{s.name}</button>
        ))}
      </div>
    </div>
  );
}

function Pdf({ data }: { data: string }) {
  const blob = useMemo(() => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "application/pdf" }), [data]);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  if (!url) return <Skeleton className={BOX} />;
  return (
    <>
      <iframe title="PDF preview" src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="hidden h-[60dvh] w-full rounded-lg border lg:block" />
      {/* phone browsers do not show a PDF inside a page */}
      <div className="grid justify-items-center gap-2 rounded-lg border p-5 text-center lg:hidden">
        <p className="text-sm text-muted-foreground">The PDF preview opens on its own page.</p>
        <Button variant="outline" className="h-11" nativeButton={false} render={<a href={url} target="_blank" rel="noopener" />}><ExternalLink className="size-4" /> Open PDF preview</Button>
      </div>
    </>
  );
}
