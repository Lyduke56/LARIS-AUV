"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileBarChart, FlaskConical } from "lucide-react";
import { OutbreakCard } from "@/components/postdive/OutbreakCard";
import { Button, buttonVariants } from "@/components/ui/button";
import type { CombinedOutbreak, DiveSummary, PostDiveJob } from "@/contracts";
import { fmt } from "@/lib/domain";
import { postDiveApi } from "@/lib/postdive";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";

const STAGE_TEXT: Record<PostDiveJob["stage"], string> = {
  idle: "",
  downloading: "Downloading over the tether",
  sahi: "SAHI recheck of keyframes",
  merging: "Merging detections",
  heatmap: "Building heatmap",
  done: "Finished",
  failed: "Failed",
};

/** Dive list: download over the tether, run the post-dive pipeline, open reports (Handoff 6.6). */
export default function PostDivePage() {
  const cfg = useLaris((s) => s.config);
  const configLoaded = useLaris((s) => s.configLoaded);
  const api = useMemo(() => postDiveApi(cfg), [cfg]);
  const [dives, setDives] = useState<DiveSummary[] | null>(null);
  const [combined, setCombined] = useState<CombinedOutbreak | null>(null);
  const [jobs, setJobs] = useState<Record<number, PostDiveJob>>({});
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([api.listDives(), api.combined()]);
      setDives(d);
      setCombined(c);
      setError(null);
    } catch {
      setError("Could not reach the topside API. Check that it is running on this laptop.");
    }
  }, [api]);

  useEffect(() => {
    if (!configLoaded) return;
    let cancelled = false;
    (async () => {
      try {
        const [d, c] = await Promise.all([api.listDives(), api.combined()]);
        if (!cancelled) {
          setDives(d);
          setCombined(c);
        }
      } catch {
        if (!cancelled) setError("Could not reach the topside API. Check that it is running on this laptop.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, configLoaded]);

  // Poll running jobs.
  const running = Object.values(jobs).some((j) => j.stage !== "done" && j.stage !== "failed" && j.stage !== "idle");
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      const ids = Object.keys(jobs).map(Number);
      const next = await Promise.all(ids.map((id) => api.job(id)));
      setJobs(Object.fromEntries(next.map((j) => [j.dive_id, j])));
      if (next.some((j) => j.stage === "done")) refresh();
    }, 400);
    return () => clearInterval(t);
  }, [running, jobs, api, refresh]);

  const start = async (id: number, kind: "download" | "analyse") => {
    await (kind === "download" ? api.download(id) : api.analyse(id));
    setJobs((j) => ({ ...j, [id]: { dive_id: id, stage: kind === "download" ? "downloading" : "sahi", progress: 0, text: null } }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div>
        <h1 className="screen-title">Post-dive</h1>
        <p className="max-w-[70ch] text-base text-ink-2">
          Download each dive over the tether, then analyse it. Analysis rechecks keyframes with SAHI for small COTS, merges detections and builds the coral
          heatmap.
        </p>
      </div>

      {error && <div className="panel p-4 text-base font-semibold text-ink">{error}</div>}

      <OutbreakCard c={combined} />

      <section className="panel overflow-hidden" aria-labelledby="dives-title">
        <header className="flex min-h-12 items-center border-b border-rule px-4 py-2">
          <h2 id="dives-title" className="panel-title">
            Dives
          </h2>
        </header>
        <table className="w-full text-base">
          <thead className="border-b border-rule text-sm text-ink-2">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Dive</th>
              <th className="px-4 py-2 text-left font-semibold">Date</th>
              <th className="px-4 py-2 text-left font-semibold">Mission</th>
              <th className="px-4 py-2 text-right font-semibold">Length (m)</th>
              <th className="px-4 py-2 text-left font-semibold">State</th>
              <th className="px-4 py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {dives === null && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink-2">
                  Loading dives.
                </td>
              </tr>
            )}
            {dives?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink-2">
                  No dives yet.
                </td>
              </tr>
            )}
            {dives?.map((d) => {
              const job = jobs[d.id];
              const busy = job && job.stage !== "done" && job.stage !== "failed" && job.stage !== "idle";
              return (
                <tr key={d.id} className="border-b border-rule last:border-b-0">
                  <td className="value px-4 py-3 font-semibold">{d.id}</td>
                  <td className="value px-4 py-3 text-sm">{new Date(d.started_at * 1000).toLocaleString()}</td>
                  <td className="px-4 py-3">{d.mission === "COTS_FLAGGING" ? "COTS flagging" : "Reef assessment"}</td>
                  <td className="value px-4 py-3 text-right">{fmt(d.length_m, 1)}</td>
                  <td className="px-4 py-3">
                    {busy ? (
                      <div className="w-60">
                        <div className="mb-1 flex justify-between text-sm">
                          <span>{STAGE_TEXT[job.stage]}</span>
                          <span className="value">{Math.round(job.progress * 100)}%</span>
                        </div>
                        <div className="h-3 rounded-[var(--radius-tag)] border border-rule bg-well">
                          <div className="h-full rounded-[var(--radius-tag)] bg-ink-2" style={{ width: `${job.progress * 100}%` }} />
                        </div>
                      </div>
                    ) : (
                      <span className={cn("text-base", d.analysed ? "font-semibold text-ink" : "text-ink-2")}>
                        {d.analysed ? "Analysed" : d.downloaded ? "Downloaded" : "On the vehicle"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {!d.downloaded && (
                        <Button variant="secondary" disabled={!!busy} onClick={() => start(d.id, "download")}>
                          <Download /> Download
                        </Button>
                      )}
                      {d.downloaded && !d.analysed && (
                        <Button disabled={!!busy} onClick={() => start(d.id, "analyse")}>
                          <FlaskConical /> Analyse
                        </Button>
                      )}
                      {d.analysed && (
                        <Link href={`/postdive/view?id=${d.id}`} className={buttonVariants({})}>
                          <FileBarChart /> Open report
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
