// Simulated topside dive store: dives flown in the simulator, plus two seeded
// earlier dives so the combined outbreak view has something to combine.
// Kept in localStorage so the post-dive screens survive a refresh.

import type { DiveReport, DiveSummary, PostDiveJob } from "@/contracts";
import { defaultConfig, type AppConfig } from "../config";
import { destinationPoint } from "../domain";
import { buildReport, MOCK_RUNOFF_THRESHOLD, type Sample, type Sighting } from "../report";
import { mulberry32, gaussian } from "./rng";
import { ReefScene, reefDepthAt } from "./scene";

type StoredDive = { summary: DiveSummary; samples: Sample[]; sightings: Sighting[]; report: DiveReport | null };

const KEY = "laris.mock.dives";

function load(): StoredDive[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as StoredDive[];
  } catch {
    // fall through to seeding
  }
  const seeded = [seedDive(1, 300, 25, 90, Date.now() - 3 * 86400e3), seedDive(2, 650, 25, 270, Date.now() - 86400e3)];
  save(seeded);
  return seeded;
}

function save(d: StoredDive[]) {
  localStorage.setItem(KEY, JSON.stringify(d));
}

function seedDive(id: number, worldOffset: number, length: number, heading: number, startedAt: number): StoredDive {
  const { defaultLat, defaultLon } = defaultConfig.map;
  const launch = destinationPoint(defaultLat, defaultLon, (id * 73) % 360, 15 + id * 6);
  const rand = mulberry32(id * 101);
  const samples: Sample[] = [];
  for (let a = 0; a <= length; a += 0.125) {
    const p = destinationPoint(launch.lat, launch.lon, heading, a);
    samples.push({
      along: a,
      lat: p.lat,
      lon: p.lon,
      reef: reefDepthAt(a + worldOffset),
      standoff: 1.1 + gaussian(rand) * 0.03,
      temp: 28.6 + 0.2 * Math.sin(a / 8) + gaussian(rand) * 0.05,
      dox: 6.2 + 0.3 * Math.sin(a / 11) + gaussian(rand) * 0.05,
      turb: (a > 10 && a < 15 && id === 2 ? 0.09 : 0.2) + gaussian(rand) * 0.01,
      lamp: 65,
    });
  }
  const scene = new ReefScene();
  scene.ensure(worldOffset, length + 1);
  const sightings: Sighting[] = scene.objects
    .filter((o) => o.along >= worldOffset && o.along <= worldOffset + length && Math.abs(o.lateral) <= 1.25)
    .map((o) => {
      const a = o.along - worldOffset;
      const p = destinationPoint(launch.lat, launch.lon, heading, a);
      return { track_id: o.id, label: o.label, along: a, lat: p.lat, lon: p.lon, source: "live" as const };
    });
  const summary: DiveSummary = {
    id,
    started_at: startedAt / 1000,
    ended_at: startedAt / 1000 + 600,
    mission: id === 1 ? "REEF_ASSESSMENT" : "COTS_FLAGGING",
    launch_lat: launch.lat,
    launch_lon: launch.lon,
    transect_heading_deg: heading,
    length_m: length,
    downloaded: true,
    analysed: true,
  };
  return { summary, samples, sightings, report: buildReport(summary, samples, sightings, reportOpts(defaultConfig)) };
}

function reportOpts(cfg: AppConfig) {
  return {
    segmentLengthM: cfg.survey.segmentLengthM,
    commandedStandoffM: cfg.survey.commandedStandoffM,
    swathWidthM: cfg.survey.swathWidthM,
    runoffThreshold: MOCK_RUNOFF_THRESHOLD,
  };
}

class MockDiveStore {
  private jobs = new Map<number, PostDiveJob>();
  private cfg: AppConfig = defaultConfig;

  setConfig(cfg: AppConfig) {
    this.cfg = cfg;
  }

  nextId() {
    return Math.max(0, ...load().map((d) => d.summary.id)) + 1;
  }

  add(summary: DiveSummary, samples: Sample[], sightings: Sighting[]) {
    const all = load().filter((d) => d.summary.id !== summary.id);
    all.push({ summary, samples, sightings, report: null });
    save(all);
  }

  list(): DiveSummary[] {
    return load()
      .map((d) => d.summary)
      .sort((a, b) => b.id - a.id);
  }

  report(id: number): DiveReport | null {
    return load().find((d) => d.summary.id === id)?.report ?? null;
  }

  reports(): DiveReport[] {
    return load()
      .map((d) => d.report)
      .filter((r): r is DiveReport => r !== null);
  }

  job(id: number): PostDiveJob {
    return this.jobs.get(id) ?? { dive_id: id, stage: "idle", progress: 0, text: null };
  }

  remove(id: number) {
    save(load().filter((d) => d.summary.id !== id));
  }

  /** Simulated download over the tether. */
  download(id: number) {
    this.runStages(id, [["downloading", 3000, "Copying dive database and keyframes"]], (d) => {
      d.summary.downloaded = true;
    });
  }

  /** Simulated post-dive pipeline: SAHI recheck, merge, heatmap. */
  analyse(id: number) {
    this.runStages(
      id,
      [
        ["sahi", 3500, "Rechecking keyframes with SAHI"],
        ["merging", 1200, "Merging live and SAHI detections"],
        ["heatmap", 1200, "Building the segment heatmap"],
      ],
      (d) => {
        // SAHI sometimes finds a small COTS missed live (simulated).
        const rand = mulberry32(d.summary.id * 31);
        const sightings = [...d.sightings];
        if (rand() < 0.6 && d.samples.length > 0) {
          const s = d.samples[Math.floor(rand() * d.samples.length)];
          sightings.push({ track_id: 90000 + d.summary.id, label: "cots", along: s.along, lat: s.lat, lon: s.lon, source: "sahi" });
        }
        d.sightings = sightings;
        d.summary.analysed = true;
        d.report = buildReport(d.summary, d.samples, sightings, reportOpts(this.cfg));
      },
    );
  }

  private runStages(id: number, stages: [PostDiveJob["stage"], number, string][], finish: (d: StoredDive) => void) {
    const total = stages.reduce((a, s) => a + s[1], 0);
    const t0 = Date.now();
    const timer = setInterval(() => {
      const el = Date.now() - t0;
      if (el >= total) {
        clearInterval(timer);
        const all = load();
        const d = all.find((x) => x.summary.id === id);
        if (d) {
          finish(d);
          save(all);
        }
        this.jobs.set(id, { dive_id: id, stage: "done", progress: 1, text: "Finished" });
        return;
      }
      let acc = 0;
      for (const [stage, dur, text] of stages) {
        if (el < acc + dur) {
          this.jobs.set(id, { dive_id: id, stage, progress: el / total, text });
          break;
        }
        acc += dur;
      }
    }, 200);
  }
}

export const mockDiveStore = new MockDiveStore();
