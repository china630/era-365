export type PayFiscalUiState =
  | { kind: "done"; receiptId?: string | null; qrPayload?: string | null }
  | { kind: "pending" }
  | { kind: "skipped"; reason: string }
  | { kind: "not_configured" }
  | { kind: "delegated_hotel" };

export function parsePayFiscalUi(payload: unknown): PayFiscalUiState {
  if (!payload || typeof payload !== "object") return { kind: "pending" };
  const body = payload as {
    fiscal?: {
      receiptId?: string | null;
      qrPayload?: string | null;
      driver?: string | null;
      skipped?: boolean;
    };
    slip?: { fiscalStatus?: string };
    status?: string;
  };
  const skipReason =
    (body.fiscal && "skipReason" in body.fiscal
      ? String((body.fiscal as { skipReason?: string }).skipReason ?? "")
      : "") || "";
  const status = skipReason || body.slip?.fiscalStatus || body.status || "";
  const upper = status.toUpperCase();
  if (upper === "DONE" || upper === "ISSUED" || upper === "OK") {
    return {
      kind: "done",
      receiptId: body.fiscal?.receiptId ?? null,
      qrPayload: body.fiscal?.qrPayload ?? null,
    };
  }
  if (upper === "NOT_CONFIGURED") return { kind: "not_configured" };
  if (upper === "DELEGATED_HOTEL" || upper.includes("HOTEL")) return { kind: "delegated_hotel" };
  if (body.fiscal?.skipped && skipReason) return { kind: "skipped", reason: skipReason };
  return { kind: "pending" };
}