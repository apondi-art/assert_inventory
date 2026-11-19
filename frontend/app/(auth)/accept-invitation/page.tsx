"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/patterns/field";
import { PasswordChecklist, PasswordInput } from "@/components/patterns/password-input";
import { ApiError, api, errorMessage } from "@/lib/api";

function Form() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== again) return setError("The two passwords do not match");
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/accept-invitation", { token, password: pw });
      toast.success("Password saved. You can sign in now.");
      router.replace("/login");
    } catch (err) {
      setError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : errorMessage(err));
    } finally { setBusy(false); }
  }
  if (!token) return <p className="text-sm">This link is incomplete. <Link href="/login" className="text-primary underline">Back to sign in</Link></p>;
  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome — set your password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Use at least 12 characters. A passphrase of a few words works well.</p>
      </div>
      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{error}</p>}
      <Field label="New password" htmlFor="pw"><PasswordInput id="pw" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} className="h-11" /></Field>
      <PasswordChecklist password={pw} />
      <Field label="Repeat password" htmlFor="pw2"><PasswordInput id="pw2" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="h-11" /></Field>
      <Button type="submit" size="lg" className="h-11" disabled={busy || pw.length < 12}>{busy ? "Saving…" : "Activate account"}</Button>
    </form>
  );
}

export default function Page() {
  return <Suspense><Form /></Suspense>;
}
