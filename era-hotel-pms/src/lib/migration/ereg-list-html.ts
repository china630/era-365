/**
 * Read-only HTML of https://e-regv2.migration.gov.az/Main/Index.
 * Parsing is tolerant: a missing column stays null. This module never signs in.
 */

import type { EregTransport } from "@/lib/migration/ereg-client";
import { EREG_CUSTOM_SOURCE } from "@/lib/migration/ereg-client";

export const PORTAL_PAGE_SIZES = [10, 20, 50, 100] as const;
export type PortalPageSize = (typeof PORTAL_PAGE_SIZES)[number];

export type EregListFetch =
  | { ok: true; html: string }
  | { ok: false; reason: "session-expired" | "transport" };

export type PortalListRow = {
  appNumber: string | null;
  registrationId: string | null;
  statusLabel: string | null;
  statusCode: number | null;
  dates: string | null;
  document: string | null;
  givenName: string | null;
  surname: string | null;
  address: string | null;
  validUntil: string | null;
  validDays: number | null;
  checkoutDate: string | null;
  notice: string | null;
  raw: Record<string, string>;
};

export interface EregPortalListClient {
  fetchIndex(query: { page: number; pageSize: number }): Promise<EregListFetch>;
  fetchDetail(appNumber: string): Promise<EregListFetch>;
}

const HEADER_KEYS: Array<{ key: keyof Omit<PortalListRow, "raw" | "statusCode" | "validDays" | "registrationId">; test: RegExp }> = [
  { key: "appNumber", test: /n[oö]mr|nomre|number|app/i },
  { key: "statusLabel", test: /^status$|status/i },
  { key: "dates", test: /tarix|date/i },
  { key: "document", test: /s[eə]n[eə]d|sened|document|passport/i },
  { key: "givenName", test: /^ad$|name|given/i },
  { key: "surname", test: /soyad|surname|famili/i },
  { key: "address", test: /[uü]nvan|unvan|address/i },
  { key: "validUntil", test: /etibarl/i },
  { key: "checkoutDate", test: /c[iı]xartma|cixartma|termination/i },
  { key: "notice", test: /bildiri/i },
];

