"use client";

import { useEffect, useState } from "react";
import { bakuTimeLabel } from "@era/satellite-kit/time";

type Props = {
  showInFooter?: boolean;
};

export default function NewModeClock({ showInFooter = false }: Props) {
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
  const visibility = showInFooter ? "inline" : "hidden xl:inline";
  return <span className={`text-xs tabular-nums text-[#7F8C8D] ${visibility}`}>{label}</span>;
}