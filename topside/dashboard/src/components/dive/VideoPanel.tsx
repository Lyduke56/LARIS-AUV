"use client";

import { useEffect, useRef, useState } from "react";
import { VideoOff } from "lucide-react";
import { startWhep, type WhepSession } from "@/lib/link/whep";
import { CLASS_STYLE } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { LABELS } from "@/contracts";
import { DetectionOverlay } from "./DetectionOverlay";
import { HeadingTape } from "./HeadingTape";
import { SimCamera } from "./SimCamera";

/**
 * Live video (WebRTC from MediaMTX) in a well frame, with the detection
 * overlay. Nothing is drawn over the video except boxes and their tags.
 */
export function VideoPanel() {
  const cfg = useLaris((s) => s.config);
  const configLoaded = useLaris((s) => s.configLoaded);
  const visionUp = useLaris((s) => s.health?.services.find((x) => x.name === "laris-vision")?.up ?? true);
  const fps = useLaris((s) => s.health?.inference_fps);
  const isMock = cfg.source === "mock";

  return (
    <section className="panel overflow-hidden" aria-label="Camera">
      <HeadingTape />
      <div className="p-3">
        <div className="well relative aspect-video w-full overflow-hidden">
          {configLoaded &&
            (isMock ? (
              <SimCamera />
            ) : (
              <LiveVideo url={cfg.video.whep} />
            ))}
          <DetectionOverlay delayMs={isMock ? 0 : cfg.video.overlayDelayMs} />
          {!visionUp && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-well p-6 text-center">
              <VideoOff className="size-10 text-ink" />
              <div className="text-lg font-semibold text-ink">No video. The vision service stopped.</div>
              <div className="text-base text-ink-2">Telemetry and control still work. Restart it from Preflight or Settings.</div>
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule px-4 py-2 text-sm text-ink-2" aria-label="Detection key">
        {LABELS.map((l) => (
          <span key={l} className="flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-5 rounded-[2px]"
              style={{
                borderColor: CLASS_STYLE[l].color,
                borderStyle: CLASS_STYLE[l].dashed ? "dashed" : "solid",
                borderWidth: CLASS_STYLE[l].width,
              }}
              aria-hidden
            />
            <span className="text-ink">{CLASS_STYLE[l].name}</span>
          </span>
        ))}
        <span className="ml-auto">
          CAM0 port. Detection <span className="value text-ink">{fps != null ? fps.toFixed(1) : "--.-"}</span> FPS. Boxes are matched to the video by timing.
        </span>
      </div>
    </section>
  );
}

function LiveVideo({ url }: { url: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"connecting" | "playing" | "error">("connecting");
  const setLink = useLaris((s) => s.setLink);

  useEffect(() => {
    let session: WhepSession | null = null;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      setState("connecting");
      setLink("video", "connecting");
      try {
        session = await startWhep(url, (s) => {
          if (s === "failed" || s === "disconnected" || s === "closed") {
            setState("error");
            setLink("video", "closed");
            session?.close();
            if (!cancelled) retry = setTimeout(connect, 2000);
          }
        });
        if (cancelled) return session.close();
        if (videoRef.current) videoRef.current.srcObject = session.stream;
        setState("playing");
        setLink("video", "open");
      } catch {
        setState("error");
        setLink("video", "closed");
        if (!cancelled) retry = setTimeout(connect, 2000);
      }
    };
    connect();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      session?.close();
    };
  }, [url, setLink]);

  return (
    <>
      <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 size-full object-contain" />
      {state !== "playing" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-base text-ink-2">
          <VideoOff className="size-8" />
          {state === "connecting" ? "Connecting to video." : "Video not available. Retrying every 2 s."}
        </div>
      )}
    </>
  );
}
