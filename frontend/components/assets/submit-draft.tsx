"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

/**
 * "Submit for approval" for a draft document in a list. `type` is the workflow document code
 * (OWN, DSP, LOS, TRF…); `queryKey` is the list to refresh afterwards.
 */
export function SubmitDraftButton({ type, id, queryKey, onDone }: { type: string; id: string; queryKey: readonly unknown[]; onDone?: () => void }) {
  const qc = useQueryClient();
  const submit = useMutation({
    mutationFn: () => api.post(`/workflow/documents/${type}/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => { toast.success("Submitted for approval"); qc.invalidateQueries({ queryKey: [...queryKey] }); onDone?.(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Button size="sm" variant="outline" disabled={submit.isPending} onClick={() => submit.mutate()}>
      <Send className="size-3.5" /> {submit.isPending ? "Submitting…" : "Submit"}
    </Button>
  );
}
