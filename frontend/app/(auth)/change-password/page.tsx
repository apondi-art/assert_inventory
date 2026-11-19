"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/patterns/field";
import { PasswordChecklist, PasswordInput } from "@/components/patterns/password-input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { me, refresh } = useAuth();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/change-password", { currentPassword: cur, newPassword: pw });
      toast.success("Password changed");
      await refresh();
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : errorMessage(err));
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">You must change your password before you continue.</p>
      </div>
      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{error}</p>}
      <Field label="Current password" htmlFor="cur"><PasswordInput id="cur" autoComplete="current-password" autoFocus value={cur} onChange={(e) => setCur(e.target.value)} className="h-11" /></Field>
      <Field label="New password" htmlFor="pw"><PasswordInput id="pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-11" /></Field>
      <PasswordChecklist password={pw} who={{ email: me?.user.email, name: me?.user.fullName }} />
      <Button type="submit" size="lg" className="h-11" disabled={busy || pw.length < 12 || !cur}>{busy ? "Saving…" : "Change password"}</Button>
    </form>
  );
}
