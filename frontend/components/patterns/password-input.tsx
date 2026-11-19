"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";

export function PasswordInput(props: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={`pr-10 ${props.className ?? ""}`} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Live checklist matching the server policy: 12+ characters, not common, not your name or email. */
export function passwordChecks(pw: string, who?: { email?: string; name?: string }) {
  const local = who?.email?.split("@")[0]?.toLowerCase();
  const lower = pw.toLowerCase();
  const nameParts = (who?.name ?? "").toLowerCase().split(/\s+/).filter((p) => p.length >= 4);
  return [
    { ok: pw.length >= 12, label: "At least 12 characters" },
    { ok: !!pw && !(local && local.length >= 4 && lower.includes(local)) && !nameParts.some((p) => lower.includes(p)), label: "Does not contain your name or email" },
    { ok: new Set(pw).size > 3, label: "Not a repeated pattern" },
  ];
}

export function PasswordChecklist({ password, who }: { password: string; who?: { email?: string; name?: string } }) {
  return (
    <ul className="grid gap-1 text-xs" aria-live="polite">
      {passwordChecks(password, who).map((c) => (
        <li key={c.label} className={c.ok ? "text-success" : "text-muted-foreground"}>
          <span aria-hidden>{c.ok ? "✓" : "○"}</span> {c.label}
        </li>
      ))}
    </ul>
  );
}
