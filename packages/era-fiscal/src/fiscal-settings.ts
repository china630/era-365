/** Org-level Omnitech policy knobs synced from the orchestrator (defaults = Nafta). */

export type DepositFiscalMode = "ORDINARY_SALE" | "PREPAY_RECEIPT";

export type MixedTenderReceiptMode = "PER_TENDER" | "SINGLE";

export type OrgFiscalSettings = {
  depositFiscalMode?: DepositFiscalMode;
  mixedTenderReceiptMode?: MixedTenderReceiptMode;
};

export const DEFAULT_ORG_FISCAL_SETTINGS: Required<OrgFiscalSettings> = {
  depositFiscalMode: "ORDINARY_SALE",
  mixedTenderReceiptMode: "PER_TENDER",
};

export function parseOrgFiscalSettings(raw: unknown): OrgFiscalSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  const out: OrgFiscalSettings = {};
  if (o.depositFiscalMode === "ORDINARY_SALE" || o.depositFiscalMode === "PREPAY_RECEIPT") {
    out.depositFiscalMode = o.depositFiscalMode;
  }
  if (o.mixedTenderReceiptMode === "PER_TENDER" || o.mixedTenderReceiptMode === "SINGLE") {
    out.mixedTenderReceiptMode = o.mixedTenderReceiptMode;
  }
  return out;
}

export function resolveOrgFiscalSettings(
  partial?: OrgFiscalSettings | null,
): Required<OrgFiscalSettings> {
  const p = partial ?? {};
  return {
    depositFiscalMode: p.depositFiscalMode ?? DEFAULT_ORG_FISCAL_SETTINGS.depositFiscalMode,
    mixedTenderReceiptMode:
      p.mixedTenderReceiptMode ?? DEFAULT_ORG_FISCAL_SETTINGS.mixedTenderReceiptMode,
  };
}