"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Anchor, Route } from "lucide-react";
import { HoldButton } from "@/components/common/HoldButton";
import { modeName } from "@/lib/domain";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { STATUS } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { TOKENS } from "@/lib/theme";
import { logUsability } from "@/lib/usability";
import { cn } from "@/lib/utils";

export function startTransect() {
  const { plan } = useLaris.getState();
  vehicleLink.send({
    type: "start_transect",
    transect_length_m: plan.transectLengthM,
    transect_heading_deg: plan.transectHeadingDeg,
  });
  logUsability("task_done", "transect_started");
}

type OperatorMode = "STABILIZE" | "TRANSECT" | "SURFACE";
const ORDER: OperatorMode[] = ["STABILIZE", "TRANSECT", "SURFACE"];
const SENDING_TIMEOUT_MS = 10_000;

/**
 * The three operator modes (MS Table 2.6, THEME.md 3 and 10.5). A button
 * only turns solid when the ESP32 confirms the mode in its STATE message;
 * until then it shows "Sending" with an outline tracing around it. The fill
 * then slides from the old mode to the new one, so the operator sees what
 * changed. Surface is orange so the button that ends the transect never
 * looks like the other two, and needs a 1 s hold.
 */
export function ModeControls() {
  const mode = useLaris((s) => s.telemetry?.mode);
  const diveId = useLaris((s) => s.diveId);
  const plan = useLaris((s) => s.plan);
  const lastAck = useLaris((s) => s.lastAck);
  const noDive = diveId === null;
  const [pending, setPending] = useState<{ mode: OperatorMode; ack: typeof lastAck } | null>(null);
  // Confirmed: the vehicle reports the mode, so stop showing "Sending".
  if (pending && pending.mode === mode) setPending(null);

  // Give up on "Sending" after 10 s, or at once if the vehicle refuses.
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setPending(null), SENDING_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [pending]);
  const refused =
    pending !== null && lastAck !== pending.ack && lastAck !== null && !lastAck.ok && (lastAck.command === "set_mode" || lastAck.command === "start_transect");
  const sending = pending && pending.mode !== mode && !refused ? pending.mode : null;

  const send = (m: OperatorMode) => {
    setPending({ mode: m, ack: lastAck });
    if (m === "TRANSECT") startTransect();
    else vehicleLink.send({ type: "set_mode", mode: m });
  };

  const activeIdx = ORDER.indexOf(mode as OperatorMode);
  const base =
    "relative z-10 flex h-16 flex-col items-center justify-center rounded-[var(--radius-control)] border text-lg font-semibold transition-colors disabled:opacity-45";
  const idle = "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08]";
  const onFill = "border-transparent bg-transparent text-on-signal";

  return (
    <section className="panel" aria-labelledby="mode-title">
      <header className="flex min-h-12 items-center justify-between border-b border-rule px-4 py-2">
        <h2 id="mode-title" className="panel-title">
          Mode
        </h2>
        <span className="text-[13px] text-ink-2">
          Now <span className="text-base font-semibold text-ink">{modeName(mode)}</span>
        </span>
      </header>
      <div className="p-4">
        {noDive && (
          <p className="mb-3 text-base text-ink-2">LARIS is in Safe mode. Finish the Preflight checklist and start the dive to unlock these buttons.</p>
        )}
        <div className="relative grid grid-cols-3 gap-2">
          {/* The confirmed mode's fill. It slides between buttons when the ESP32 confirms a change. */}
          <span
            aria-hidden
            className="absolute top-0 left-0 h-16 rounded-[var(--radius-control)]"
            style={{
              width: "calc((100% - 16px) / 3)",
              transform: `translateX(calc(${Math.max(0, activeIdx)} * (100% + 8px)))`,
              background: mode === "SURFACE" ? STATUS.serious : TOKENS.signal,
              opacity: activeIdx >= 0 ? 1 : 0,
              transition: "transform 200ms var(--ease-settle), background-color 200ms var(--ease-settle), opacity 120ms",
            }}
          />
          <button
            type="button"
            disabled={noDive}
            aria-pressed={mode === "STABILIZE"}
            onClick={() => send("STABILIZE")}
            className={cn(base, mode === "STABILIZE" ? onFill : idle)}
          >
            {sending === "STABILIZE" && <Trace color={TOKENS.signal} />}
            <span className="flex items-center gap-2">
              <Anchor className="size-5" /> Stabilize
            </span>
            <span className="text-[13px] font-normal">{sending === "STABILIZE" ? "Sending" : "Hold position"}</span>
          </button>
          <button
            type="button"
            disabled={noDive}
            aria-pressed={mode === "TRANSECT"}
            onClick={() => send("TRANSECT")}
            className={cn(base, mode === "TRANSECT" ? onFill : idle)}
          >
            {sending === "TRANSECT" && <Trace color={TOKENS.signal} />}
            <span className="flex items-center gap-2">
              <Route className="size-5" /> Transect
            </span>
            <span className="value text-[13px] font-normal">
              {sending === "TRANSECT" ? "Sending" : `${plan.transectLengthM} m at ${String(plan.transectHeadingDeg).padStart(3, "0")} deg`}
            </span>
          </button>
          <HoldButton
            disabled={noDive}
            direction="up"
            holdMs={1000}
            onConfirm={() => send("SURFACE")}
            label="Surface"
            className={cn(
              base,
              mode === "SURFACE" ? "border-transparent bg-transparent text-on-status" : "border-status-serious bg-status-serious/10 text-ink hover:bg-status-serious/15",
            )}
            fillClassName={mode === "SURFACE" ? "bg-white/25" : "bg-status-serious/45"}
            hint="Hold for 1 second to surface"
          >
            {(full) => (
              <>
                {sending === "SURFACE" && <Trace color={STATUS.serious} />}
                <span className="flex flex-col items-center">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className={cn("size-5", mode === "SURFACE" ? "" : "text-status-serious")} />
                    {full || sending === "SURFACE" || mode === "SURFACE" ? "Surfacing" : "Surface"}
                  </span>
                  <span className="text-[13px] font-normal">{sending === "SURFACE" ? "Sending" : mode === "SURFACE" ? "Ending the transect" : "Hold 1 s"}</span>
                </span>
              </>
            )}
          </HoldButton>
        </div>
      </div>
    </section>
  );
}

/** A thin outline that traces around the button while the command is in flight. */
function Trace({ color }: { color: string }) {
  return (
    <svg aria-hidden className="pointer-events-none absolute -inset-px size-[calc(100%+2px)] overflow-visible">
      <rect
        x="1"
        y="1"
        style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }}
        rx="10"
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        pathLength={100}
        strokeDasharray="22 78"
        className="trace-outline"
      />
    </svg>
  );
}
