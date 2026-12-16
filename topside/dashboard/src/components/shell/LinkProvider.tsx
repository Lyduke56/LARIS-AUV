"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { loadConfig } from "@/lib/config";
import { EVENT_TEXT, FAILSAFES } from "@/lib/failsafes";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { logUsability } from "@/lib/usability";

/** Loads config, starts the link once for the whole app, and raises toasts for non-failsafe events. */
export function LinkProvider({ children }: { children: React.ReactNode }) {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    loadConfig().then((cfg) => {
      useLaris.getState().setConfig(cfg);
      vehicleLink.start(cfg);
    });
    const onError = (e: ErrorEvent) => logUsability("crash", e.message);
    window.addEventListener("error", onError);
    return () => window.removeEventListener("error", onError);
  }, []);

  // Failsafes are shown as banners under the header, so only other events
  // (transect complete, surfaced) become short toasts.
  useEffect(() => {
    let lastId = 0;
    return useLaris.subscribe((s) => {
      const fresh = s.events.filter((e) => e.id > lastId).reverse();
      if (fresh.length === 0) return;
      lastId = s.events[0].id;
      for (const e of fresh) {
        if (e.code in FAILSAFES) continue;
        const text = EVENT_TEXT[e.code] ?? e.text;
        if (e.level === "alarm") toast.error(text, { duration: 15000 });
        else if (e.level === "warn") toast.warning(text, { duration: 8000 });
        else toast.info(text, { duration: 4000 });
      }
    });
  }, []);

  return <>{children}</>;
}
