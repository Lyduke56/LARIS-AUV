"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Circle, MapPin, PlayCircle, RotateCw, Timer } from "lucide-react";
import { StatusTag } from "@/components/common/Status";
import { choiceButton, TransectPanel } from "@/components/dive/TransectPanel";
import { Button } from "@/components/ui/button";
import type { Mission } from "@/contracts";
import { formatDuration, fmt, perCell } from "@/lib/domain";
import { useNow } from "@/lib/hooks";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { logUsability } from "@/lib/usability";
import { cn } from "@/lib/utils";

type Check = {
  key: string;
  title: string;
  detail: React.ReactNode;
  kind: "auto" | "manual";
  ok: boolean;
  action?: React.ReactNode;
};

/** Before-the-dive checklist (Handoff 5.2, MS Figure 2.20). */
export default function PreflightPage() {
  const router = useRouter();
  const s = useLaris();
  const now = useNow(1000);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);

  const t = s.telemetry;
  const survey = s.config.survey;
  const driveCell = t ? perCell(t.drive_pack.voltage_v, survey.drivePackCells) : null;
  const logicCell = t ? perCell(t.logic_pack.voltage_v, survey.logicPackCells) : null;
  const chargedTol = survey.preDiveCellV - 0.05;
  const services = s.health?.services ?? [];
  const allUp = services.length > 0 && services.every((x) => x.up);
  const gps = s.topside?.gps;
  const manual = (key: string) => !!s.preflightChecks[key];

  const recordFix = () => {
    if (!gps) return;
    s.setLaunchFix({ lat: gps.lat, lon: gps.lon, at: gps.timestamp * 1000 });
    vehicleLink.send({ type: "set_launch_fix", launch_lat: gps.lat, launch_lon: gps.lon });
  };

  const checks: Check[] = [
    {
      key: "map",
      title: "Offline map loaded",
      kind: "auto",
      ok: !!s.topside?.map_tiles_loaded,
      detail: s.topside ? (s.topside.map_tiles_loaded ? "Map tiles are available on the laptop." : "The topside API has no MBTiles file loaded.") : "Waiting for the topside API.",
    },
    {
      key: "permits",
      title: "Partner testing notice and permits confirmed",
      kind: "manual",
      ok: manual("permits"),
      detail: "Written notice from Reef Without Borders and the site permits are on hand.",
    },
    {
      key: "drive",
      title: `Drive pack charged to ${survey.preDiveCellV.toFixed(1)} V per cell`,
      kind: "auto",
      ok: driveCell !== null && driveCell >= chargedTol,
      detail: t ? `${fmt(t.drive_pack.voltage_v, 2)} V (${fmt(driveCell, 2)} V per cell)` : "Waiting for the vehicle.",
    },
    {
      key: "logic",
      title: "Logic pack charged",
      kind: "auto",
      ok: logicCell !== null && logicCell >= chargedTol,
      detail: t ? `${fmt(t.logic_pack.voltage_v, 2)} V (${fmt(logicCell, 2)} V per cell)` : "Waiting for the vehicle.",
    },
    {
      key: "reel",
      title: "Reel controller connected",
      kind: "auto",
      ok: !!s.topside?.reel?.connected,
      detail: s.topside?.reel ? `Reel ${s.topside.reel.connected ? "connected" : "not connected"}, ${fmt(s.topside.reel.payout_m, 1)} m paid out.` : "Waiting for the reel.",
    },
    {
      key: "rigging",
      title: "Buoy, floats and tether rigged",
      kind: "manual",
      ok: manual("rigging"),
      detail: "Follower buoy and floats attached; tether runs freely from the reel.",
    },
    {
      key: "power",
      title: "LARIS powered on (switch loop plug fitted)",
      kind: "auto",
      ok: s.links.telemetry === "open" && !!t,
      detail: t ? "Telemetry is arriving." : "No telemetry yet. Fit the loop plug and wait about a minute.",
    },
    {
      key: "compass",
      title: "Compass calibrated with thrusters and batteries installed",
      kind: s.health?.compass_calibrated == null ? "manual" : "auto",
      ok: s.health?.compass_calibrated ?? manual("compass"),
      detail: s.health?.compass_calibrated == null ? "Confirm the BNO055 calibration was done after assembly." : s.health.compass_calibrated ? "Calibration offsets loaded." : "Calibrate the compass before diving.",
    },
    {
      key: "stereo",
      title: "In-water stereo calibration checked",
      kind: "manual",
      ok: manual("stereo"),
      detail: `Calibration through the dome, not in air. On file: ${s.health?.stereo_calibration_date ?? "unknown"}.`,
    },
    {
      key: "trim",
      title: "Trim verified (floats level, slightly positive)",
      kind: "manual",
      ok: manual("trim"),
      detail: "LARIS floats level and rises slowly with thrusters off.",
    },
    {
      key: "services",
      title: "All onboard services healthy",
      kind: "auto",
      ok: allUp,
      detail: (
        <ul className="mt-1 space-y-1">
          {services.length === 0 && <li>Waiting for the vehicle health report.</li>}
          {services.map((svc) => (
            <li key={svc.name} className="flex min-h-8 flex-wrap items-center gap-2">
              <span className="value text-sm text-ink">{svc.name}</span>
              {svc.up ? <span className="text-sm">running</span> : <StatusTag level="critical" word="Stopped" />}
              {!svc.up && (
                <Button variant="secondary" size="sm" onClick={() => vehicleLink.restartService(svc.name)}>
                  <RotateCw /> Restart
                </Button>
              )}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "fix",
      title: "Launch GPS fix recorded",
      kind: "auto",
      ok: s.launchFix !== null,
      detail: s.launchFix
        ? `${s.launchFix.lat.toFixed(6)}, ${s.launchFix.lon.toFixed(6)}${s.launchFix.at ? ` at ${new Date(s.launchFix.at).toLocaleTimeString()}` : ""}`
        : gps
          ? `GPS ready: ${gps.satellites} satellites. Record the fix at the launch spot.`
          : "Waiting for the USB GPS.",
      action: (
        <Button variant="secondary" disabled={!gps} onClick={recordFix}>
          <MapPin /> {s.launchFix ? "Record again" : "Record fix"}
        </Button>
      ),
    },
  ];

  const done = checks.filter((c) => c.ok).length;
  const ready = done === checks.length;
  const diveActive = s.diveId !== null;

  // Start the dive once the vehicle acknowledges start_dive.
  useEffect(() => {
    if (startingRef.current && s.lastAck?.command === "start_dive") {
      startingRef.current = false;
      if (s.lastAck.ok) {
        logUsability("ready_to_dive", `dive ${s.lastAck.dive_id}`);
        router.push("/dive");
      }
    }
  }, [s.lastAck, router]);

  const beginSetup = () => {
    s.setSetupStartedAt(Date.now());
    logUsability("setup_started");
  };

  const startDive = () => {
    const { plan, launchFix } = useLaris.getState();
    startingRef.current = true;
    setStarting(true);
    vehicleLink.send({ type: "set_mission", mission: plan.mission });
    vehicleLink.send({ type: "set_standoff", standoff_m: plan.standoffM });
    if (launchFix) vehicleLink.send({ type: "set_launch_fix", launch_lat: launchFix.lat, launch_lon: launchFix.lon });
    vehicleLink.send({ type: "start_dive" });
    setTimeout(() => setStarting(false), 4000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="screen-title">Preflight checklist</h1>
          <p className="max-w-[70ch] text-base text-ink-2">The system checks some items itself. Tick the others after you have checked them.</p>
        </div>
        {s.setupStartedAt === null ? (
          <Button size="lg" onClick={beginSetup}>
            <Timer /> Begin setup
          </Button>
        ) : (
          <div className="text-right">
            <div className="text-sm font-medium text-ink-2">Setup time</div>
            <div className="value text-[32px] leading-9">{now ? formatDuration(now - s.setupStartedAt) : "--"}</div>
          </div>
        )}
        <div className="w-56">
          <div className="mb-1 flex justify-between text-sm text-ink-2">
            <span>Ready</span>
            <span className="value text-ink">
              {done} of {checks.length}
            </span>
          </div>
          <div className="h-3 rounded-[var(--radius-tag)] border border-rule bg-well">
            <div className="h-full rounded-[var(--radius-tag)] bg-ink-2" style={{ width: `${(done / checks.length) * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="panel" aria-labelledby="checks-title">
          <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
            <h2 id="checks-title" className="panel-title">
              Checks
            </h2>
          </header>
          <ol className="divide-y divide-rule">
            {checks.map((c, i) => (
              <li key={c.key} className="flex gap-3 px-4 py-3" style={c.ok ? { boxShadow: "inset 3px 0 0 var(--status-good)" } : undefined}>
                <div className="flex w-12 shrink-0 justify-center pt-0.5">
                  {c.kind === "manual" ? (
                    <input
                      type="checkbox"
                      aria-label={c.title}
                      checked={c.ok}
                      onChange={(e) => s.setCheck(c.key, e.target.checked)}
                      className="size-7 cursor-pointer accent-[var(--signal)]"
                    />
                  ) : c.ok ? (
                    <StatusTag level="good" />
                  ) : (
                    <Circle className="size-7 text-ink-2" aria-label="Not yet" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="value text-sm text-ink-2">{i + 1}.</span>
                    <span className="text-base font-semibold text-ink">{c.title}</span>
                    <span className="text-[13px] text-ink-2">{c.kind === "auto" ? "Checked by the system" : "Check it yourself"}</span>
                  </div>
                  <div className="mt-0.5 text-base text-ink-2">{c.detail}</div>
                </div>
                {c.action && <div className="shrink-0 self-center">{c.action}</div>}
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-4">
          <section className="panel" aria-labelledby="mission-title">
            <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
              <h2 id="mission-title" className="panel-title">
                Mission and transect
              </h2>
            </header>
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Mission">
                {(
                  [
                    ["REEF_ASSESSMENT", "Reef assessment", "Coral heatmap, temperature, DO, debris"],
                    ["COTS_FLAGGING", "COTS flagging", "Count crown-of-thorns, area, outbreak check"],
                  ] as [Mission, string, string][]
                ).map(([m, name, desc]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={s.plan.mission === m}
                    onClick={() => s.setPlan({ mission: m })}
                    className={cn(choiceButton(s.plan.mission === m), "h-auto min-h-16 px-3 py-2 text-left")}
                  >
                    <div className="text-base font-semibold">{name}</div>
                    <div className="text-[13px] font-normal">{desc}</div>
                  </button>
                ))}
              </div>
              <TransectPanel compact />
            </div>
          </section>

          <section className="panel space-y-3 p-4" aria-label="Start">
            {diveActive ? (
              <>
                <p className="text-base">
                  Dive <span className="value">{s.diveId}</span> is already in progress.
                </p>
                <Button size="lg" className="w-full" onClick={() => router.push("/dive")}>
                  <PlayCircle /> Go to the Dive screen
                </Button>
              </>
            ) : (
              <>
                <p className="text-base text-ink-2">
                  {ready ? "Everything is checked. Lower LARIS into the water after starting." : `${checks.length - done} item(s) left before the dive can start.`}
                </p>
                <Button size="lg" className="w-full" disabled={!ready || starting} onClick={startDive}>
                  <PlayCircle /> {starting ? "Starting the dive" : "Start dive"}
                </Button>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
