"use client";

import { Copy, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

export default function MfaSetupPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [qr, setQr] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);

  useEffect(() => {
    api.post<{ qrDataUrl: string; secret: string }>("/auth/mfa/enrol").then(setQr).catch((e) => setError(errorMessage(e)));
  }, []);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = await api.post<{ recoveryCodes: string[] }>("/auth/mfa/enrol/confirm", { code });
      setRecovery(r.recoveryCodes);
    } catch (err) { setError(errorMessage(err)); setCode(""); }
  }

  if (recovery) {
    return (
      <div className="grid gap-5">
        <div>
          <div className="mb-3 grid size-11 place-items-center rounded-full bg-success-soft text-success"><ShieldCheck className="size-5" /></div>
          <h1 className="text-2xl font-semibold tracking-tight">You&apos;re protected</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Save these recovery codes somewhere safe. Each works once if you lose your phone. <strong className="text-foreground">They will not be shown again.</strong></p>
        </div>
        <ul className="tabular grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 font-mono text-sm">
          {recovery.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(recovery.join("\n")); toast.success("Copied"); }}><Copy className="size-4" /> Copy codes</Button>
        <Button size="lg" className="h-11" onClick={async () => { await refresh(); router.replace("/"); }}>I&apos;ve saved them — continue</Button>
      </div>
    );
  }
  return (
    <form onSubmit={confirm} className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Set up two-step verification</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy), then enter the 6-digit code.</p>
      </div>
      {qr ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-white p-4">
          <img src={qr.qrDataUrl} alt="QR code for your authenticator app" width={200} height={200} />
          <p className="text-center text-xs text-neutral-600">Can&apos;t scan? Enter this key: <code className="font-mono text-neutral-900">{qr.secret}</code></p>
        </div>
      ) : <div className="h-52 animate-pulse rounded-xl bg-muted" />}
      <Field label="6-digit code" htmlFor="code" error={error}>
        <Input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className="h-11 text-center text-lg tracking-[0.3em]" />
      </Field>
      <Button type="submit" size="lg" className="h-11" disabled={code.length < 6 || !qr}>Verify and turn on</Button>
    </form>
  );
}
