import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { Severity } from "@/lib/failsafes";
import { STATUS, type StatusLevel } from "@/lib/palette";
import { cn } from "@/lib/utils";

export const STATUS_META: Record<StatusLevel, { icon: typeof Info; word: string }> = {
  good: { icon: CheckCircle2, word: "OK" },
  warning: { icon: AlertTriangle, word: "Warning" },
  serious: { icon: AlertTriangle, word: "Serious" },
  critical: { icon: AlertOctagon, word: "Alarm" },
};

export function severityToStatus(s: Severity): StatusLevel | null {
  return s === "info" ? null : s;
}

/**
 * Status as icon and word, never color alone. The word next to its icon is
 * the one place text takes a status color.
 */
export function StatusTag({ level, word, className }: { level: StatusLevel; word?: string; className?: string }) {
  const M = STATUS_META[level];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px] leading-[18px] font-semibold", className)} style={{ color: STATUS[level] }}>
      <M.icon className="size-4" aria-hidden />
      {word ?? M.word}
    </span>
  );
}

/** Neutral tag for information that is not a status. */
export function InfoTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--radius-tag)] border border-rule px-2 py-0.5 text-[13px] leading-[18px] font-semibold text-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
