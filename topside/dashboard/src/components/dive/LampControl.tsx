"use client";

import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";
import { choiceButton } from "./TransectPanel";

const LEVELS = [0, 30, 60, 100];

/**
 * Lamp brightness follows camera exposure (Automatic) unless the operator
 * picks a level. Large buttons instead of a slider: wet fingers, moving deck.
 */
export function LampControl() {
  const override = useLaris((s) => s.lampOverride);
  const setOverride = useLaris((s) => s.setLampOverride);
  const lamp = useLaris((s) => s.telemetry?.lamp_pct);

  const send = (v: number | null) => {
    setOverride(v);
    vehicleLink.send({ type: "lamp_override", lamp_pct: v });
  };
  const nudge = (d: number) => send(Math.max(0, Math.min(100, (override ?? Math.round(lamp ?? 60)) + d)));

  return (
    <section className="panel" aria-labelledby="lamp-title">
      <header className="flex min-h-12 items-center justify-between border-b border-rule px-4 py-2">
        <h2 id="lamp-title" className="panel-title">
          Lamps
        </h2>
        <span className="text-sm text-ink-2">
          Now <span className="value text-base text-ink">{lamp == null ? "--" : Math.round(lamp)}</span> %
        </span>
      </header>
      <div className="space-y-2 p-4">
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Lamp level">
          <button type="button" role="radio" aria-checked={override === null} onClick={() => send(null)} className={cn(choiceButton(override === null), "col-span-1 text-sm")}>
            Auto
          </button>
          {LEVELS.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={override === v} onClick={() => send(v)} className={cn(choiceButton(override === v), "text-sm")}>
              {v === 0 ? "Off" : `${v}%`}
            </button>
          ))}
        </div>
        {override !== null && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => nudge(-10)} className={choiceButton(false)}>
              Dimmer 10%
            </button>
            <button type="button" onClick={() => nudge(10)} className={choiceButton(false)}>
              Brighter 10%
            </button>
          </div>
        )}
        <p className="caption">Lamps stay off above water so they do not overheat, and turn off on every dive-ending alarm.</p>
      </div>
    </section>
  );
}
