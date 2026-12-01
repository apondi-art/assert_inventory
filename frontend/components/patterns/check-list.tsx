import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** Rows to tick, optionally with a count beside each. The list scrolls; searching is the caller's. */
export function CheckList({ options, picked, onToggle, className, label }: {
  options: { value: string; label: string; count?: number }[];
  picked: string[];
  onToggle: (value: string, on: boolean) => void;
  className?: string;
  label?: string;
}) {
  return (
    <ul aria-label={label} className={cn("flex flex-col overflow-y-auto", className)}>
      {options.map((o) => (
        <li key={o.value} className="shrink-0">
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-muted">
            <Checkbox checked={picked.includes(o.value)} onCheckedChange={(c) => onToggle(o.value, !!c)} />
            <span className="min-w-0 flex-1 break-words py-1">{o.label}</span>
            {o.count !== undefined && <span className="tabular text-xs text-muted-foreground">{o.count.toLocaleString("en-KE")}</span>}
          </label>
        </li>
      ))}
    </ul>
  );
}
