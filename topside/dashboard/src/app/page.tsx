"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ClipboardCheck, Navigation } from "lucide-react";
import { LarisMark } from "@/components/shell/LarisMark";
import { OpenGapsBox } from "@/components/OpenGapsBox";
import { InstrumentPanel, Reading } from "@/components/common/Reading";
import { buttonVariants } from "@/components/ui/button";
import type { DiveSummary } from "@/contracts";
import { fmt, modeName, perCell } from "@/lib/domain";
import { useTelemetryAge } from "@/lib/hooks";
import { postDiveApi } from "@/lib/postdive";
import { useLaris } from "@/lib/store";

export default function Home() {
  const cfg = useLaris((s) => s.config);
  const configLoaded = useLaris((s) => s.configLoaded);
  const t = useLaris((s) => s.telemetry);
  const diveId = useLaris((s) => s.diveId);
  const links = useLaris((s) => s.links);
  const health = useLaris((s) => s.health);
  const { age, stale } = useTelemetryAge();
  const api = useMemo(() => postDiveApi(cfg), [cfg]);
  const [dives, setDives] = useState<DiveSummary[]>([]);

  useEffect(() => {
    if (!configLoaded) return;
    let cancelled = false;
    api
      .listDives()
      .then((d) => !cancelled && setDives(d.slice(0, 4)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api, configLoaded]);

  const connected = links.telemetry === "open" && !stale && !!t;
  const servicesUp = health?.services.every((s) => s.up);
  const q = { stale: stale && !!t, ageMs: age };

  const next =
    diveId !== null
      ? { href: "/dive", label: `Go to dive ${diveId}`, text: "A dive is in progress.", icon: Navigation }
      : { href: "/preflight", label: "Begin preflight", text: "Run the checklist before lowering LARIS into the water.", icon: ClipboardCheck };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <section className="flex flex-wrap items-center gap-4 py-2">
        <LarisMark size={56} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="screen-title">LARIS topside</h1>
          <p className="max-w-[70ch] text-base text-ink-2">Coral reef assessment and COTS outbreak detection. Works fully offline on the boat.</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-sm text-ink-2">{next.text}</span>
          <Link href={next.href} className={buttonVariants({ size: "lg" })}>
            <next.icon /> {next.label} <ArrowRight />
          </Link>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <InstrumentPanel title="Vehicle" columns={1}>
          <Reading
            label="Link"
            value={connected ? "Connected" : "Not connected"}
            sub={`Mode ${modeName(t?.mode)}. Depth ${fmt(t?.depth_m, 1)} m`}
            status={connected ? undefined : "warning"}
            statusWord="No link"
          />
          <Reading label="Onboard services" value={health ? (servicesUp ? "All running" : "Some stopped") : "--"} status={health && !servicesUp ? "serious" : undefined} />
        </InstrumentPanel>

        <InstrumentPanel title="Batteries" columns={1}>
          <Reading
            label={`Drive pack ${cfg.survey.drivePackCells}S`}
            value={fmt(t?.drive_pack.voltage_v, 1)}
            unit="V"
            sub={`${fmt(t ? perCell(t.drive_pack.voltage_v, cfg.survey.drivePackCells) : null, 2)} V per cell. Charge to ${cfg.survey.preDiveCellV.toFixed(1)} V per cell before a dive`}
            {...q}
          />
          <Reading
            label={`Logic pack ${cfg.survey.logicPackCells}S`}
            value={fmt(t?.logic_pack.voltage_v, 1)}
            unit="V"
            sub={`${fmt(t ? perCell(t.logic_pack.voltage_v, cfg.survey.logicPackCells) : null, 2)} V per cell`}
            {...q}
          />
        </InstrumentPanel>

        <section className="panel" aria-labelledby="recent-title">
          <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
            <h2 id="recent-title" className="panel-title">
              Recent dives
            </h2>
          </header>
          {dives.length === 0 ? (
            <p className="px-4 py-3 text-base text-ink-2">No dives yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {dives.map((d) => (
                <li key={d.id} className="flex min-h-12 items-center justify-between gap-2 px-4">
                  <span className="text-base">
                    Dive <span className="value font-semibold">{d.id}</span>{" "}
                    <span className="value text-sm text-ink-2">{new Date(d.started_at * 1000).toLocaleDateString()}</span>
                  </span>
                  {d.analysed ? (
                    <Link href={`/postdive/view?id=${d.id}`} className="flex h-12 items-center font-semibold text-signal hover:underline">
                      Report
                    </Link>
                  ) : (
                    <Link href="/postdive" className="flex h-12 items-center text-ink-2 hover:text-ink hover:underline">
                      {d.downloaded ? "Analyse" : "Download"}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <OpenGapsBox />
    </div>
  );
}
