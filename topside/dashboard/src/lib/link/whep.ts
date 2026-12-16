// Minimal WHEP client for MediaMTX WebRTC (Handoff 4.8: port 8889).
// Receive-only video. Waits for ICE gathering (LAN, so it is quick) instead
// of trickling candidates.

export type WhepSession = { stream: MediaStream; close: () => void; pc: RTCPeerConnection };

export async function startWhep(url: string, onState?: (s: RTCPeerConnectionState) => void): Promise<WhepSession> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  pc.addTransceiver("video", { direction: "recvonly" });
  const stream = new MediaStream();
  pc.ontrack = (ev) => stream.addTrack(ev.track);
  pc.onconnectionstatechange = () => onState?.(pc.connectionState);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIce(pc, 1500);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/sdp" },
    body: pc.localDescription?.sdp ?? offer.sdp,
  });
  if (!res.ok) {
    pc.close();
    throw new Error(`WHEP ${res.status}`);
  }
  const location = res.headers.get("Location");
  await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });

  return {
    stream,
    pc,
    close: () => {
      pc.close();
      if (location) fetch(new URL(location, url), { method: "DELETE" }).catch(() => {});
    },
  };
}

function waitForIce(pc: RTCPeerConnection, timeoutMs: number) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const t = setTimeout(resolve, timeoutMs);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        resolve();
      }
    });
  });
}
