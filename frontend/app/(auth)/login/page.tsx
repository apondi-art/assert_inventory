"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { PasswordInput } from "@/components/patterns/password-input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { me, refresh } = useAuth();
  const [step, setStep] = useState<"password" | "mfa">(params.get("step") === "mfa" ? "mfa" : "password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<{ question: string; token: string } | null>(null);
  const [answer, setAnswer] = useState("");

  useEffect(() => { if (me?.pending === "mfa") setStep("mfa"); }, [me]);

  const next = () => {
    const n = params.get("next");
    return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
  };

  async function onPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.post<{ pending: string | null }>("/auth/login", { email, password, captchaToken: challenge?.token, captchaAnswer: answer || undefined });
      await refresh();
      if (r.pending === "mfa") setStep("mfa");
      else if (r.pending === "mfa_enrol") router.replace("/mfa-setup");
      else if (r.pending === "password") router.replace("/change-password");
      else router.replace(next());
    } catch (err) {
      if (err instanceof ApiError && err.code === "CAPTCHA_REQUIRED") {
        setChallenge(err.body.challenge);
        setAnswer("");
        setError("Please answer the check below to continue.");
      } else {
        setError(errorMessage(err));
        if (challenge) api.get<{ question: string; token: string }>("/auth/captcha").then(setChallenge).catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onMfa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/mfa/verify", { code });
      await refresh();
      router.replace(next());
    } catch (err) {
      setError(errorMessage(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  if (step === "mfa") {
    return (
      <form onSubmit={onMfa} className="grid gap-5" noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Two-step verification</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app. Lost your phone? Use one of your recovery codes.</p>
        </div>
        <Field label="Code" htmlFor="code" error={error}>
          <Input id="code" autoFocus autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} className="h-11 text-center text-lg tracking-[0.3em]" aria-invalid={!!error} />
        </Field>
        <Button type="submit" size="lg" className="h-11" disabled={busy || code.length < 6}>{busy ? "Verifying…" : "Verify and sign in"}</Button>
        <button type="button" className="text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => void api.post("/auth/logout").then(() => { setStep("password"); refresh(); })}>
          Use a different account
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="grid gap-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Use your official County email address.</p>
      </div>
      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{error}</p>}
      <Field label="Email" htmlFor="email">
        <Input id="email" type="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" />
      </Field>
      <Field label="Password" htmlFor="password">
        <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
      </Field>
      {challenge && (
        <Field label={`Quick check: ${challenge.question}`} htmlFor="captcha">
          <Input id="captcha" inputMode="numeric" value={answer} onChange={(e) => setAnswer(e.target.value)} className="h-11" />
        </Field>
      )}
      <Button type="submit" size="lg" className="h-11" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
      <Link href="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">Forgot your password?</Link>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
