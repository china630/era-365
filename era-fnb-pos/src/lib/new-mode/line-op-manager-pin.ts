import { FnbApiError } from "@/lib/api/client";

export type LineOpKind = "VOID" | "IKRAM" | "ZAY";

export function lineOpErrorCode(err: unknown): string | undefined {
  if (err instanceof FnbApiError) return err.body.code;
  return (err as { code?: string }).code;
}

/** Open manager PIN before call (IKRAM/ZAY always; VOID when reason requires manager). */
export function lineOpNeedsManagerPinUpfront(
  op: LineOpKind,
  reason?: { requiresManager?: boolean | null },
): boolean {
  if (op === "IKRAM" || op === "ZAY") return true;
  if (op === "VOID") return reason?.requiresManager === true;
  return false;
}

export function lineOpNeedsManagerPinFromError(err: unknown): boolean {
  return lineOpErrorCode(err) === "MANAGER_PIN_REQUIRED";
}