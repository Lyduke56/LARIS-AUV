"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Press and hold to confirm (THEME.md 10.5). Surface: a lighter fill rises
 * from the bottom over 1 s, like the vehicle rising. End dive: the fill
 * sweeps left to right over 1.5 s. Letting go drains it back over 200 ms.
 * When full, the device vibrates once (30 ms) where supported. Works with
 * pointer, touch and keyboard (hold Space or Enter). The fill still runs
 * under reduced motion, because it shows the operator's own input.
 */
export function HoldButton({
  onConfirm,
  holdMs = 1000,
  direction = "right",
  disabled,
  className,
  fillClassName = "bg-white/20",
  children,
  hint = "Hold to confirm",
  label,
}: {
  onConfirm: () => void;
  holdMs?: number;
  direction?: "up" | "right";
  disabled?: boolean;
  className?: string;
  fillClassName?: string;
  children: React.ReactNode | ((full: boolean) => React.ReactNode);
  hint?: string;
  label?: string; // accessible name
}) {
  const [holding, setHolding] = useState(false);
  const [full, setFull] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const release = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    setFull(false);
  };

  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      setFull(true);
      try {
        navigator.vibrate?.(30);
      } catch {
        // not supported
      }
      onConfirm();
    }, holdMs);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const up = direction === "up";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label ? `${label}. ${hint}` : typeof children === "string" ? `${children}. ${hint}` : undefined}
      title={hint}
      onPointerDown={start}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") release();
      }}
      onBlur={release}
      onContextMenu={(e) => e.preventDefault()}
      className={cn("relative overflow-hidden select-none touch-none disabled:cursor-not-allowed disabled:opacity-45", className)}
    >
      <span
        aria-hidden
        className={cn("absolute inset-0", fillClassName)}
        style={{
          transformOrigin: up ? "bottom" : "left",
          transform: holding ? "scale(1, 1)" : up ? "scale(1, 0)" : "scale(0, 1)",
          transition: holding ? `transform ${holdMs}ms linear` : "transform 200ms var(--ease-drain)",
        }}
      />
      <span className="relative flex items-center justify-center gap-2">{typeof children === "function" ? children(full) : children}</span>
    </button>
  );
}
