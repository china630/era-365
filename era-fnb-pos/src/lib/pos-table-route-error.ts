import type { RouteErrorResult } from "@/lib/api-utils";
import { isPosTableOutletCodeConflict, TABLE_DUPLICATE_CODE } from "@/lib/pos-table-errors";

/** Map table mutation errors for POST/PATCH table routes only (not global api-utils). */
export function describeTableRouteError(err: unknown): RouteErrorResult | null {
  if (isPosTableOutletCodeConflict(err)) {
    return {
      status: 409,
      body: { error: "Table code already exists in this outlet", code: TABLE_DUPLICATE_CODE },
    };
  }
  if (err instanceof Error) {
    const appCode = (err as Error & { code?: unknown }).code;
    if (appCode === TABLE_DUPLICATE_CODE) {
      return { status: 409, body: { error: err.message, code: TABLE_DUPLICATE_CODE } };
    }
  }
  return null;
}