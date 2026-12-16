# LARIS topside dashboard

The operator's screen on the boat. It runs in a browser on the topside laptop, talks to the vehicle over the tether, and works fully offline.

Screens: Home, Preflight, Dive, Alerts, Post-dive (list and report), Settings.

## Run it

```
npm install
npm run dev          # http://localhost:3000, simulated vehicle by default
npm run build        # static site in out/, serve it from the topside API
npm test             # unit tests (vitest)
npm run gen:types    # regenerate src/contracts/generated.ts from contracts/
```

`npm run build` also runs `scripts/flatten-segments.mjs`. The static export writes prefetch files as `settings/__next.settings/__PAGE__.txt`, but the client asks for `settings/__next.settings.__PAGE__.txt`. The script copies each nested file to the flat name, so page switches do not 404 when served by a plain static server.

## Simulated or live

`public/config.json` sets the data source and every OPEN value (addresses, standoff options, thresholds, segment length). Nothing site-specific is hardcoded.

| Setting | Meaning |
|---|---|
| `source: "mock"` | In-browser simulator. Same envelopes as laris-core, a generated reef, the Handoff 7 failsafes, and a simulated post-dive pipeline. Every screen shows SIMULATED DATA. |
| `source: "live"` | Real vehicle and topside API at the addresses in the file. |

Settings can override the source for one browser (stored in localStorage).

## Endpoints used in live mode

Vehicle (laris-core):

| Path | Use |
|---|---|
| `/ws/telemetry` | Telemetry, events, acks |
| `/ws/control` | Control commands at 20 Hz, from a Web Worker |
| `/api/health` | Service status, polled every 2 s |
| `/api/services/{name}/restart` | Restart button in Preflight (PROPOSED) |
| WHEP on MediaMTX | Live video (`video.whep` in config) |

Topside API, all PROPOSED until the team confirms:

| Path | Use |
|---|---|
| `/ws/topside` | Reel state, launch GPS fix, link status |
| `/api/dives` | Dive list |
| `/api/dives/{id}/download` | Copy the dive from the vehicle |
| `/api/dives/{id}/analyse` | Start the post-dive pipeline (SAHI, merge, heatmap) |
| `/api/dives/{id}/job` | Progress of download or analysis |
| `/api/dives/{id}/report` | DiveReport |
| `/api/dives/{id}/map.png` | Map image |
| `/api/outbreak/combined` | Outbreak status across all dives at the site |

## Contracts

Types come from the Pydantic models in `contracts/laris_contracts`. Do not edit `src/contracts/generated.ts` by hand. Models marked PROPOSED fill the gaps listed in the reminder box on the Home screen (`src/lib/openGaps.ts`). Remove a gap from that list once the team confirms or changes it.
