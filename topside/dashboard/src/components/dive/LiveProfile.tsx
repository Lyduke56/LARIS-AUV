"use client";

import { useMemo } from "react";
import { fmt } from "@/lib/domain";
import { useLaris } from "@/lib/store";
import { ProfileKey, TransectProfile, type ProfileCell } from "./TransectProfile";

/** The main view of the Dive screen: the live side view along the tape. */
export function LiveProfile() {
  const plan = useLaris((s) => s.plan);
  const segmentM = useLaris((s) => s.config.survey.segmentLengthM);
  const samples = useLaris((s) => s.profile);
  const marksMap = useLaris((s) => s.marks);
  const t = useLaris((s) => s.telemetry);
  const diveId = useLaris((s) => s.diveId);

  const along = t?.along_track_m ?? 0;
  const lengthM = plan.transectLengthM;
  const marks = useMemo(() => Object.values(marksMap), [marksMap]);
  const cells = useMemo<ProfileCell[]>(() => {
    const out: ProfileCell[] = [];
    for (let s = 0; s < lengthM - 1e-6; s += segmentM) {
      const end = Math.min(lengthM, s + segmentM);
      out.push({ start: s, end, passed: diveId === null ? 0 : Math.max(0, Math.min(1, (along - s) / (end - s))) });
    }
    return out;
  }, [lengthM, segmentM, along, diveId]);

  // The band turns serious when LARIS is inside it: the vehicle's own
  // standoff_floor flag, or a measured standoff clearly below 1.10 m.
  const inFloor = !!t && (t.failsafe_flags.includes("standoff_floor") || (t.standoff_m != null && t.standoff_m < 1.07));
  const vehicle = diveId !== null && t ? { along, depth: t.depth_m } : null;
  const cots = marks.filter((m) => m.label === "cots").length;

  return (
    <section className="panel" aria-labelledby="profile-title">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-2">
        <h2 id="profile-title" className="panel-title">
          Transect profile
        </h2>
        <span className="text-sm text-ink-2">
          Along the tape (estimated){" "}
          <span className="value text-base text-ink">
            {fmt(diveId === null ? null : along, 1)} of {lengthM} m
          </span>
        </span>
      </header>
      <div className="px-4 pt-3 pb-2">
        <TransectProfile
          mode="live"
          lengthM={lengthM}
          segmentM={segmentM}
          samples={samples}
          vehicle={vehicle}
          lookAheadM={t?.standoff_m ?? t?.commanded_standoff_m ?? 1.1}
          floorWarning={inFloor}
          marks={marks}
          cells={cells}
          height={300}
          ariaLabel={
            diveId === null
              ? "Transect profile. No dive in progress."
              : `Transect profile. LARIS is ${fmt(along, 1)} m along a ${lengthM} m tape at ${fmt(t?.depth_m, 1)} m depth, ${fmt(t?.standoff_m, 2)} m above the reef. ${cots} COTS and ${marks.length - cots} other detections so far.`
          }
        />
      </div>
      <div className="border-t border-rule px-4 py-2">
        <ProfileKey mode="live" />
      </div>
    </section>
  );
}
