// Detections kept outside React so the overlay canvas can read them every
// animation frame. WebRTC does not expose the vehicle frame_id, so the overlay
// draws the detection set whose receive time is closest to (now - delay),
// where delay is the measured video latency (Handoff 8.1, MS 1.5.5).

import type { Detection } from "@/contracts";

type Entry = { receivedAt: number; frameId: number; detections: Detection[] };

const MAX = 120;
const entries: Entry[] = [];

export function pushDetections(frameId: number, detections: Detection[], receivedAt = performance.now()) {
  entries.push({ receivedAt, frameId, detections });
  if (entries.length > MAX) entries.splice(0, entries.length - MAX);
}

export function detectionsAt(delayMs: number, now = performance.now()): Entry | null {
  const target = now - delayMs;
  let best: Entry | null = null;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].receivedAt <= target) {
      best = entries[i];
      break;
    }
  }
  // Older than 1 s means the feed stalled: draw nothing rather than stale boxes.
  if (!best || target - best.receivedAt > 1000) return null;
  return best;
}

export function clearDetections() {
  entries.length = 0;
}
