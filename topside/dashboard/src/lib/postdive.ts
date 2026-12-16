"use client";

// Post-dive data access. Live mode calls the topside API (PROPOSED endpoints,
// see topside/dashboard/README.md); mock mode uses the simulated dive store.

import type { CombinedOutbreak, DiveReport, DiveSummary, PostDiveJob } from "@/contracts";
import { topsideUrl, type AppConfig } from "./config";
import { mockDiveStore } from "./mock/diveStore";
import { combineReports } from "./report";

export type PostDiveApi = {
  listDives(): Promise<DiveSummary[]>;
  download(id: number): Promise<void>;
  analyse(id: number): Promise<void>;
  job(id: number): Promise<PostDiveJob>;
  report(id: number): Promise<DiveReport | null>;
  combined(): Promise<CombinedOutbreak>;
  mapImageUrl(id: number): string | null; // server-rendered map image, live only
};

export function postDiveApi(cfg: AppConfig): PostDiveApi {
  if (cfg.source === "mock") {
    mockDiveStore.setConfig(cfg);
    return {
      listDives: async () => mockDiveStore.list(),
      download: async (id) => mockDiveStore.download(id),
      analyse: async (id) => mockDiveStore.analyse(id),
      job: async (id) => mockDiveStore.job(id),
      report: async (id) => mockDiveStore.report(id),
      combined: async () => combineReports(mockDiveStore.reports(), cfg.survey),
      mapImageUrl: () => null,
    };
  }
  const url = (p: string) => topsideUrl(cfg, p);
  const json = async <T>(p: string, init?: RequestInit): Promise<T> => {
    const res = await fetch(url(p), { cache: "no-store", ...init });
    if (!res.ok) throw new Error(`${p}: ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    listDives: () => json<DiveSummary[]>("/api/dives"),
    download: async (id) => void (await fetch(url(`/api/dives/${id}/download`), { method: "POST" })),
    analyse: async (id) => void (await fetch(url(`/api/dives/${id}/analyse`), { method: "POST" })),
    job: (id) => json<PostDiveJob>(`/api/dives/${id}/job`),
    report: async (id) => {
      try {
        return await json<DiveReport>(`/api/dives/${id}/report`);
      } catch {
        return null;
      }
    },
    combined: () => json<CombinedOutbreak>("/api/outbreak/combined"),
    mapImageUrl: (id) => url(`/api/dives/${id}/map.png`),
  };
}

export function downloadText(filename: string, text: string, type = "text/csv") {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
