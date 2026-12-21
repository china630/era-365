"use client";

import { useEffect, useState } from "react";
import StaffCardSwitch from "@/components/access-card/StaffCardSwitch";

export default function StaffCardSwitchHost({ pinSession }: { pinSession: boolean }) {
  const [staff, setStaff] = useState<{ id: string; fullName: string }[]>([]);

  useEffect(() => {
    if (!pinSession) return;
    void fetch("/api/auth/terminal")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.staff)) setStaff(data.staff);
      })
      .catch(() => undefined);
  }, [pinSession]);

  if (!pinSession) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80]">
      <div className="pointer-events-auto">
        <StaffCardSwitch pinSession={pinSession} staff={staff} />
      </div>
    </div>
  );
}
