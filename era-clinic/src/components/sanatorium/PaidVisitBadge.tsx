"use client";

import { bakuDateDisplay } from "@/lib/baku-day";

export type PaidVisitBadgeView = {
  kind: "ACTIVE" | "EXPIRING" | "AWAITING" | "EXPIRED";
  practitionerId: string;
  doctorName: string;
  validUntilYmd: string | null;
  paidAtYmd: string | null;
  daysLeft: number | null;
  usedVisitsCount: number;
};

const TONE: Record<PaidVisitBadgeView["kind"], string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-900",
  EXPIRING: "border-amber-200 bg-amber-50 text-amber-900",
  AWAITING: "border-orange-200 bg-orange-50 text-orange-900",
  EXPIRED: "border-slate-300 bg-slate-50 text-slate-700",
};

export function PaidVisitBadge({
  badge,
  labels,
}: {
  badge: PaidVisitBadgeView;
  labels: {
    active: string;
    awaiting: string;
    expired: string;
    tooltip: string;
  };
}) {
  const until = badge.validUntilYmd ? bakuDateDisplay(badge.validUntilYmd) : "";
  const text =
    badge.kind === "AWAITING"
      ? labels.awaiting
      : badge.kind === "EXPIRED"
        ? labels.expired.replace("{date}", until)
        : labels.active
            .replace("{doctor}", badge.doctorName)
            .replace("{date}", until);
  const title =
    badge.kind === "AWAITING"
      ? labels.awaiting
      : labels.tooltip
          .replace("{paid}", badge.paidAtYmd ? bakuDateDisplay(badge.paidAtYmd) : "—")
          .replace("{days}", badge.daysLeft != null ? String(badge.daysLeft) : "—")
          .replace("{count}", String(badge.usedVisitsCount));
  return (
    <span
      className={`inline-flex rounded border px-1.5 py-0.5 text-[0.625rem] ${TONE[badge.kind]}`}
      title={title}
    >
      {text}
    </span>
  );
}
