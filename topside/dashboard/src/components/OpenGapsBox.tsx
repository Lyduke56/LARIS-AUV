import { openGaps } from "@/lib/openGaps";

/**
 * Contract gaps that still need a team decision (Home screen). A normal panel
 * with a cyan outline: a to-do list for the team, not an alarm, so it uses no
 * status color.
 */
export function OpenGapsBox() {
  if (openGaps.length === 0) return null;

  return (
    <section aria-labelledby="open-gaps-title" className="panel !border-signal/45">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
        <h2 id="open-gaps-title" className="panel-title">
          Contract gaps ({openGaps.length})
        </h2>
        <span className="text-sm text-ink-2">Awaiting a team decision</span>
      </header>

      <ol className="divide-y divide-rule">
        {openGaps.map((gap, i) => (
          <li key={gap.title} className="grid gap-x-6 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <p className="text-base font-semibold text-ink">
                <span className="value">{i + 1}.</span> {gap.title}
              </p>
              <p className="mt-0.5 max-w-[70ch] text-base text-ink-2">{gap.issue}</p>
            </div>
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1 text-sm">
              <dt className="text-ink-2">Handoff</dt>
              <dd className="text-ink">Section {gap.section}</dd>
              <dt className="text-ink-2">Affects</dt>
              <dd className="text-ink">{gap.affects}</dd>
              <dt className="text-ink-2">Proposed</dt>
              <dd className="text-ink">{gap.proposedFix}</dd>
            </dl>
          </li>
        ))}
      </ol>

      <p className="caption border-t border-rule px-4 py-2">
        The proposed fixes are already in contracts/laris_contracts, marked PROPOSED, so the dashboard can run. Remove an item from src/lib/openGaps.ts once the team confirms
        or changes it.
      </p>
    </section>
  );
}
