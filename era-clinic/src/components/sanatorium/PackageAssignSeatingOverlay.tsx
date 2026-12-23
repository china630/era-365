"use client";

import { useEffect, useState } from "react";

export function PackageAssignSeatingOverlay({
  open,
  budgetMs,
  t,
  zClass = "z-[450]",
  seatingContinued = false,
}: {
  open: boolean;
  budgetMs: number;
  t: (key: string, values?: Record<string, string | number>) => string;
  zClass?: string;
  /** From server when a seating pass retried after the first pass. */
  seatingContinued?: boolean;
}) {
  const [remainMs, setRemainMs] = useState(budgetMs);

  useEffect(() => {
    if (!open) {
      setRemainMs(budgetMs);
      return;
    }
    const endsAt = Date.now() + budgetMs;
    const tick = () => setRemainMs(Math.max(0, endsAt - Date.now()));
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [open, budgetMs]);

  if (!open) return null;

  const label = seatingContinued ? t("packageAssignSeatingContinued") : t("packageAssignSeatingActive");
  const seconds = Math.max(0, Math.ceil(remainMs / 1000));

  return (
    <div
      className={`pointer-events-auto absolute inset-0 flex items-center justify-center bg-white/80 ${zClass}`}
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex max-w-sm flex-col items-center gap-2 rounded-lg border border-[#D0DCE8] bg-white px-6 py-5 shadow-md">
        {motionDots()}
        <p className="text-center text-[14px] font-medium text-[#2C3E50]">{label}</p>
        <p className={`text-center text-[12px] text-[#5A6B7D]`}>
          {t("packageAssignSeatingCountdown", { seconds })}
        </p>
      </div>
    </div>
  );
}

function motionDots() {
  return (
    <div className="flex gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#3B6EA5]"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}