"use client";

import { Suspense } from "react";
import { useMutation } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataList } from "@/components/patterns/data-list";
import { PageHeader } from "@/components/patterns/page-header";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function AuditPage() {
  const { can } = useAuth();
  const verify = useMutation({
    mutationFn: () => api.get<{ ok: boolean; checked: number; breaks: unknown[] }>("/audit/verify"),
    onSuccess: (r) => (r.ok ? toast.success(`Audit trail intact — ${r.checked.toLocaleString("en-KE")} events verified`) : toast.error(`Tampering detected in ${r.breaks.length} chain(s)`)),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeader title="Audit trail" description="Who did what, to which record, when and from where. Append-only and hash-chained: nobody, including administrators, can edit or delete it." actions={can("audit.event.view_all") ? <Button variant="outline" onClick={() => verify.mutate()} disabled={verify.isPending}><ShieldCheck className="size-4" /> {verify.isPending ? "Verifying…" : "Verify integrity"}</Button> : undefined} />
      <Suspense><DataList dataset="audit" /></Suspense>
    </>
  );
}
