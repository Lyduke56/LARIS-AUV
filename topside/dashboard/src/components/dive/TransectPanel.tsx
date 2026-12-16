"use client";

import { Compass } from "lucide-react";
import { compassPoint, wrapHeading } from "@/lib/domain";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";

export const numberInput =
  "value h-12 w-full rounded-[var(--radius-control)] border border-input bg-sidebar px-3 text-lg text-ink outline-none focus-visible:border-signal";

export const choiceButton = (selected: boolean) =>
  cn(
    "h-12 rounded-[var(--radius-control)] border text-base font-semibold transition-colors",
    selected ? "border-signal bg-signal text-on-signal" : "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08]",
  );

/** Transect length and heading, and the commanded standoff (1.10, 1.30, 1.50, 2.00 m). */
export function TransectPanel({ compact = false }: { compact?: boolean }) {
  const plan = useLaris((s) => s.plan);
  const setPlan = useLaris((s) => s.setPlan);
  const heading = useLaris((s) => s.telemetry?.heading_deg);
  const commanded = useLaris((s) => s.telemetry?.commanded_standoff_m);
  const survey = useLaris((s) => s.config.survey);
  const diveId = useLaris((s) => s.diveId);

  const setStandoff = (m: number) => {
    setPlan({ standoffM: m });
    if (diveId !== null) vehicleLink.send({ type: "set_standoff", standoff_m: m });
  };

  const body = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-sm font-medium text-ink-2">Length, m (max {survey.maxTransectLengthM})</span>
          <input
            type="number"
            min={1}
            max={survey.maxTransectLengthM}
            step={1}
            value={plan.transectLengthM}
            onChange={(e) => setPlan({ transectLengthM: Math.min(survey.maxTransectLengthM, Math.max(1, Number(e.target.value) || 1)) })}
            className={numberInput}
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium text-ink-2">Heading, deg ({compassPoint(plan.transectHeadingDeg)})</span>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              max={359}
              step={1}
              value={plan.transectHeadingDeg}
              onChange={(e) => setPlan({ transectHeadingDeg: Math.round(wrapHeading(Number(e.target.value) || 0)) })}
              className={numberInput}
            />
            <button
              type="button"
              disabled={heading == null}
              onClick={() => heading != null && setPlan({ transectHeadingDeg: Math.round(heading) % 360 })}
              className="flex h-12 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-white/20 bg-white/[0.04] px-3 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] disabled:opacity-45"
              title="Use the vehicle's current heading"
            >
              <Compass className="size-4" /> Current
            </button>
          </div>
        </label>
      </div>
      <div className="space-y-1">
        <span className="text-sm font-medium text-ink-2">
          Height above the reef (standoff)
          {commanded != null && (
            <>
              . Vehicle set to <span className="value text-ink">{commanded.toFixed(2)}</span> m
            </>
          )}
        </span>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Standoff">
          {survey.standoffOptionsM.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={Math.abs(plan.standoffM - m) < 0.001}
              onClick={() => setStandoff(m)}
              className={cn(choiceButton(Math.abs(plan.standoffM - m) < 0.001), "value")}
            >
              {m.toFixed(2)} m
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  if (compact) return body;
  return (
    <section className="panel" aria-labelledby="plan-title">
      <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
        <h2 id="plan-title" className="panel-title">
          Transect plan
        </h2>
      </header>
      <div className="p-4">{body}</div>
    </section>
  );
}
