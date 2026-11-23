"use client";

import Link from "next/link";
import { ExternalLink, History } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SubmitDraftButton } from "@/components/assets/submit-draft";

/** The actions a record's modal offers: submit a draft, follow the approval, jump to the asset. */
export function RecordFooter({ assetId, workflowInstanceId, submit, children }: {
  assetId?: string | null;
  workflowInstanceId?: string | null;
  /** Shown only while the record is a draft. */
  submit?: { type: string; id: string; queryKey: readonly unknown[]; draft: boolean; onDone: () => void };
  children?: React.ReactNode;
}) {
  return (
    <>
      {assetId && <Link href={`/registers/assets/${assetId}`} className={buttonVariants({ variant: "outline", size: "sm" })}><ExternalLink className="size-3.5" /> Open asset</Link>}
      {workflowInstanceId && <Link href={`/approvals/${workflowInstanceId}`} className={buttonVariants({ variant: "outline", size: "sm" })}><History className="size-3.5" /> View approval</Link>}
      {children}
      {submit?.draft && <SubmitDraftButton type={submit.type} id={submit.id} queryKey={submit.queryKey} onDone={submit.onDone} />}
    </>
  );
}
