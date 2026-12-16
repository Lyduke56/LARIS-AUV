import { Flag } from "lucide-react";
import { InfoTag } from "@/components/common/Status";
import type { CombinedOutbreak } from "@/contracts";
import { fmt } from "@/lib/domain";

/**
 * Outbreak decision across all analysed dives (Handoff 6.6 step 8, MS 2.6.3.7).
 * This is survey data, not vehicle status, so it never uses a status color.
 */
export function OutbreakCard({ c }: { c: CombinedOutbreak | null }) {
  if (!c)
    return (
      <section className="panel p-4 text-base text-ink-2" aria-label="COTS outbreak check">
        Loading the outbreak check.
      </section>
    );
  const progress = Math.min(1, c.combined_area_m2 / c.min_area_m2);
  const title = {
    insufficient_area: "Not enough area yet",
    below_threshold: "Below the outbreak threshold",
    flag: "Outbreak flag: divers should check this area",
  }[c.status];
  const aboveUpper = c.density_per_ha != null && c.density_per_ha >= c.upper_per_ha;

  return (
    <section className="panel overflow-hidden" aria-labelledby="outbreak-title">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
        <h2 id="outbreak-title" className="panel-title">
          COTS outbreak check, all dives at this site
        </h2>
        {c.status === "flag" && (
          <InfoTag>
            <Flag className="size-3.5" aria-hidden /> Outbreak flag
          </InfoTag>
        )}
      </header>
      <div className="flex flex-wrap items-start gap-6 p-4">
        <div className="min-w-0 flex-1">
          <div className="text-xl font-semibold text-ink">{title}</div>
          <p className="mt-1 max-w-[70ch] text-base text-ink-2">
            {c.status === "insufficient_area" &&
              `The flag needs at least ${c.min_area_m2.toLocaleString()} m2 (0.1 ha) surveyed in total. Run more passes before judging density.`}
            {c.status === "below_threshold" && `Density is under ${c.threshold_per_ha} COTS per hectare over the surveyed area.`}
            {c.status === "flag" &&
              `Density is at or above ${c.threshold_per_ha} COTS per hectare${aboveUpper ? `, and above the upper bound of ${c.upper_per_ha}` : ""}. This prompts diver confirmation; it is not a confirmed outbreak.`}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-x-8 text-right">
          <div>
            <dt className="text-sm font-medium text-ink-2">COTS</dt>
            <dd className="value text-[32px] leading-9 text-ink">{c.total_cots}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-2">Area</dt>
            <dd className="value text-[32px] leading-9 text-ink">
              {fmt(c.combined_area_m2, 0)} <span className="font-sans text-base text-ink-2">m2</span>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-2">Density</dt>
            <dd className="value text-[32px] leading-9 text-ink">
              {fmt(c.density_per_ha, 0)} <span className="font-sans text-base text-ink-2">per ha</span>
            </dd>
          </div>
        </dl>
      </div>
      <div className="px-4 pb-4">
        <div className="mb-1 flex justify-between text-[13px] text-ink-2">
          <span>
            Area toward 0.1 ha, from {c.dives.length} analysed dive{c.dives.length === 1 ? "" : "s"}
          </span>
          <span className="value">{Math.round(progress * 100)}%</span>
        </div>
        <div className="h-3 rounded-[var(--radius-tag)] border border-rule bg-well">
          <div className="h-full rounded-[var(--radius-tag)] bg-ink-2" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </section>
  );
}
