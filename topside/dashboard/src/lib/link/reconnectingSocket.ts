// WebSocket with automatic reconnect (0.5 s doubling to 5 s). Works in the
// main thread and in workers.

export type SocketState = "connecting" | "open" | "closed";

export type ReconnectingSocket = {
  send: (data: string) => boolean;
  close: () => void;
};

export function reconnectingSocket(
  url: string,
  handlers: { onMessage?: (data: unknown) => void; onState?: (s: SocketState) => void },
): ReconnectingSocket {
  let ws: WebSocket | null = null;
  let stopped = false;
  let delay = 500;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const open = () => {
    if (stopped) return;
    handlers.onState?.("connecting");
    try {
      ws = new WebSocket(url);
    } catch {
      schedule();
      return;
    }
    ws.onopen = () => {
      delay = 500;
      handlers.onState?.("open");
    };
    ws.onmessage = (e) => {
      try {
        handlers.onMessage?.(JSON.parse(String(e.data)));
      } catch {
        // Ignore malformed frames.
      }
    };
    ws.onclose = () => {
      handlers.onState?.("closed");
      schedule();
    };
    ws.onerror = () => ws?.close();
  };

  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(open, delay);
    delay = Math.min(delay * 2, 5000);
  };

  open();

  return {
    send(data) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
        return true;
      }
      return false;
    },
    close() {
      stopped = true;
      if (timer) clearTimeout(timer);
      ws?.close();
    },
  };
}
