import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function KpiTile({ title, value, hint, href, tone }: { title: string; value: React.ReactNode; hint?: string; href?: string; tone?: "danger" | "success" | "warning" }) {
  const body = (
    <div className={cn("group h-full rounded-xl border bg-card p-3.5 transition-shadow hover:shadow-md sm:p-4", tone === "danger" && "border-destructive/40", tone === "warning" && "border-amber-500/40")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] leading-snug text-muted-foreground sm:text-sm">{title}</p>
        {href && <ArrowUpRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
      </div>
      <p className={cn("tabular mt-1.5 text-2xl font-semibold tracking-tight sm:mt-2 sm:text-3xl", tone === "danger" && "text-destructive", tone === "success" && "text-success", tone === "warning" && "text-amber-600")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:outline-2">
      {body}
    </Link>
  ) : (
    body
  );
}
