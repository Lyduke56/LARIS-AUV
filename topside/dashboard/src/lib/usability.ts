// Phase 4 usability instrumentation (MS 2.6.4.1, Handoff 10.1): setup time,
// task success, crashes, disconnections and unplanned surfacings. Stored in
// localStorage so it survives a tab refresh; exported as CSV from Settings.

export type UsabilityKind =
  | "setup_started"
  | "ready_to_dive"
  | "task_done"
  | "disconnection"
  | "crash"
  | "unplanned_surfacing";

export type UsabilityEntry = { t: number; kind: UsabilityKind; detail?: string };

const KEY = "laris.usability";

export function readUsability(): UsabilityEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as UsabilityEntry[];
  } catch {
    return [];
  }
}

export function logUsability(kind: UsabilityKind, detail?: string) {
  if (typeof localStorage === "undefined") return;
  const all = readUsability();
  all.push({ t: Date.now(), kind, detail });
  localStorage.setItem(KEY, JSON.stringify(all.slice(-5000)));
}

export function clearUsability() {
  localStorage.removeItem(KEY);
}

export function summarizeUsability(entries: UsabilityEntry[]) {
  const count = (k: UsabilityKind) => entries.filter((e) => e.kind === k).length;
  const setupTimes: number[] = [];
  let start: number | null = null;
  for (const e of entries) {
    if (e.kind === "setup_started") start = e.t;
    if (e.kind === "ready_to_dive" && start !== null) {
      setupTimes.push(e.t - start);
      start = null;
    }
  }
  return {
    sessions: count("setup_started"),
    setupTimes,
    tasksDone: count("task_done"),
    crashes: count("crash"),
    disconnections: count("disconnection"),
    unplannedSurfacings: count("unplanned_surfacing"),
  };
}

export function usabilityCsv(entries: UsabilityEntry[]) {
  const rows = entries.map((e) => `${new Date(e.t).toISOString()},${e.kind},"${(e.detail ?? "").replaceAll('"', '""')}"`);
  return ["time,kind,detail", ...rows].join("\n");
}
