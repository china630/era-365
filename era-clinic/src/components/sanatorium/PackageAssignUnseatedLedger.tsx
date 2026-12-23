"use client";

import { TEXT_MUTED_CLASS } from "@era/satellite-kit/ui";
import {
  formatAssignDayVerdicts,
  formatPackageAssignMissLines,
  packageAssignMissReasonText,
  type AssignToastMiss,
} from "@/lib/package-assign-toasts";

/** Permanent bottom block: unseated procedures by day (post-Saxla), no manual-place actions. */
export function PackageAssignUnseatedLedger({
  misses,
  title,
  t,
}: {
  misses: AssignToastMiss[];
  title: string;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  if (!misses.length) return null;
  return (
    <div className="mt-auto shrink-0 border-t border-[#E8EEF4] bg-[#FFFBF8] pt-2">
      <p className="text-[12px] font-medium text-[#2C3E50]">{title}</p>
      <ul className="max-h-40 space-y-1.5 overflow-y-auto py-1 text-[12px]">
        {misses.map((miss, index) => {
          const dayText = formatAssignDayVerdicts(miss.days, t, {
            hitAttemptCap: miss.hitAttemptCap === true,
          });
          const reason =
            dayText ||
            packageAssignMissReasonText(miss.reason, (key) => t(key), {
              hitAttemptCap: miss.hitAttemptCap === true,
            });
          const who = miss.procedureName || miss.procedureCode || "—";
          const qty =
            typeof miss.qty === "number" && miss.qty > 1 ? ` (${miss.qty}×)` : "";
          const line = dayText
            ? `${who}${qty}: ${dayText}`
            : formatPackageAssignMissLines([miss], t) || `${who}${qty}: ${reason}`;
          return (
            <li key={`${who}-${miss.ymd ?? ""}-${index}`} className="rounded border border-[#F0E0D0] px-1.5 py-1 text-[#5C3A3A]">
              {line}
            </li>
          );
        })}
      </ul>
      <p className={`pb-1 text-[11px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignOutcomeQuotaHint")}</p>
    </div>
  );
}