"use client";

import { useState } from "react";

/**
 * A counter that rolls to its new number: the old number slides up and out,
 * the new one slides in (200 ms). Off under reduced motion.
 */
export function RollingValue({ value, className }: { value: string; className?: string }) {
  const [shown, setShown] = useState<{ cur: string; prev: string | null; n: number }>({ cur: value, prev: null, n: 0 });
  if (shown.cur !== value) setShown({ cur: value, prev: shown.cur, n: shown.n + 1 });
  return (
    <span className={`relative inline-flex overflow-hidden ${className ?? ""}`}>
      {shown.prev !== null && (
        <span key={`p${shown.n}`} className="roll-out absolute inset-0" aria-hidden>
          {shown.prev}
        </span>
      )}
      <span key={`c${shown.n}`} className={shown.n > 0 ? "roll-in" : undefined}>
        {shown.cur}
      </span>
    </span>
  );
}
