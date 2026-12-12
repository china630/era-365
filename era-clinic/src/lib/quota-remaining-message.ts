import type { QuotaRemainingDetail } from "@/domain/sanatorium/package-quota-remaining";

function asDetail(row: unknown): QuotaRemainingDetail | null {
  if (!row || typeof row !== "object") return null;
  const rec = row as Record<string, unknown>;
  const procedureCode = typeof rec.procedureCode === "string" ? rec.procedureCode.trim() : "";
  if (!procedureCode) return null;
  const procedureName =
    typeof rec.procedureName === "string" && rec.procedureName.trim()
      ? rec.procedureName.trim()
      : procedureCode;
  const quotaCode =
    typeof rec.quotaCode === "string" && rec.quotaCode.trim() ? rec.quotaCode.trim() : procedureCode;
  const remaining = typeof rec.remaining === "number" && Number.isFinite(rec.remaining) ? rec.remaining : 0;
  const quotaTotal =
    typeof rec.quotaTotal === "number" && Number.isFinite(rec.quotaTotal) ? rec.quotaTotal : remaining;
  return { procedureCode, procedureName, quotaCode, remaining, quotaTotal };
}

/** Structured 409 QUOTA_REMAINING lines, from `quotaLines` or the top-level fields. */
export function readQuotaRemainingLines(body: unknown): QuotaRemainingDetail[] {
  if (!body || typeof body !== "object") return [];
  const rec = body as Record<string, unknown>;
  const nested = rec.data && typeof rec.data === "object" ? (rec.data as Record<string, unknown>) : null;
  const source = nested && (nested.quotaLines || nested.procedureCode) ? nested : rec;
  if (Array.isArray(source.quotaLines)) {
    const lines = source.quotaLines.map(asDetail).filter((row): row is QuotaRemainingDetail => row != null);
    if (lines.length > 0) return lines;
  }
  const one = asDetail(source);
  return one ? [one] : [];
}

export function formatQuotaRemainingError(
  body: unknown,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const lines = readQuotaRemainingLines(body);
  if (lines.length === 0) {
    return t("packageAssignQuotaRemaining", { name: "—", remaining: 0, quotaTotal: 0 });
  }
  return lines
    .map((line) =>
      t("packageAssignQuotaRemaining", {
        name: line.procedureName || line.procedureCode,
        remaining: line.remaining,
        quotaTotal: line.quotaTotal,
      }),
    )
    .join("\n");
}
