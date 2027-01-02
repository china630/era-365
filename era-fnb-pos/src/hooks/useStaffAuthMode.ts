"use client";

import { useEffect, useState } from "react";
import type { StaffAuthMode } from "@/lib/staff-auth-mode-shared";

const DEFAULT_MODE: StaffAuthMode = "card_or_pin";

export function useStaffAuthMode(): StaffAuthMode {
  const [mode, setMode] = useState<StaffAuthMode>(DEFAULT_MODE);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        const raw = me?.staffAuthMode;
        if (raw === "card_and_pin" || raw === "card_or_pin") setMode(raw);
      })
      .catch(() => undefined);
  }, []);

  return mode;
}