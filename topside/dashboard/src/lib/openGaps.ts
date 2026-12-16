// Reminder list of contract gaps found in the Software Handoff (16 Dec 2026).
// Delete an entry once the team resolves it; the box on the main screen
// disappears when this list is empty.

export type OpenGap = {
  title: string;
  section: string; // where it belongs in the Software Handoff
  issue: string;
  affects: string;
  proposedFix: string;
};

export const openGaps: OpenGap[] = [
  {
    title: "SAFE mode missing from telemetry",
    section: "5.1 Modes, 8.1 Pydantic models",
    issue:
      "The telemetry Mode enum only has STABILIZE, TRANSECT and SURFACE, but the ESP32 boots into SAFE. The dashboard cannot show a vehicle that has just powered on.",
    affects: "Dive screen mode indicator, Preflight",
    proposedFix: 'Add "SAFE" to the telemetry Mode enum only, not to operator commands.',
  },
  {
    title: "EventMessage and HealthStatus not defined",
    section: "8.1 Pydantic models, 8.2 Vehicle API",
    issue:
      "The handoff names both (events on /ws/telemetry, /api/health) but gives no model.",
    affects: "Alerts screen, Preflight service check",
    proposedFix: "Define both models in laris_contracts and generate the TS types.",
  },
  {
    title: "No channel for reel state, GPS fix and tether link",
    section: "10.2 Topside API, 9.6 Boat reel controller",
    issue:
      "These come from the topside API, not the vehicle, and no endpoint carries them to the dashboard.",
    affects: "Dive screen reel panel, Preflight launch GPS fix",
    proposedFix: "Add a topside WebSocket on the topside API for reel, GPS and link status.",
  },
  {
    title: "No dive start or end command",
    section: "5.2 Dive flow, 8.1 Pydantic models",
    issue:
      "ControlCommand has no way to open or close a dive, so the dive id is never known to the dashboard.",
    affects: "Preflight, Post-dive dive list",
    proposedFix: "Add start_dive and end_dive to ControlCommand; start_dive returns the dive id.",
  },
  {
    title: "Outbreak status during the dive",
    section: "6.6 Post-dive analysis, 10.1 Dashboard screens",
    issue:
      "The 0.1 ha minimum is counted across all dives, but telemetry only carries this dive's area.",
    affects: "Dive screen COTS panel",
    proposedFix:
      "Live HUD shows COTS count, area this dive and progress toward 1,000 m2; the flag itself is decided post-dive.",
  },
];
