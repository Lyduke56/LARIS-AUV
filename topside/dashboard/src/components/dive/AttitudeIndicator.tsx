import { fmt } from "@/lib/domain";

/**
 * Small pitch and roll indicator: a fixed level line and a vehicle bar that
 * tilts with roll and moves with pitch, with the numbers beside it.
 * Pitch is nose-down positive (MS Eq. 1.17), so nose-down moves the bar down.
 */
export function AttitudeIndicator({ roll, pitch }: { roll: number | null; pitch: number | null }) {
  const r = roll ?? 0;
  const p = Math.max(-30, Math.min(30, pitch ?? 0));
  const y = 24 + p * 0.6; // 0.6 px per degree
  return (
    <div className="mt-1 flex items-center gap-3">
      <svg width="72" height="48" viewBox="0 0 72 48" aria-hidden className="shrink-0">
        <rect x="0.5" y="0.5" width="71" height="47" rx="3" fill="var(--well)" stroke="var(--rule)" />
        <line x1="4" x2="68" y1="24" y2="24" stroke="var(--ink-2)" strokeWidth="1" strokeDasharray="3 3" />
        {roll !== null && (
          <g transform={`rotate(${r} 36 ${y})`}>
            <line x1="14" x2="58" y1={y} y2={y} stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="36" cy={y} r="3" fill="var(--ink)" />
          </g>
        )}
      </svg>
      <dl className="value grid grid-cols-[auto_auto] gap-x-2 text-sm leading-5">
        <dt className="font-sans text-ink-2">Pitch</dt>
        <dd className="text-ink">{fmt(pitch, 1)} deg</dd>
        <dt className="font-sans text-ink-2">Roll</dt>
        <dd className="text-ink">{fmt(roll, 1)} deg</dd>
      </dl>
    </div>
  );
}
