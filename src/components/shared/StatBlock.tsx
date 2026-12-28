import { cn } from "@/lib/utils";
import { CountUp } from "./CountUp";

export type Tone = "default" | "accent" | "danger" | "success";

const toneText: Record<Tone, string> = {
  default: "text-ink",
  accent: "text-accent",
  danger: "text-danger",
  success: "text-success",
};

/** Four StatBlocks: two by two with even hairlines, one row from lg. */
export const statGrid =
  "grid grid-cols-2 *:odd:border-r max-lg:*:nth-[-n+2]:border-b lg:grid-cols-4 lg:*:nth-2:border-r";

interface StatBlockProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  tone?: Tone;
  hint?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export function StatBlock({ label, value, unit, tone = "default", hint, className, children }: StatBlockProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 p-4", className)}>
      <span className="text-sm text-ink-muted">{label}</span>
      <span className={cn("font-mono text-2xl leading-none tabular-nums", toneText[tone])}>
        {Number.isInteger(value) ? <CountUp value={value as number} /> : value}
        {unit && <span className="ml-1 text-sm text-ink-subtle">{unit}</span>}
      </span>
      {hint && <span className="text-xs text-ink-subtle">{hint}</span>}
      {children && <div className="mt-2 h-12 min-w-0">{children}</div>}
    </div>
  );
}
