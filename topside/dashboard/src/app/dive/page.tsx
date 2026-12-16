"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ClipboardCheck, Flag } from "lucide-react";
import { HoldButton } from "@/components/common/HoldButton";
import { GamepadBridge } from "@/components/dive/GamepadBridge";
import { PositionPanel, SurveyPanel, VehiclePanel, WaterPanel } from "@/components/dive/Instruments";
import { LampControl } from "@/components/dive/LampControl";
import { LiveProfile } from "@/components/dive/LiveProfile";
import { ModeControls } from "@/components/dive/ModeControls";
import { NudgePad } from "@/components/dive/NudgePad";
import { ReelPanel } from "@/components/dive/ReelPanel";
import { TransectPanel } from "@/components/dive/TransectPanel";
import { VideoPanel } from "@/components/dive/VideoPanel";
import { LiveMap } from "@/components/map";
import { buttonVariants } from "@/components/ui/button";
import { formatDuration } from "@/lib/domain";
import { useNow } from "@/lib/hooks";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { logUsability } from "@/lib/usability";

export default function DivePage() {
  const diveId = useLaris((s) => s.diveId);
  const mission = useLaris((s) => s.telemetry?.mission);
  const lastAck = useLaris((s) => s.lastAck);
  const router = useRouter();
  const startedAt = useLaris((s) => s.diveStartedAt);
  const endingRef = useRef(false);
  const now = useNow(1000);

  useEffect(() => {
    if (endingRef.current && lastAck?.command === "end_dive" && lastAck.ok) {
      endingRef.current = false;
      router.push("/postdive");
    }
  }, [lastAck, router]);

  const endDive = () => {
    endingRef.current = true;
    vehicleLink.send({ type: "end_dive" });
    logUsability("task_done", "dive_ended");
  };

  return (
    <div className="mx-auto max-w-[1800px] space-y-4 p-4">
      <section className="panel flex flex-wrap items-center gap-4 px-4 py-2" aria-label="Dive">
        {diveId === null ? (
          <>
            <div className="min-w-0 flex-1">
              <h1 className="screen-title">No dive in progress</h1>
              <p className="text-base text-ink-2">Complete the Preflight checklist to start a dive.</p>
            </div>
            <Link href="/preflight" className={buttonVariants({ size: "lg" })}>
              <ClipboardCheck /> Go to Preflight
            </Link>
          </>
        ) : (
          <>
            <h1 className="screen-title">
              Dive <span className="value">{diveId}</span>
            </h1>
            <span className="text-base text-ink-2">{mission === "COTS_FLAGGING" ? "COTS flagging" : "Reef assessment"}</span>
            <span className="text-base text-ink-2">
              Elapsed <span className="value text-lg text-ink">{startedAt && now ? formatDuration(now - startedAt) : "--"}</span>
            </span>
            <HoldButton
              onConfirm={endDive}
              holdMs={1500}
              hint="Hold for 1.5 seconds once LARIS is recovered"
              className="ml-auto h-12 rounded-[var(--radius-control)] border border-white/20 bg-white/[0.04] px-4 text-base font-semibold text-ink transition-colors hover:bg-white/[0.08]"
            >
              <Flag className="size-5" /> End dive (hold 1.5 s)
            </HoldButton>
          </>
        )}
      </section>

      <LiveProfile />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <VideoPanel />
          <div className="grid gap-4 lg:grid-cols-2">
            <ModeControls />
            <NudgePad gamepad={<GamepadBridge />} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <TransectPanel />
            <LampControl />
          </div>
        </div>

        <div className="space-y-4">
          <PositionPanel />
          <SurveyPanel />
          <VehiclePanel />
          <WaterPanel />
          <ReelPanel />
          <LiveMap />
        </div>
      </div>
    </div>
  );
}
