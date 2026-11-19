"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

/** Re-prompt before approvals, PII exports, permission changes and period close (guide §14). */
export function StepUpDialog({ open, onDone, onCancel }: { open: boolean; onDone: () => void; onCancel: () => void }) {
  const { me } = useAuth();
  const mfa = !!me?.user.mfaEnabled;
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/step-up", mfa ? { code: value } : { password: value });
      setValue("");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <div className="mb-1 grid size-10 place-items-center rounded-full bg-accent text-accent-foreground">
              <ShieldCheck className="size-5" aria-hidden />
            </div>
            <DialogTitle>Confirm it&apos;s you</DialogTitle>
            <DialogDescription>
              {mfa ? "Enter the 6-digit code from your authenticator app to continue." : "Enter your password to continue."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="stepup">{mfa ? "Authenticator code" : "Password"}</Label>
            <Input
              id="stepup"
              autoFocus
              autoComplete={mfa ? "one-time-code" : "current-password"}
              inputMode={mfa ? "numeric" : undefined}
              type={mfa ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? "stepup-err" : undefined}
            />
            {error && (
              <p id="stepup-err" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || value.length < (mfa ? 6 : 1)}>
              {busy ? "Checking…" : "Confirm"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
