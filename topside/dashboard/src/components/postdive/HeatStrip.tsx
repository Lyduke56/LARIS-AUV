"use client";

import { useMemo } from "react";
import type { DiveReport } from "@/contracts";
import { ProfileKey, TransectProfile, type ProfileSample } from "@/components/dive/TransectProfile";
import { BLEACH_BINS, BLEACH_RAMP, bleachBackground } from "@/lib/palette";

/**
 * The dive after the fact, drawn on the same profile strip as the live view:
 * reef depth per segment, COTS where they were counted, and the bleaching
 * heatmap in the segment cells. The table under it carries the same numbers.
 */
export function ReportProfile({ report, segmentM }: { report: DiveReport; segmentM: number }) {
  const segs = report.segments;
  const lengthM = report.dive.length_m ?? segs.at(-1)?.end_m ?? 0;

  const samples = useMemo<ProfileSample[]>(() => {
    const out: ProfileSample[] = [];
    for (const s of segs) {
      if (s.mean_reef_depth_m == null) continue;
      out.push({ along: s.start_m, reef: s.mean_reef_depth_m, depth: null });
      out.push({ along: s.end_m, reef: s.mean_reef_depth_m, depth: null });
    }
    return out;
  }, [segs]);
  const marks = useMemo(() => report.cots.map((c) => ({ along: c.along_track_m, label: "cots" as const })), [report.cots]);
  const cells = useMemo(() => segs.map((s) => ({ start: s.start_m, end: s.end_m, share: s.bleached_share })), [segs]);

  const shares = segs.filter((s) => s.bleached_share != null);
  const summary = `Profile of dive ${report.dive.id}: ${segs.length} segments over ${lengthM.toFixed(1)} m. ${report.total_cots} COTS. ${
    shares.length
      ? `Bleached share per segment: ${segs.map((s) => (s.bleached_share == null ? "no coral" : `${Math.round(s.bleached_share * 100)}%`)).join(", ")}.`
      : "No coral seen."
  }`;

  return (
    <div className="space-y-2">
      <TransectProfile mode="report" lengthM={lengthM} segmentM={segmentM} samples={samples} marks={marks} cells={cells} height={240} ariaLabel={summary} />
      <ProfileKey mode="report" />
      <HeatLegend />
    </div>
  );
}

export function HeatLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2" aria-label="Bleaching key">
      <span className="font-semibold text-ink">Bleached share</span>
      {BLEACH_RAMP.map((c, i) => (
        <span key={c} className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-6 border border-white/30" style={{ background: c }} aria-hidden />
          {BLEACH_BINS[i]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3.5 w-6 border border-white/30" style={{ background: bleachBackground(null) }} aria-hidden />
        No coral seen
      </span>
      <span>Brown is healthy coral, near white is bleached, as on the CoralWatch chart.</span>
    </div>
  );
}
