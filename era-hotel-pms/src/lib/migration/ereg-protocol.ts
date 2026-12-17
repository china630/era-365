/** ASP.NET MVC envelope and CSRF/cookie helpers for e-regv2.migration.gov.az */

export type EregFieldError = { Field: string; Message: string };

export type EregEnvelope<T> = {
  Success: boolean;
  Value: T;
  Errors: EregFieldError[];
  TotalItems?: number;
};

export class EregPortalError extends Error {
  readonly errors: EregFieldError[];
  readonly status: number;

  constructor(errors: EregFieldError[], status = 400) {
    super(errors.map((item) => item.Message).filter(Boolean).join("; ") || "Portal request failed");
    this.name = "EregPortalError";
    this.errors = errors;
    this.status = status;
  }
}

export class EregCookieJar {
  private readonly cookies = new Map<string, string>();

  absorb(setCookie: string | string[] | undefined | null): void {
    const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
    for (const raw of list) {
      for (const piece of raw.split(/,(?=[^;,]+=)/)) {
        const pair = piece.split(";")[0]?.trim();
        if (!pair) continue;
        const eq = pair.indexOf("=");
        if (eq <= 0) continue;
        this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }
  }

  header(): string {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.cookies);
  }

  restore(snapshot: Record<string, string>): void {
    this.cookies.clear();
    for (const [key, value] of Object.entries(snapshot)) this.cookies.set(key, value);
  }
}

export function parseCsrfToken(html: string): string | null {
  const patterns = [
    /name="__RequestVerificationToken"[^>]*value="([^"]+)"/i,
    /value="([^"]+)"[^>]*name="__RequestVerificationToken"/i,
    /name='__RequestVerificationToken'[^>]*value='([^']+)'/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function parseEregEnvelope<T>(raw: string, httpStatus: number): EregEnvelope<T> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new EregPortalError(
      [{ Field: "", Message: "Portal response is not JSON" }],
      httpStatus || 502,
    );
  }
  if (!json || typeof json !== "object") {
    throw new EregPortalError(
      [{ Field: "", Message: "Portal response is empty" }],
      httpStatus || 502,
    );
  }
  const row = json as Record<string, unknown>;
  const errors = Array.isArray(row.Errors)
    ? row.Errors.map((item) => {
        const err = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        return {
          Field: typeof err.Field === "string" ? err.Field : "",
          Message: typeof err.Message === "string" ? err.Message : "",
        };
      })
    : [];
  const success = row.Success === true;
  if (!success) {
    throw new EregPortalError(
      errors.length ? errors : [{ Field: "", Message: "Portal rejected the request" }],
      httpStatus >= 400 ? httpStatus : 400,
    );
  }
  return {
    Success: true,
    Value: row.Value as T,
    Errors: errors,
    TotalItems: typeof row.TotalItems === "number" ? row.TotalItems : undefined,
  };
}

export function headerList(
  value: string | string[] | undefined | null,
): string | string[] | undefined {
  if (value == null) return undefined;
  return value;
}
