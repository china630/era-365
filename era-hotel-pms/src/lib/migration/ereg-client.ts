/**
 * HTTP client for https://e-regv2.migration.gov.az
 * Cookie jar + CSRF header on mutating calls + custom-source: 1 on every call.
 */

import {
  EregCookieJar,
  EregPortalError,
  parseCsrfToken,
  parseEregEnvelope,
  type EregEnvelope,
} from "@/lib/migration/ereg-protocol";

export const EREG_V2_ORIGIN = "https://e-regv2.migration.gov.az";
export const EREG_CUSTOM_SOURCE = "1";

export type TwoFactorProviderKind = "manual" | "email-forward" | "imap";

export type TwoFactorContext = { username: string };

/** Manual today. Email forwarding and IMAP can implement the same port later. */
export interface TwoFactorCodeProvider {
  readonly kind: TwoFactorProviderKind;
  provide(ctx: TwoFactorContext): Promise<string>;
}

export function manualTwoFactorProvider(code: string): TwoFactorCodeProvider {
  const trimmed = code.trim();
  return {
    kind: "manual",
    async provide() {
      if (!trimmed) {
        throw new EregPortalError([{ Field: "TwoFactorCode", Message: "Code is required" }]);
      }
      return trimmed;
    },
  };
}

export function unavailableTwoFactorProvider(
  kind: Exclude<TwoFactorProviderKind, "manual">,
): TwoFactorCodeProvider {
  return {
    kind,
    async provide() {
      throw new EregPortalError([
        {
          Field: "TwoFactorCode",
          Message: `${kind} code provider is not configured`,
        },
      ]);
    },
  };
}

export type EregWireResponse = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
};

export interface EregTransport {
  send(input: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string;
  }): Promise<EregWireResponse>;
}

export type EregApplicationPayload = Record<string, unknown>;

export type PortalApplicationRow = {
  statusCode: number | null;
  registrationId: string | null;
  appNumber: string | null;
  validUntil: string | null;
  daysRemain: number | null;
  terminationDate: string | null;
  rejectionReason: string | null;
  raw: Record<string, unknown>;
};

const MUTATING = new Set(["POST", "PUT", "PATCH"]);

const CATALOG_NAMES = [
  "Country",
  "Multiplicity",
  "ArrivalReason",
  "ApplicantPerson",
  "RelationType",
  "Gender",
  "Language",
] as const;

export class EregV2Client {
  readonly jar: EregCookieJar;
  csrf: string | null;
  readonly calls: Array<{ method: string; url: string; headers: Record<string, string>; body?: string }> =
    [];

  constructor(
    private readonly transport: EregTransport,
    private readonly baseUrl: string = EREG_V2_ORIGIN,
    jar?: EregCookieJar,
    csrf?: string | null,
  ) {
    this.jar = jar ?? new EregCookieJar();
    this.csrf = csrf ?? null;
  }

