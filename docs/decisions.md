# LARIS Decisions

Decisions made by the team. This file overrides [Rev 3](LARIS_Software_Spec_Rev3.md) and the [Software Handoff](LARIS_Software_Handoff.md) wherever they differ. Add new decisions at the top.

## 1. No gamepad

- **Date:** 19 December 2026
- **Decision:** LARIS has no gamepad input. The operator adjusts STABILIZE setpoints with the on-screen controls in the dashboard.
- **Settles:** the gamepad conflict in Rev 3 sections 8.1 and 16.
- **Replaces:** the gamepad mapping in Handoff section 10.3.
- **Still to do:** remove the gamepad code from the dashboard (`feature/dashboard-remove-gamepad`), and take "Gamepad pilot input" out of the manuscript's block diagram (Figure 2.1).
