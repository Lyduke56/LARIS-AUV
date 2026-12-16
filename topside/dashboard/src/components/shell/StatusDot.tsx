import { cn } from "@/lib/utils";
import type { LinkState } from "@/lib/store";

const STYLE: Record<LinkState | "stale", { dot: string; word: string; ok: boolean }> = {
  open: { dot: "bg-status-good", word: "Connected", ok: true },
  connecting: { dot: "bg-status-warning link-connecting", word: "Connecting", ok: false },
  closed: { dot: "bg-status-critical", word: "Down", ok: false },
  idle: { dot: "bg-ink-2", word: "Off", ok: false },
  stale: { dot: "bg-status-warning", word: "No data", ok: false },
};

/**
 * A link in the header: a small round dot and the link name. The state word
 * is a hidden label for screen readers while the link is fine, and shows next
 * to the dot whenever it is not, so a problem never rests on color alone.
 */
export function StatusDot({ state, label, className }: { state: LinkState | "stale"; label: string; className?: string }) {
  const s = STYLE[state];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px]", className)} title={`${label}: ${s.word}`}>
      <span className={cn("size-2 rounded-full", s.dot)} aria-hidden />
      <span className="text-ink-2">{label}</span>
      {s.ok ? <span className="sr-only">{s.word}</span> : <span className="font-semibold text-ink">{s.word}</span>}
    </span>
  );
}
