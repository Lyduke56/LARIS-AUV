"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { StatusTag } from "@/components/common/Status";
import { choiceButton } from "@/components/dive/TransectPanel";
import { GAMEPAD_BUTTONS } from "@/components/dive/GamepadBridge";
import { Button } from "@/components/ui/button";
import { setSourceOverride, type DataSource } from "@/lib/config";
import { applyDeadzone, fmt, formatDuration } from "@/lib/domain";
import { vehicleLink } from "@/lib/link/vehicleLink";
import type { MockInjection } from "@/lib/mock/mockVehicle";
import { downloadText } from "@/lib/postdive";
import { useLaris } from "@/lib/store";
import { clearUsability, readUsability, summarizeUsability, usabilityCsv, type UsabilityEntry } from "@/lib/usability";
import { cn } from "@/lib/utils";

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="panel" aria-label={title}>
      <header className="border-b border-rule px-4 py-2">
        <h2 className="panel-title">{title}</h2>
        {note && <p className="max-w-[70ch] text-sm text-ink-2">{note}</p>}
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function Stats({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-[var(--radius-panel)] border border-rule sm:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k} className="-mr-px -mb-px border-r border-b border-rule px-3 py-2">
          <dt className="text-sm font-medium text-ink-2">{k}</dt>
          <dd className="value text-xl text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-2">
      <ConnectionSection />
      <SimulatorSection />
      <HealthSection />
      <GamepadSection />
      <LatencySection />
      <VideoClockSection />
      <UsabilitySection />
    </div>
  );
}

function ConnectionSection() {
  const cfg = useLaris((s) => s.config);
  const choose = (src: DataSource) => {
    setSourceOverride(src);
    location.reload();
  };
  const rows: [string, string][] = [
    ["Vehicle API", cfg.vehicle.api],
    ["Vehicle WebSocket", cfg.vehicle.ws],
    ["Video (WHEP)", cfg.video.whep],
    ["Topside API", cfg.topside.api || "same as this page"],
    ["Map tiles", cfg.map.tiles],
  ];
  return (
    <Section title="Data source" note="Simulated mode runs a virtual LARIS in this browser for training and testing. Live mode connects over the tether.">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Data source">
        {(["mock", "live"] as DataSource[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => cfg.source !== s && choose(s)}
            role="radio"
            aria-checked={cfg.source === s}
            className={cn(choiceButton(cfg.source === s), "h-14 text-lg")}
          >
            {s === "mock" ? "Simulated" : "Live vehicle"}
          </button>
        ))}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-2">{k}</dt>
            <dd className="code text-sm leading-6 break-all">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="caption">Addresses come from config.json next to the dashboard files. Edit that file to change them; no rebuild needed.</p>
    </Section>
  );
}

const INJECTIONS: [MockInjection, string][] = [
  ["leak", "Leak"],
  ["battery_low", "Battery low"],
  ["battery_empty", "Battery empty"],
  ["humidity", "Humidity rising"],
  ["stereo_loss", "Lose reef distance"],
  ["reef_rise", "Reef rises 0.5 m"],
  ["vision_crash", "Vision service crash"],
];

function SimulatorSection() {
  const source = useLaris((s) => s.config.source);
  const [tetherDrop, setTetherDrop] = useState(false);
  if (source !== "mock") return null;
  const dropTether = () => {
    setTetherDrop(true);
    vehicleLink.pauseControl(true);
    setTimeout(() => {
      vehicleLink.pauseControl(false);
      setTetherDrop(false);
    }, 3000);
  };
  return (
    <Section title="Simulator drills" note="Trigger safety events on the virtual LARIS to practise the response. Start a dive first.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {INJECTIONS.map(([k, label]) => (
          <Button key={k} variant="secondary" onClick={() => vehicleLink.mock?.inject(k)}>
            {label}
          </Button>
        ))}
        <Button variant="secondary" disabled={tetherDrop} onClick={dropTether}>
          {tetherDrop ? "Tether down for 3 s" : "Drop tether 3 s"}
        </Button>
      </div>
      <Button variant="outline" onClick={() => vehicleLink.mock?.clearInjections()}>
        Clear leak and reef-distance drills
      </Button>
    </Section>
  );
}

function HealthSection() {
  const h = useLaris((s) => s.health);
  return (
    <Section title="Vehicle health" note="Raspberry Pi services and temperatures. Expected SoC temperature in 30 degC water: 54 to 58 degC.">
      {!h ? (
        <p className="text-base text-ink-2">No health report yet.</p>
      ) : (
        <>
          <ul className="divide-y divide-rule rounded-[var(--radius-panel)] border border-rule">
            {h.services.map((s) => (
              <li key={s.name} className="flex items-center gap-3 px-3 py-1 text-base">
                <StatusTag level={s.up ? "good" : "critical"} word={s.up ? "Running" : "Stopped"} />
                <span className="code text-sm">{s.name}</span>
                <span className="text-sm text-ink-2">
                  Restarts <span className="value">{s.restarts}</span>
                </span>
                <Button size="sm" variant="secondary" className="ml-auto" onClick={() => vehicleLink.restartService(s.name)}>
                  Restart
                </Button>
              </li>
            ))}
          </ul>
          <Stats
            items={
              [
                ["Pi SoC", `${fmt(h.soc_temp_c, 1)} degC`],
                ["Hailo", `${fmt(h.hailo_temp_c, 1)} degC`],
                ["Detection", `${fmt(h.inference_fps, 1)} FPS`],
                ["CPU", `${fmt(h.cpu_pct, 0)}%`],
                ["Disk free", `${fmt(h.disk_free_gb, 1)} GB`],
                ["HailoRT", h.hailort_version ?? "--"],
                ["Model", h.model_version ?? "--"],
              ] as [string, string][]
            }
          />
        </>
      )}
    </Section>
  );
}

