"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { STATUS_META } from "@/components/common/Status";
import { failsafeText, minutesLeft, SEVERITY_ORDER, type BannerContext } from "@/lib/failsafes";
import { perCell } from "@/lib/domain";
import { useActiveFlags, useTelemetryAge } from "@/lib/hooks";
import { ON_STATUS, STATUS, type StatusLevel } from "@/lib/palette";
import { useLaris } from "@/lib/store";

type Shown = { flag: string; level: StatusLevel; body: React.ReactNode };

/**
 * Failsafe banners under the header on every page, most severe first
 * (THEME.md 4 and 10.4). A new alarm's icon block flashes at 1 Hz until it is
 * acknowledged, then holds steady while the condition lasts. A cleared banner
 * slides up out of the stack; its event stays in the Alerts list.
 */
export function FailsafeBanner() {
  const flags = useActiveFlags();
  const acked = useLaris((s) => s.ackedFlags);
  const acknowledge = useLaris((s) => s.acknowledgeFlags);
  const t = useLaris((s) => s.telemetry);
  const survey = useLaris((s) => s.config.survey);
  const history = useLaris((s) => s.packHistory);
  const startHumidity = useLaris((s) => s.diveStartHumidity);
  const at = useLaris((s) => s.telemetryAt);
  const { age, stale } = useTelemetryAge();

  const ctx: BannerContext = {
    t,
    drivePerCell: t ? perCell(t.drive_pack.voltage_v, survey.drivePackCells) : null,
    logicPerCell: t ? perCell(t.logic_pack.voltage_v, survey.logicPackCells) : null,
    minutesLeft: minutesLeft(history),
    humidityRise: t?.internal_humidity_pct != null && startHumidity != null ? t.internal_humidity_pct - startHumidity : null,
  };

  const items: Shown[] = flags
    .map((f) => ({ flag: f, ...failsafeText(f) }))
    .filter((f) => f.severity !== "info")
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity))
    .map((f) => ({ flag: f.flag, level: f.severity as StatusLevel, body: f.banner(ctx) }));

  // Keep cleared banners for one 200 ms slide before they leave the DOM.
  const [memo, setMemo] = useState<{ keys: string; items: Shown[]; leaving: Shown[] }>({ keys: "", items: [], leaving: [] });
  const keys = items.map((i) => i.flag).join("|");
  if (memo.keys !== keys) {
    const gone = memo.items.filter((p) => !items.some((i) => i.flag === p.flag));
    setMemo({ keys, items, leaving: [...memo.leaving.filter((l) => !items.some((i) => i.flag === l.flag)), ...gone] });
  }
  useEffect(() => {
    if (memo.leaving.length === 0) return;
    const id = setTimeout(() => setMemo((m) => ({ ...m, leaving: [] })), 220);
    return () => clearTimeout(id);
  }, [memo.leaving]);

  const showStale = stale && at > 0;
  if (items.length === 0 && !showStale && memo.leaving.length === 0) return null;

  return (
    <div className="relative overflow-hidden" role="alert">
      {showStale && (
        <Banner level="warning" flashing={false} icon={WifiOff}>
          No data from LARIS for {Math.floor(age / 1000)} s. Readings show the last values.
        </Banner>
      )}
      {items.map((f) => {
        const isAcked = acked.includes(f.flag);
        return (
          <Banner key={f.flag} level={f.level} flashing={!isAcked} onAcknowledge={isAcked ? undefined : () => acknowledge([f.flag])}>
            {f.body}
          </Banner>
        );
      })}
      {memo.leaving.map((f) => (
        <div key={`leave-${f.flag}`} className="banner-leave pointer-events-none" aria-hidden>
          <Banner level={f.level} flashing={false}>
            {f.body}
          </Banner>
        </div>
      ))}
    </div>
  );
}

function Banner({
  level,
  flashing,
  icon,
  onAcknowledge,
  children,
}: {
  level: StatusLevel;
  flashing: boolean;
  icon?: typeof WifiOff;
  onAcknowledge?: () => void;
  children: React.ReactNode;
}) {
  const M = STATUS_META[level];
  const Icon = icon ?? M.icon;
  const bg = STATUS[level];
  const ink = ON_STATUS[level];
  return (
    <div className="flex min-h-14 items-stretch border-t first:border-t-0" style={{ background: bg, color: ink, borderColor: `${ink}33` }}>
      <div
        className={flashing ? "alarm-flash relative flex w-28 shrink-0 items-center justify-center gap-1.5" : "relative flex w-28 shrink-0 items-center justify-center gap-1.5"}
        style={
          {
            "--flash-on": bg,
            "--flash-on-ink": ink,
            "--flash-off": ink,
            "--flash-off-ink": bg,
            borderRight: `1px solid ${ink}55`,
          } as React.CSSProperties
        }
      >
        <Icon className="size-6" aria-hidden />
        <span className="text-base font-semibold">{M.word}</span>
        {flashing && (
          // Reduced motion: no flash; a 3 px solid ring marks the alarm as new.
          <span aria-hidden className="reduced-motion-only pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 3px ${ink}` }} />
        )}
      </div>
      <p className="flex flex-1 items-center gap-2 px-4 py-2 text-base">
        {flashing && <span className="reduced-motion-only font-bold">New.</span>}
        <span>{children}</span>
      </p>
      {onAcknowledge && (
        <div className="flex items-center pr-2">
          <button
            type="button"
            onClick={onAcknowledge}
            className="h-11 rounded-[var(--radius-control)] border-2 px-4 text-base font-semibold transition-colors hover:bg-black/10"
            style={{ borderColor: ink, color: ink, background: "transparent" }}
          >
            Acknowledge
          </button>
        </div>
      )}
    </div>
  );
}
