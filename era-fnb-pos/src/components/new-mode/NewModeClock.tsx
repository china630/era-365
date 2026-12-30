"use client";

import { useEffect, useState } from "react";
import { bakuTimeLabel } from "@era/satellite-kit/time";

export default function NewModeClock() {
  const [label, setLabel] = useState("");

  useEffect(() => {
    const tick = () => {
      const raw = bakuTimeLabel(new Date().toISOString());
      setLabel(raw.length >= 5 ? raw.slice(-5) : raw);
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (!label) return null;
  return <span className="hidden text-xs tabular-nums text-[#7F8C8D] xl:inline">{label}</span>;
}