function GamepadSection() {
  const deadzone = useLaris((s) => s.config.control.deadzone);
  const [pad, setPad] = useState<{ id: string; axes: number[]; buttons: boolean[] } | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 60) return;
      last = t;
      const gp = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected);
      setPad(gp ? { id: gp.id, axes: [...gp.axes], buttons: gp.buttons.map((b) => b.pressed) } : null);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const axisNames = ["Left stick X: heading", "Left stick Y: forward/back", "Right stick X: unused", "Right stick Y: rise/lower"];
  return (
    <Section title="Gamepad (optional)" note={`Plug in an Xbox-style controller and press any button. Dead zone ${deadzone}.`}>
      {!pad ? (
        <p className="text-base text-ink-2">No gamepad detected.</p>
      ) : (
        <div className="space-y-2">
          <div className="truncate text-sm text-ink-2">{pad.id}</div>
          {pad.axes.slice(0, 4).map((v, i) => {
            const out = applyDeadzone(v, deadzone);
            return (
              <div key={i} className="grid grid-cols-[13rem_1fr_4rem] items-center gap-2 text-sm">
                <span>{axisNames[i]}</span>
                <div className="relative h-3 rounded-[var(--radius-tag)] border border-rule bg-well">
                  <div className="absolute inset-y-0 left-1/2 w-px bg-ink" />
                  <div
                    className="absolute inset-y-0 bg-ink-2"
                    style={{ left: `${50 + Math.min(0, out) * 50}%`, width: `${Math.abs(out) * 50}%` }}
                  />
                </div>
                <span className="value text-right">{v.toFixed(2)}</span>
              </div>
            );
          })}
        </div>
      )}
      <table className="w-full text-base">
        <tbody>
          {GAMEPAD_BUTTONS.map((b) => (
            <tr key={b.name} className="border-b border-rule last:border-b-0">
              <td className="py-1.5 pr-3">
                <span
                  className={cn(
                    "inline-flex size-8 items-center justify-center rounded-full border font-semibold",
                    pad?.buttons[b.index] ? "border-signal bg-signal text-on-signal" : "border-rule text-ink",
                  )}
                >
                  {b.name}
                </span>
              </td>
              <td className="py-1.5">{b.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function LatencySection() {
  const samples = useLaris((s) => s.latencyMs);
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null;
  const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : null;
  return (
    <Section
      title="Telemetry latency (test 2.6.2.7)"
      note="Receive time minus the vehicle timestamp, last 100 messages. Valid only when the Pi clock is synced to this laptop (chrony over the tether)."
    >
      <Stats
        items={[
          ["Samples", String(samples.length)],
          ["Mean", `${fmt(mean, 0)} ms`],
          ["95th percentile", `${fmt(p95, 0)} ms`],
          ["Max", `${fmt(sorted.at(-1) ?? null, 0)} ms`],
        ]}
      />
      <Button
        variant="secondary"
        disabled={!samples.length}
        onClick={() => downloadText("laris_latency.csv", ["sample,latency_ms", ...samples.map((v, i) => `${i + 1},${v.toFixed(1)}`)].join("\n"))}
      >
        <Download /> Export samples
      </Button>
    </Section>
  );
}

function VideoClockSection() {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (ref.current) ref.current.textContent = (performance.now() % 100000).toFixed(0).padStart(5, "0");
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return (
    <Section
      title="Video latency clock (target 250 ms or less)"
      note="Point the vehicle camera at this clock, then photograph the screen showing both the clock and the live video. The difference is the glass-to-glass latency."
    >
      <Button variant={on ? "secondary" : "default"} onClick={() => setOn((v) => !v)}>
        {on ? "Stop clock" : "Start clock"}
      </Button>
      {on && <div ref={ref} className="code rounded-[var(--radius-panel)] bg-ink py-6 text-center text-7xl font-bold tracking-widest text-deep" />}
    </Section>
  );
}

function UsabilitySection() {
  const [entries, setEntries] = useState<UsabilityEntry[]>([]);
  useEffect(() => {
    const load = () => setEntries(readUsability());
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);
  const s = summarizeUsability(entries);
  const meanSetup = s.setupTimes.length ? s.setupTimes.reduce((a, b) => a + b, 0) / s.setupTimes.length : null;
  return (
    <Section title="Usability log (test 2.6.4.1)" note="Recorded automatically: setup time, finished tasks, crashes, disconnections and unplanned surfacings.">
      <Stats
        items={[
          ["Setup sessions", String(s.sessions)],
          ["Mean setup time", meanSetup === null ? "--" : formatDuration(meanSetup)],
          ["Tasks done", String(s.tasksDone)],
          ["Crashes", String(s.crashes)],
          ["Disconnections", String(s.disconnections)],
          ["Unplanned surfacings", String(s.unplannedSurfacings)],
        ]}
      />
      <div className="flex gap-2">
        <Button variant="secondary" disabled={!entries.length} onClick={() => downloadText("laris_usability.csv", usabilityCsv(entries))}>
          <Download /> Export CSV
        </Button>
        <Button
          variant="outline"
          disabled={!entries.length}
          onClick={() => {
            if (confirm("Clear the usability log on this laptop?")) {
              clearUsability();
              setEntries([]);
            }
          }}
        >
          <Trash2 /> Clear
        </Button>
      </div>
    </Section>
  );
}
