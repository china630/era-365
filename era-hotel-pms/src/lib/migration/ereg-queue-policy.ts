/**
 * Desk tabs and who belongs on the migration queue.
 * Tabs reuse EregFunnelStatus. Portal code 0 (Aktiv deyil) is archive, not a new status.
 */

import type { EregFunnelStatus } from "@/lib/migration/ereg-funnel";

export const EREG_QUEUE_TABS = ["new", "waiting", "confirmed", "rejected", "archive"] as const;
export type EregQueueTab = (typeof EREG_QUEUE_TABS)[number];

const ALPHA2_TO_ALPHA3: Record<string, string> = {
  AZ: "AZE",
  TR: "TUR",
  DE: "DEU",
  RU: "RUS",
  GE: "GEO",
  KZ: "KAZ",
  UZ: "UZB",
  GB: "GBR",
  US: "USA",
  UA: "UKR",
  BY: "BLR",
  IR: "IRN",
  AE: "ARE",
  FR: "FRA",
  IT: "ITA",
  CN: "CHN",
  IN: "IND",
  PL: "POL",
};

/** ICAO 9303 alpha-3. AZ and AZE are both Azerbaijan. Unknown 2-letter codes stay unknown. */
export function toIcaoAlpha3(code: string | null | undefined): string | null {
  const raw = (code ?? "").trim().toUpperCase();
  if (!raw) return null;
  if (/^[A-Z]{3}$/.test(raw)) return raw;
  if (/^[A-Z]{2}$/.test(raw)) return ALPHA2_TO_ALPHA3[raw] ?? null;
  return null;
}

export function passportNationalityAlpha3(input: {
  guestNationality: string | null | undefined;
  documents: readonly { docType: string; nationality: string | null | undefined }[];
}): string | null {
  const travel = input.documents.filter((doc) => {
    const kind = doc.docType.trim().toUpperCase();
    return kind === "PASSPORT" || kind === "ID_CARD" || kind === "ID";
  });
  const ordered = [
    ...travel.filter((doc) => doc.docType.trim().toUpperCase() === "PASSPORT"),
    ...travel.filter((doc) => doc.docType.trim().toUpperCase() !== "PASSPORT"),
  ];
  for (const doc of ordered) {
    const code = toIcaoAlpha3(doc.nationality);
    if (code) return code;
  }
  return toIcaoAlpha3(input.guestNationality);
}

export function queueTabFor(
  status: EregFunnelStatus | null,
  portalStatusCode: number | null,
): EregQueueTab {
  if (portalStatusCode === 0 && status !== "TO_SEND") return "archive";
  switch (status) {
    case "SUBMITTED":
      return "waiting";
    case "ACTIVE":
      return "confirmed";
    case "REJECTED":
      return "rejected";
    case "TERMINATED":
    case "CANCELLED":
      return "archive";
    case "NEEDS_TERMINATION":
      if (portalStatusCode === 2 || portalStatusCode === 3) return "waiting";
      return "confirmed";
    case "TO_SEND":
    case null:
    default:
      return "new";
  }
}

/**
 * In-house guests who are not AZE. A missing scan stays on the queue with a flag.
 * NEEDS_TERMINATION stays after check-out so Bitirmək is still reachable.
 */
export function queueMembership(input: {
  inHouse: boolean;
  needsTermination: boolean;
  guestNationality: string | null | undefined;
  documents: readonly { docType: string; nationality: string | null | undefined }[];
  scanCount: number;
}): { include: boolean; missingPassportScan: boolean; nationalityAlpha3: string | null } {
  const nationalityAlpha3 = passportNationalityAlpha3(input);
  const missingPassportScan = input.scanCount <= 0;
  if (nationalityAlpha3 === "AZE") {
    return { include: false, missingPassportScan, nationalityAlpha3 };
  }
  if (!input.inHouse && !input.needsTermination) {
    return { include: false, missingPassportScan, nationalityAlpha3 };
  }
  return { include: true, missingPassportScan, nationalityAlpha3 };
}
