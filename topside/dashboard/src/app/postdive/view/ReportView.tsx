"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, FileDown, ImageDown } from "lucide-react";
import { SegmentMap } from "@/components/map";
import { HeatLegend, ReportProfile } from "@/components/postdive/HeatStrip";
import { OutbreakCard } from "@/components/postdive/OutbreakCard";
import { SegmentTable } from "@/components/postdive/SegmentTable";
import { Button, buttonVariants } from "@/components/ui/button";
import type { CombinedOutbreak, DiveReport } from "@/contracts";
import { fmt } from "@/lib/domain";
import { renderMapImage } from "@/lib/mapImage";
import { downloadText, postDiveApi } from "@/lib/postdive";
import { reportCsv } from "@/lib/report";
import { useLaris } from "@/lib/store";
import { logUsability } from "@/lib/usability";

export function ReportView() {
  const id = Number(useSearchParams().get("id"));
  const cfg = useLaris((s) => s.config);
  const configLoaded = useLaris((s) => s.configLoaded);
  const api = useMemo(() => postDiveApi(cfg), [cfg]);
  const [report, setReport] = useState<DiveReport | null | undefined>(undefined);
  const [combined, setCombined] = useState<CombinedOutbreak | null>(null);

  useEffect(() => {
    if (!configLoaded || !id) return;
    let cancelled = false;
    Promise.all([api.report(id), api.combined().catch(() => null)]).then(([r, c]) => {
      if (cancelled) return;
      setReport(r);
      setCombined(c);
    });
    return () => {
      cancelled = true;
    };
  }, [api, id, configLoaded]);

  if (report === undefined)
    return (
      <div className="mx-auto max-w-6xl p-4">
        <div className="panel p-6 text-base text-ink-2">Loading the report.</div>
      </div>
    );
  if (report === null)
    return (
      <div className="mx-auto max-w-6xl p-4">
        <div className="panel p-6 text-base">
          No report for dive {id || "?"}. Download and analyse it first on the{" "}
          <Link href="/postdive" className="font-semibold text-signal underline">
            Post-dive
          </Link>{" "}
          screen.
        </div>
      </div>
    );

  const exportCsv = () => {
    downloadText(`laris_dive_${report.dive.id}_report.csv`, reportCsv(report, combined));
    logUsability("task_done", "report_csv_exported");
  };
  const exportImage = () => {
    const serverUrl = api.mapImageUrl(report.dive.id);
    const a = document.createElement("a");
    a.href = serverUrl ?? renderMapImage(report);
    a.download = `laris_dive_${report.dive.id}_map.png`;
    a.click();
    logUsability("task_done", "report_map_exported");
  };

  const coralSeen = report.segments.reduce((a, s) => a + s.healthy_count + s.bleached_count, 0);
  const bleached = report.segments.reduce((a, s) => a + s.bleached_count, 0);
  const debris = report.segments.reduce((a, s) => a + s.debris_count, 0);
  const runoff = report.segments.filter((s) => s.runoff_flag).length;
  const temps = report.segments.map((s) => s.mean_temp_c).filter((v): v is number => v != null);
  const dos = report.segments.map((s) => s.mean_do_mg_l).filter((v): v is number => v != null);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/postdive" className={buttonVariants({ variant: "secondary", size: "icon" })} aria-label="Back to the dive list">
          <ArrowLeft />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="screen-title">
            Dive <span className="value">{report.dive.id}</span> report
          </h1>
          <p className="text-base text-ink-2">
            {new Date(report.dive.started_at * 1000).toLocaleString()}. {report.dive.mission === "COTS_FLAGGING" ? "COTS flagging" : "Reef assessment"}.{" "}
            {fmt(report.dive.length_m, 1)} m transect. Positions are estimated.
          </p>
        </div>
        <Button variant="secondary" onClick={exportImage}>
          <ImageDown /> Map image
        </Button>
        <Button onClick={exportCsv}>
          <FileDown /> Export CSV
        </Button>
      </div>

      <section className="panel overflow-hidden" aria-label="Summary">
        <div className="-mr-px -mb-px grid grid-cols-2 lg:grid-cols-4">
          <Stat label="COTS counted" value={String(report.total_cots)} sub={report.sahi_added > 0 ? `${report.sahi_added} added by the SAHI recheck` : "All seen live"} />
          <Stat label="Area surveyed (estimated)" value={fmt(report.area_m2, 0)} unit="m2" sub={`Density ${fmt(report.density_per_ha, 0)} per ha over this area only`} />
          <Stat label="Coral bleached" value={coralSeen ? String(Math.round((bleached / coralSeen) * 100)) : "--"} unit="%" sub={`${bleached} of ${coralSeen} coral detections`} />
          <Stat label="Debris" value={String(debris)} sub={`${runoff} segment${runoff === 1 ? "" : "s"} with a runoff flag`} />
        </div>
      </section>

      <section className="panel" aria-labelledby="profile-title">
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
          <h2 id="profile-title" className="panel-title">
            Coral status along the transect
          </h2>
          <span className="text-sm text-ink-2">
            {report.segments.length} segments of {report.segment_length_m} m. Water <span className="value text-ink">{fmt(avg(temps), 1)}</span> degC, DO{" "}
            <span className="value text-ink">{fmt(avg(dos), 1)}</span> mg/L on average
          </span>
        </header>
        <div className="p-4">
          <ReportProfile report={report} segmentM={report.segment_length_m} />
        </div>
        <div className="border-t border-rule">
          <SegmentTable segments={report.segments} />
        </div>
      </section>

      <section className="panel" aria-labelledby="map-title">
        <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
          <h2 id="map-title" className="panel-title">
            Heatmap on the chart <span className="text-base font-normal text-ink-2">(estimated positions)</span>
          </h2>
        </header>
        <div className="space-y-2 p-4">
          <SegmentMap report={report} />
          <HeatLegend />
        </div>
      </section>

      <OutbreakCard c={combined} />
    </div>
  );
}

function Stat({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub: string }) {
  return (
    <div className="border-r border-b border-rule px-4 py-3">
      <div className="text-sm font-medium text-ink-2">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="value text-[32px] leading-9 text-ink">{value}</span>
        {unit && <span className="text-base text-ink-2">{unit}</span>}
      </div>
      <div className="mt-0.5 text-[13px] text-ink-2">{sub}</div>
    </div>
  );
}
