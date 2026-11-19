"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/patterns/field";
import { PageHeader } from "@/components/patterns/page-header";
import { PasswordChecklist, PasswordInput } from "@/components/patterns/password-input";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function SecuritySettingsPage() {
  const { me, refresh } = useAuth();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await api.post("/auth/change-password", { currentPassword: cur, newPassword: pw }); toast.success("Password changed. Other devices were signed out."); setCur(""); setPw(""); await refresh(); }
    catch (err) { setError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : errorMessage(err)); }
    finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Security" />
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={submit} className="grid content-start gap-4 rounded-xl border bg-card p-5">
          <h2 className="text-sm font-medium">Change password</h2>
          {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{error}</p>}
          <Field label="Current password" htmlFor="c"><PasswordInput id="c" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
          <Field label="New password" htmlFor="n"><PasswordInput id="n" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <PasswordChecklist password={pw} who={{ email: me?.user.email, name: me?.user.fullName }} />
          <Button type="submit" disabled={busy || pw.length < 12 || !cur} className="justify-self-start">{busy ? "Saving…" : "Change password"}</Button>
        </form>
        <section className="grid content-start gap-3 rounded-xl border bg-card p-5">
          <h2 className="text-sm font-medium">Two-step verification</h2>
          <div className="flex items-center gap-2"><StatusBadge status={me?.user.mfaEnabled ? "active" : "warning"} label={me?.user.mfaEnabled ? "On" : "Not set up"} /></div>
          <p className="text-sm text-muted-foreground">{me?.user.mfaEnabled ? "Your account asks for an authenticator code at sign-in and before sensitive actions. If you lose your phone, ask the ICT administrator to reset it." : "Set up an authenticator app to protect your account."}</p>
        </section>
      </div>
    </>
  );
}
