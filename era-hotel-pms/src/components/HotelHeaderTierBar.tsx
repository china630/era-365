"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { HeaderTierUsageBar, type HeaderTierQuota } from "@era/satellite-kit/ui";

type BillingSnapshot = {
  tier?: string;
  quotas?: {
    invoicesThisMonth?: { current?: number; max?: number | null };
    employees?: { current?: number; max?: number | null };
  };
};

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
export function HotelHeaderStatus() {
  const t = useTranslations("header");
  const [label, setLabel] = useState("");

  useEffect(() => {
    const tick = () => setLabel(bakuTimeLabel(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <time
      data-era-slot="status"
      dateTime={label || undefined}
      aria-label={t("statusClock")}
      className="hidden h-9 shrink-0 items-center px-1 text-[0.8125rem] font-medium tabular-nums text-[#34495E] sm:flex"
    >
      {label}
    </time>
  );
}

function HotelHeaderQuotas() {
  const t = useTranslations("header");
  const [snapshot, setSnapshot] = useState<BillingSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/platform/billing-snapshot")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as BillingSnapshot;
      })
      .then((data) => {
        if (!cancelled) setSnapshot(data);
      })
      .catch(() => {
        if (!cancelled) setSnapshot(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!snapshot?.tier) return null;

  const quotas: HeaderTierQuota[] = [
    {
      key: "invoices",
      label: t("invoicesQuota", { defaultValue: "Invoices" }),
      current: snapshot.quotas?.invoicesThisMonth?.current ?? 0,
      max: snapshot.quotas?.invoicesThisMonth?.max ?? null,
    },
    {
      key: "employees",
      label: t("employeesQuota", { defaultValue: "Staff" }),
      current: snapshot.quotas?.employees?.current ?? 0,
      max: snapshot.quotas?.employees?.max ?? null,
    },
  ];

  return <HeaderTierUsageBar tier={String(snapshot.tier).toUpperCase()} quotas={quotas} />;
}

/** Tier slot. Edition comes from `/api/auth/me`; quotas stay inside the same slot. */
export function HotelHeaderPlan({ edition }: { edition: string | null }) {
  const t = useTranslations("header");
  const label = edition?.trim() || t("planTier");
  return (
    <div
      data-era-slot="plan"
      className="hidden h-9 min-w-0 shrink-0 items-center gap-2 sm:flex"
      title={t("planTier")}
    >
      <span className="inline-flex shrink-0 items-center rounded-md border border-[#2980B9]/15 bg-[#EBEDF0] px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-[#34495E]">
        {label}
      </span>
      <HotelHeaderQuotas />
    </div>
  );
}
