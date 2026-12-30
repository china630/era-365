"use client";

import StaffCardSwitch from "@/components/access-card/StaffCardSwitch";

export default function StaffCardSwitchHost({ pinSession }: { pinSession: boolean }) {
  if (!pinSession) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80]">
      <div className="pointer-events-auto">
        <StaffCardSwitch pinSession={pinSession} />
      </div>
    </div>
  );
}