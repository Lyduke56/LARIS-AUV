"use client";

import { useState } from "react";
import { CheckCheck, Info } from "lucide-react";
import { STATUS_META, StatusTag } from "@/components/common/Status";
import { Button } from "@/components/ui/button";
import { EVENT_TEXT, FAILSAFES, failsafeText, levelToSeverity, SEVERITY_ORDER } from "@/lib/failsafes";
import { useActiveFlags } from "@/lib/hooks";
import { STATUS } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";

type Filter = "all" | "alarm" | "warn" | "info";

/** Every event with its time, what is active now, and what each alarm means. */
export default function AlertsPage() {
  const events = useLaris((s) => s.events);
  const flags = useActiveFlags();
  const acked = useLaris((s) => s.ackedFlags);
  const acknowledgeAll = useLaris((s) => s.acknowledgeAll);
  const acknowledgeFlags = useLaris((s) => s.acknowledgeFlags);
  const [filter, setFilter] = useState<Filter>("all");

  const shown = events.filter((e) => filter === "all" || e.level === filter);
  const active = flags
    .map((f) => ({ flag: f, ...failsafeText(f) }))
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="screen-title flex-1">Alerts</h1>
        <div className="flex rounded-[var(--radius-control)] border border-rule" role="radiogroup" aria-label="Show">
          {(
            [
              ["all", "All"],
              ["alarm", "Alarms"],
              ["warn", "Warnings"],
              ["info", "Info"],
            ] as [Filter, string][]
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "h-12 px-4 text-base font-semibold transition-colors first:rounded-l-[9px] last:rounded-r-[9px]",
                filter === f ? "bg-signal text-on-signal" : "text-ink-2 hover:bg-white/5 hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button variant="secondary" onClick={() => {
          acknowledgeAll();
          acknowledgeFlags(flags);
        }}>
          <CheckCheck /> Acknowledge all
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="panel" aria-labelledby="log-title">
          <header className="flex min-h-12 items-center justify-between border-b border-rule px-4 py-2">
            <h2 id="log-title" className="panel-title">
              Event log
            </h2>
            <span className="text-sm text-ink-2">Newest first</span>
          </header>
          {shown.length === 0 && <p className="px-4 py-6 text-center text-base text-ink-2">No alerts yet.</p>}
          <ol className="divide-y divide-rule">
            {shown.map((e) => {
              const sev = levelToSeverity(e.level);
              const known = e.code in FAILSAFES ? failsafeText(e.code) : null;
              return (
                <li
                  key={e.id}
                  className="flex gap-3 px-4 py-3"
                  style={sev !== "info" ? { boxShadow: `inset 3px 0 0 ${STATUS[sev]}` } : undefined}
                >
                  <div className="w-24 shrink-0">
                    {sev === "info" ? (
                      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-2">
                        <Info className="size-3.5" /> Info
                      </span>
                    ) : (
                      <StatusTag level={sev} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className={cn("text-base text-ink", !e.acknowledged && sev !== "info" && "font-semibold")}>
                        {known?.title ?? EVENT_TEXT[e.code] ?? e.text}
                      </span>
                      {e.ends_dive && <span className="text-sm font-semibold text-ink">Dive ended.</span>}
                      <span className="value ml-auto text-sm text-ink-2">{new Date(e.receivedAt).toLocaleTimeString()}</span>
                    </div>
                    {known && <p className="mt-0.5 max-w-[70ch] text-base text-ink-2">{known.what}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="space-y-4">
          <section className="panel" aria-labelledby="active-title">
            <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
              <h2 id="active-title" className="panel-title">
                Active now
              </h2>
            </header>
            {active.length === 0 ? (
              <p className="px-4 py-3 text-base text-ink-2">No safety conditions are active.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {active.map((f) => (
                  <li key={f.flag} className="flex items-start gap-3 px-4 py-3">
                    <div className="w-24 shrink-0">
                      {f.severity === "info" ? <span className="text-[13px] font-semibold text-ink-2">Info</span> : <StatusTag level={f.severity} />}
                    </div>
                    <div className="min-w-0 flex-1 text-base">
                      <div className="font-semibold text-ink">{f.title}</div>
                      <div className="text-sm text-ink-2">{acked.includes(f.flag) ? "Acknowledged" : "Not acknowledged"}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel" aria-labelledby="ref-title">
            <header className="border-b border-rule px-4 py-2">
              <h2 id="ref-title" className="panel-title">
                What each alarm means
              </h2>
              <p className="caption">Every safety action runs on the vehicle itself, even if the laptop or the tether fails.</p>
            </header>
            <dl className="divide-y divide-rule">
              {Object.entries(FAILSAFES).map(([code, f]) => {
                const M = f.severity === "info" ? null : STATUS_META[f.severity];
                return (
                  <div key={code} className="px-4 py-2">
                    <dt className="flex items-center gap-2 text-base font-semibold text-ink">
                      {f.title}
                      <span className="text-[13px] font-normal text-ink-2">{M ? M.word : "Info"}</span>
                    </dt>
                    <dd className="text-base text-ink-2">{f.what}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
