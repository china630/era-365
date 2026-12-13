"use client";

import { useTranslations } from "next-intl";
import { CARD_CONTAINER_CLASS, TEXT_MUTED_CLASS } from "@era/satellite-kit/ui";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import { CronNightJobsPanel } from "@/components/admin/CronNightJobsPanel";
import { ProcedureDayClosePanel } from "@/components/admin/ProcedureDayClosePanel";

/** One card: night cron schedule, then the SuperAdmin manual close. */
export function NoShowDayCloseCard() {
  const t = useTranslations("adminSettings");
  const { auth, loading } = useClinicAuth();
  const showManual = !loading && auth?.isPlatformSuperAdmin === true;

  return (
    <section className={`${CARD_CONTAINER_CLASS} space-y-4 p-4`}>
      <div>
        <h2 className="text-base font-semibold">{t("noShowDayCloseTitle")}</h2>
        <p className={`${TEXT_MUTED_CLASS} mt-1 text-sm`}>{t("noShowDayCloseHint")}</p>
      </div>
      <CronNightJobsPanel embedded />
      {showManual ? (
        <div className="border-t border-[#D5DADF] pt-4">
          <ProcedureDayClosePanel embedded />
        </div>
      ) : null}
    </section>
  );
}
