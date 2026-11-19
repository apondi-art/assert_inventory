"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { api, errorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await api.post("/auth/forgot-password", { email }); setSent(true); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }
  if (sent) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
        <p className="text-sm text-muted-foreground">If an account exists for <strong className="text-foreground">{email}</strong>, we have sent a link to choose a new password. It works once and expires in one hour.</p>
        <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">Back to sign in</Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Enter your email and we&apos;ll send you a reset link.</p>
      </div>
      <Field label="Email" htmlFor="email" error={error}>
        <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" />
      </Field>
      <Button type="submit" size="lg" className="h-11" disabled={busy || !email}>{busy ? "Sending…" : "Send reset link"}</Button>
      <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">Back to sign in</Link>
    </form>
  );
}