  private url(path: string): string {
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    return `${this.baseUrl.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<EregEnvelope<T>> {
    const verb = method.toUpperCase();
    const headers: Record<string, string> = {
      "custom-source": EREG_CUSTOM_SOURCE,
      Accept: "application/json, text/html;q=0.9",
    };
    const cookie = this.jar.header();
    if (cookie) headers.Cookie = cookie;
    let payload: string | undefined;
    if (MUTATING.has(verb)) {
      if (!this.csrf) {
        throw new EregPortalError([{ Field: "RequestVerificationToken", Message: "CSRF token is missing" }]);
      }
      headers.RequestVerificationToken = this.csrf;
      headers["Content-Type"] = "application/json";
      payload = body === undefined ? "{}" : JSON.stringify(body);
    }
    const url = this.url(path);
    this.calls.push({ method: verb, url, headers: { ...headers }, body: payload });
    const res = await this.transport.send({ method: verb, url, headers, body: payload });
    this.jar.absorb(res.headers["set-cookie"]);
    return parseEregEnvelope<T>(res.body, res.status);
  }

  async bootstrapCsrf(): Promise<string> {
    const url = this.url("/Security/SignIn");
    const headers: Record<string, string> = {
      "custom-source": EREG_CUSTOM_SOURCE,
      Accept: "text/html",
    };
    const cookie = this.jar.header();
    if (cookie) headers.Cookie = cookie;
    this.calls.push({ method: "GET", url, headers: { ...headers } });
    const res = await this.transport.send({ method: "GET", url, headers });
    this.jar.absorb(res.headers["set-cookie"]);
    const token = parseCsrfToken(res.body);
    if (!token) {
      throw new EregPortalError([{ Field: "RequestVerificationToken", Message: "Login page has no CSRF token" }]);
    }
    this.csrf = token;
    return token;
  }

  getCaptcha(requester: "registrationCaptcha" | "searchByDocCaptcha") {
    return this.request<string>("GET", `/Security/GetCaptchaImage?requester=${requester}`);
  }

  getTwoFactorEmail(input: { Username: string; Password: string; Remember: boolean; Captcha: string }) {
    return this.request<{ Status: number }>("POST", "/Security/GetTwoFactorEmail", input);
  }

  getTwoFactorEmailAgain(input: { Username: string }) {
    return this.request<unknown>("POST", "/Security/GetTwoFactorEmailAgain", input);
  }

  signIn(input: {
    Username: string;
    Password: string;
    Remember: boolean;
    Captcha: string;
    TwoFactorCode: string;
  }) {
    return this.request<unknown>("POST", "/Security/SignIn", input);
  }

  async signInWithProvider(input: {
    Username: string;
    Password: string;
    Remember: boolean;
    Captcha: string;
    provider: TwoFactorCodeProvider;
  }) {
    const code = await input.provider.provide({ username: input.Username });
    return this.signIn({
      Username: input.Username,
      Password: input.Password,
      Remember: input.Remember,
      Captcha: input.Captcha,
      TwoFactorCode: code,
    });
  }

  getCountries() {
    return this.request<unknown>("GET", "/Catalog/GetCountries");
  }

  getSystemCatalogsBatch() {
    return this.request<unknown>("POST", "/Catalog/GetSystemCatalogsBatch", {
      Catalogs: [...CATALOG_NAMES],
    });
  }

  addressesList() {
    return this.request<unknown>("GET", "/Main/AddressesList");
  }

  applicationsList(body: Record<string, unknown> = {}) {
    return this.request<unknown>("POST", "/Main/ApplicationsList", body);
  }

  saveApplication(payload: EregApplicationPayload) {
    return this.request<unknown>("POST", "/Main/SaveApplication", payload);
  }

  getApplicationDetails(body: { Id?: string; AppNumber?: string }) {
    return this.request<unknown>("POST", "/Main/GetApplicationDetails", body);
  }

  changeApplicationStatus(body: { Id: string; Status: 7 | 10; TerminationDate?: string }) {
    return this.request<unknown>("POST", "/Main/ChangeApplicationStatus", body);
  }

  async getApplicationEmailNotification(appNumber: string): Promise<string> {
    const url = this.url(
      `/Main/GetApplicationEmailNotification?appNumber=${encodeURIComponent(appNumber)}`,
    );
    const headers: Record<string, string> = {
      "custom-source": EREG_CUSTOM_SOURCE,
      Accept: "text/html, application/json",
    };
    const cookie = this.jar.header();
    if (cookie) headers.Cookie = cookie;
    this.calls.push({ method: "GET", url, headers: { ...headers } });
    const res = await this.transport.send({ method: "GET", url, headers });
    this.jar.absorb(res.headers["set-cookie"]);
    const trimmed = res.body.trim();
    if (trimmed.startsWith("{")) {
      const envelope = parseEregEnvelope<string>(res.body, res.status);
      return typeof envelope.Value === "string" ? envelope.Value : res.body;
    }
    if (res.status >= 400) {
      throw new EregPortalError(
        [{ Field: "appNumber", Message: "Notification was not returned" }],
        res.status,
      );
    }
    return res.body;
  }

  confirmEmailNotificationViewed(appNumber: string) {
    return this.request<unknown>("POST", "/Main/ConfirmEmailNotificationViewed", {
      AppNumber: appNumber,
    });
  }

  searchByDocument(body: { DocumentNumber: string; Captcha: string }) {
    return this.request<unknown>("POST", "/Main/getRegisteredPersonListByDocument", body);
  }
}

export function readPortalString(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

export function parseApplicationRow(raw: unknown): PortalApplicationRow | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const statusRaw = row.Status ?? row.StatusCode ?? row.status;
  const statusCode = typeof statusRaw === "number" ? statusRaw : Number(statusRaw);
  const daysRaw = row.DaysRemain ?? row.daysRemain;
  const days = typeof daysRaw === "number" ? daysRaw : Number(daysRaw);
  return {
    statusCode: Number.isFinite(statusCode) ? statusCode : null,
    registrationId: readPortalString(row, ["RegistrationId", "registrationId"]),
    appNumber: readPortalString(row, ["AppNumber", "ApplicationNumber", "Number", "Id"]),
    validUntil: readPortalString(row, ["ValidUntil", "validUntil"]),
    daysRemain: Number.isFinite(days) ? days : null,
    terminationDate: readPortalString(row, ["TerminationDate", "terminationDate"]),
    rejectionReason: readPortalString(row, ["RejectReason", "RejectionReason", "Comment", "Message"]),
    raw: row,
  };
}

export function parseApplicationList(value: unknown): PortalApplicationRow[] {
  const list = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as { Items?: unknown }).Items)
      ? ((value as { Items: unknown[] }).Items)
      : [];
  return list.map(parseApplicationRow).filter((row): row is PortalApplicationRow => row != null);
}

export function createFetchEregTransport(fetchImpl: typeof fetch = fetch): EregTransport {
  return {
    async send(input) {
      const res = await fetchImpl(input.url, {
        method: input.method,
        headers: input.headers,
        body: input.body,
        redirect: "manual",
      });
      const getSetCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
      const setCookie = typeof getSetCookie === "function" ? getSetCookie.call(res.headers) : res.headers.get("set-cookie") ?? undefined;
      return {
        status: res.status,
        headers: { "set-cookie": setCookie ?? undefined },
        body: await res.text(),
      };
    },
  };
}
