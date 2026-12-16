"use client";

import { STATUS, type StatusLevel } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";
import { StatusTag } from "./Status";

/**
 * A group of reading tiles (Position, Water, Vehicle, Survey) on one solid
 * panel, divided by 1 px lines.
 */
export function InstrumentPanel({
  title,
  aside,
  columns = 2,
  children,
  className,
}: {
  title: string;
  aside?: React.ReactNode;
  columns?: 1 | 2 | 3;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel overflow-hidden", className)} aria-label={title}>
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
        <h2 className="panel-title">{title}</h2>
        {aside}
      </header>
      <div
        className={cn(
          "-mr-px -mb-px grid",
          columns === 1 && "grid-cols-1",
          columns === 2 && "grid-cols-2",
          columns === 3 && "grid-cols-2 sm:grid-cols-3",
        )}
      >
        {children}
      </div>
    </section>
  );
}

/**
 * One reading tile: label (13 px, sentence case), value (24 px semibold,
 * tabular figures), unit (14 px). A status gives the tile a 2 px ring plus
 * the icon and word in the top right corner; while the linked alarm is new
 * the ring flashes with its banner. Old values fade to 45% and say how old.
 * Live values never tween: they change in place.
 */
export function Reading({
  label,
  value,
  unit,
  sub,
  status,
  statusWord,
  flag,
  ageMs,
  stale,
  estimated,
  className,
  children,
}: {
  label: string;
  value?: string; // omit for readings drawn by their children
  unit?: string;
  sub?: React.ReactNode;
  status?: StatusLevel;
  statusWord?: string;
  flag?: string; // failsafe flag behind this status, so the ring flashes until acknowledged
  ageMs?: number;
  stale?: boolean;
  estimated?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const isNew = useLaris((s) => (flag ? (s.telemetry?.failsafe_flags.includes(flag) ?? false) && !s.ackedFlags.includes(flag) : false));
  const ringNew = Boolean(status && isNew);
  return (
    <div className={cn("reading relative min-w-0 border-r border-b border-rule px-4 py-3", className)} data-stale={stale ? "true" : "false"}>
      {status && (
        <>
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-0", ringNew && "ring-flash")}
            style={{ boxShadow: `inset 0 0 0 2px ${STATUS[status]}` }}
          />
          {ringNew && (
            // Reduced motion: a 3 px solid ring instead of the flash.
            <span aria-hidden className="reduced-motion-only pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 3px ${STATUS[status]}` }} />
          )}
        </>
      )}
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] leading-[18px] text-ink-2">
          {label}
          {estimated && " (estimated)"}
        </span>
        {status && (
          <span className="flex items-center gap-1.5">
            {ringNew && <span className="reduced-motion-only text-[13px] leading-[18px] font-bold text-ink">New</span>}
            <StatusTag level={status} word={statusWord} />
          </span>
        )}
      </div>
      {value !== undefined && (
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="value text-2xl leading-8 font-semibold text-ink">{value}</span>
          {unit && <span className="text-sm text-ink-2">{unit}</span>}
        </div>
      )}
      {stale && ageMs != null && Number.isFinite(ageMs) && (
        <div className="text-[13px] leading-[18px] font-semibold text-ink-2">{Math.floor(ageMs / 1000)} s old</div>
      )}
      {sub && <div className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{sub}</div>}
      {children}
    </div>
  );
}
