import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Pick one of a few, as a row of buttons with the chosen one marked. */
export function ChoiceGroup<T extends string>({ legend, options, value, onChange }: {
  legend: string;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  value: T | undefined;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((o) => (
          <Button key={o.value} type="button" variant="outline" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
            className={cn("h-11 gap-2 md:h-9", value === o.value && "border-primary bg-accent text-accent-foreground ring-1 ring-primary")}>
            {o.icon}{o.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
