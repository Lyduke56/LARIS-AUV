"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openGaps } from "@/lib/openGaps";
import { modeName } from "@/lib/domain";
import { useTelemetryAge } from "@/lib/hooks";
import { useBackdropState } from "@/lib/motion";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Bubbles } from "./Bubbles";
import { CalmSwitch } from "./CalmSwitch";
import { Caustics } from "./Caustics";
import { FailsafeBanner } from "./FailsafeBanner";
import { LarisMark } from "./LarisMark";
import { ReefScene } from "./ReefScene";
import { StatusDot } from "./StatusDot";
import { SurfaceLine } from "./SurfaceLine";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/preflight", label: "Preflight" },
  { href: "/dive", label: "Dive" },
  { href: "/alerts", label: "Alerts" },
  { href: "/postdive", label: "Post-dive" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const source = useLaris((s) => s.config.source);
  const configLoaded = useLaris((s) => s.configLoaded);
  const links = useLaris((s) => s.links);
  const mode = useLaris((s) => s.telemetry?.mode);
  const diveId = useLaris((s) => s.diveId);
  const unread = useLaris((s) => s.events.filter((e) => !e.acknowledged && e.level !== "info").length);
  const { stale } = useTelemetryAge();
  const backdrop = useBackdropState();
  const simulated = configLoaded && source === "mock";

  return (
    <div className="relative flex min-h-dvh flex-col">
      <ReefScene state={backdrop} />
      <Caustics state={backdrop} />
      <Bubbles state={backdrop} />

      <header className="sticky top-0 z-40 bg-deep">
        {simulated && (
          <div className="border-b border-rule px-4 py-1 text-[13px] font-semibold text-ink-2">Simulated data. Not from the vehicle.</div>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-1.5">
          <Link href="/" className="flex h-11 items-center gap-2.5" aria-label="LARIS home">
            <LarisMark size={36} />
            <span className="text-lg font-semibold tracking-wide text-cyan-100">LARIS</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-1" aria-label="Main">
            {NAV.map(({ href, label }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-[var(--radius-control)] border px-3.5 text-[15px] transition-colors",
                    active
                      ? "border-signal/50 bg-signal/15 font-semibold text-cyan-100"
                      : "border-transparent text-ink-2 hover:bg-white/5 hover:text-ink",
                  )}
                >
                  {label}
                  {href === "/alerts" && unread > 0 && (
                    <span className="value rounded-full bg-status-critical px-2 text-[12px] leading-5 font-semibold text-on-critical" aria-label={`${unread} unread`}>
                      {unread}
                    </span>
                  )}
                  {href === "/" && openGaps.length > 0 && (
                    <span className="value rounded-full border border-rule px-2 text-[12px] leading-5 text-ink-2" title="Contract gaps">
                      {openGaps.length}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-3" aria-label="Links">
              <StatusDot label="Vehicle" state={links.telemetry === "open" && stale ? "stale" : links.telemetry} />
              <StatusDot label="Control" state={links.control} />
              <StatusDot label="Topside" state={links.topside} />
            </div>
            <span className="text-[13px] text-ink-2">
              Mode <span className="font-semibold text-ink">{modeName(mode)}</span>
              {diveId !== null && (
                <span className="ml-3">
                  Dive <span className="value font-semibold text-ink">{diveId}</span>
                </span>
              )}
            </span>
            <CalmSwitch />
          </div>
        </div>
        <FailsafeBanner />
        <SurfaceLine state={backdrop} />
      </header>
      <main className="relative z-10 flex-1">{children}</main>
    </div>
  );
}