function decode(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function cellText(html: string): string {
  return decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function fold(value: string): string {
  return value
    .toLocaleLowerCase("az")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .replace(/ə/g, "e");
}

/** Portal labels from the list and the Ətraflı page. Unknown text stays null. */
export function portalStatusFromLabel(label: string | null | undefined): number | null {
  const text = fold(label ?? "");
  if (!text) return null;
  if (text.includes("aktiv deyil") || text.includes("inactive")) return 0;
  if (text.includes("imtina")) return 4;
  if (text.includes("gozlen") || text.includes("pending") || text.includes("wait")) return 2;
  if (text.includes("yeni") || /\bnew\b/.test(text)) return 3;
  if (text.includes("legv") || text.includes("cancel")) return 7;
  if (text.includes("bitir") || text.includes("finished")) return 10;
  if (text.includes("aktiv") || text.includes("active")) return 1;
  const num = text.match(/\b(10|[0-4]|7)\b/);
  return num ? Number(num[1]) : null;
}

/** Free-text line under Status on Ətraflı, or the Bildiriş column. */
export function parseBildiris(htmlOrText: string | null | undefined): string | null {
  if (!htmlOrText) return null;
  const text = cellText(htmlOrText);
  const match = text.match(/bildiri[sş]\s*:\s*(.+)$/i);
  if (!match) return null;
  const reason = match[1]?.trim() ?? "";
  return reason.length ? reason : null;
}

function validParts(text: string | null): { validUntil: string | null; validDays: number | null } {
  if (!text) return { validUntil: null, validDays: null };
  const days = text.match(/\(\+\s*(-?\d+)\s*\)/);
  const dmy = text.match(/(\d{2})[./-](\d{2})[./-](\d{4})/);
  return {
    validUntil: dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : null,
    validDays: days ? Number(days[1]) : null,
  };
}

function headerKey(label: string): string | null {
  const folded = fold(label);
  if (folded.includes("cixartma") || folded.includes("cixartma")) return "checkoutDate";
  if (folded.includes("etibarl")) return "validUntil";
  if (folded.includes("bildiri")) return "notice";
  if (folded.includes("soyad") || folded.includes("surname") || folded.includes("famili")) return "surname";
  if (folded.includes("senad") || folded.includes("sened") || folded.includes("document") || folded.includes("passport")) {
    return "document";
  }
  if (folded.includes("unvan") || folded.includes("address")) return "address";
  if (folded.includes("tarix") || folded.includes("date")) return "dates";
  if (folded.includes("status")) return "statusLabel";
  if (folded.includes("nomr") || folded.includes("number") || folded.includes("app") || folded === "no") return "appNumber";
  if (folded === "ad" || folded.includes("given") || folded === "name") return "givenName";
  for (const item of HEADER_KEYS) {
    if (item.test.test(label)) return item.key;
  }
  return null;
}

function rowFromCells(
  headers: string[],
  cells: string[],
  attrs: string,
): PortalListRow | null {
  if (!cells.some((cell) => cell.length > 0)) return null;
  const raw: Record<string, string> = {};
  const picked: Partial<Record<string, string>> = {};
  cells.forEach((cell, index) => {
    const header = headers[index] ?? `col${index + 1}`;
    raw[header || `col${index + 1}`] = cell;
    const key = headerKey(header);
    if (key && cell) picked[key] = cell;
  });
  if (!headers.length) {
    const order = ["appNumber", "statusLabel", "dates", "document", "givenName", "surname", "address", "validUntil", "checkoutDate", "notice"];
    cells.forEach((cell, index) => {
      const key = order[index];
      if (key && cell) picked[key] = cell;
    });
  }
  const statusLabel = picked.statusLabel ?? null;
  const notice = parseBildiris(picked.notice) ?? parseBildiris(statusLabel) ?? parseBildiris(picked.notice ?? "");
  const validity = validParts(picked.validUntil ?? null);
  const attrApp = attrs.match(/data-app=["']([^"']+)["']/i)?.[1]?.trim() ?? null;
  const attrId = attrs.match(/data-id=["']([^"']+)["']/i)?.[1]?.trim() ?? null;
  return {
    appNumber: attrApp || picked.appNumber || null,
    registrationId: attrId,
    statusLabel,
    statusCode: portalStatusFromLabel(statusLabel),
    dates: picked.dates ?? null,
    document: picked.document ?? null,
    givenName: picked.givenName ?? null,
    surname: picked.surname ?? null,
    address: picked.address ?? null,
    validUntil: validity.validUntil,
    validDays: validity.validDays,
    checkoutDate: picked.checkoutDate ?? null,
    notice,
    raw,
  };
}

/** List table. Missing headers fall back to column order. A login page yields no rows. */
export function parsePortalIndexHtml(html: string): PortalListRow[] {
  const table = html.match(/<table\b[^>]*>([\s\S]*?)<\/table>/i);
  if (!table) return [];
  const head = table[1].match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i);
  const headers = head
    ? [...head[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((match) => cellText(match[1] ?? ""))
    : [];
  const body = table[1].match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? table[1];
  const rows: PortalListRow[] = [];
  for (const match of body.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...(match[2] ?? "").matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) =>
      cellText(cell[1] ?? ""),
    );
    if (!cells.length) continue;
    const row = rowFromCells(headers, cells, match[1] ?? "");
    if (row) rows.push(row);
  }
  return rows;
}

export function indexPageSessionExpired(status: number, body: string, location?: string | null): boolean {
  if (status === 401 || status === 403) return true;
  if (location && /sign-?in/i.test(location)) return true;
  const hasLogin = /\/Security\/SignIn/i.test(body) && /type=["']password["']/i.test(body);
  const hasRows = /<td\b/i.test(body);
  return hasLogin && !hasRows;
}

function locationHeader(headers: Record<string, string | string[] | undefined>): string | null {
  const value = headers.location ?? headers.Location;
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function httpPortalListClient(
  transport: EregTransport,
  baseUrl: string,
  cookieHeader: string | null,
): EregPortalListClient {
  const root = baseUrl.replace(/\/$/, "");
  async function get(url: string): Promise<EregListFetch> {
    const headers: Record<string, string> = {
      Accept: "text/html",
      "custom-source": EREG_CUSTOM_SOURCE,
    };
    if (cookieHeader) headers.Cookie = cookieHeader;
    const res = await transport.send({ method: "GET", url, headers });
    const location = locationHeader(res.headers);
    if (indexPageSessionExpired(res.status, res.body, location)) {
      return { ok: false, reason: "session-expired" };
    }
    if (res.status >= 400) return { ok: false, reason: "transport" };
    return { ok: true, html: res.body };
  }
  return {
    fetchIndex(query) {
      const page = Number.isFinite(query.page) && query.page > 0 ? Math.trunc(query.page) : 1;
      const size = PORTAL_PAGE_SIZES.includes(query.pageSize as PortalPageSize) ? query.pageSize : 20;
      return get(`${root}/Main/Index?page=${page}&pageSize=${size}`);
    },
    fetchDetail(appNumber) {
      return get(`${root}/Main/Details?appNumber=${encodeURIComponent(appNumber)}`);
    },
  };
}
