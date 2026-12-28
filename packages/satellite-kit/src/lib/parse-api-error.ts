import { isRoleForbiddenPayload } from "../auth/role-forbidden";
import { STAFF_CREDENTIAL_ERROR_CODE } from "../auth/staff-credential-policy";

const ROLE_DENIED_TEXT = {
  en: "Your role does not include this action.",
  az: "Bu əməliyyata icazəniz yoxdur.",
  ru: "У вашей роли нет этого действия.",
} as const;

const STAFF_CREDENTIAL_POLICY_TEXT = {
  en: "Manager password must be at least 8 characters and cannot be a short numeric PIN (4–8 digits).",
  az: "Menecer şifrəsi ən azı 8 simvol olmalı və qısa rəqəmsal PIN (4–8 rəqəm) ola bilməz.",
  ru: "Пароль менеджера: не менее 8 символов, нельзя использовать короткий цифровой PIN (4–8 цифр).",
} as const;

function documentLocaleText(
  map: typeof ROLE_DENIED_TEXT | typeof STAFF_CREDENTIAL_POLICY_TEXT,
): string {
  if (typeof document === "undefined") return map.en;
  const html = document.documentElement.lang?.slice(0, 2);
  if (html === "az" || html === "ru" || html === "en") return map[html];
  const match = document.cookie.match(/(?:^|; )era_i18n_lang=([^;]+)/);
  const value = match?.[1] ? decodeURIComponent(match[1]) : "";
  if (value === "az" || value === "ru" || value === "en") return map[value];
  return map.en;
}

function roleDeniedText(): string {
  return documentLocaleText(ROLE_DENIED_TEXT);
}

function staffCredentialPolicyText(): string {
  return documentLocaleText(STAFF_CREDENTIAL_POLICY_TEXT);
}

function isStaffCredentialErrorPayload(record: Record<string, unknown>): boolean {
  const code = record.code;
  if (typeof code !== "string") return false;
  return (
    code === STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED ||
    code === STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK
  );
}

/** Parse NestJS / plain API error bodies into a single human-readable message. */
export function parseApiError(body: unknown, fallback = "Request failed"): string {
  if (body == null || body === "") return fallback;

  if (typeof body === "string") {
    const trimmed = body.trim();
    if (!trimmed) return fallback;
    try {
      return parseApiError(JSON.parse(trimmed), fallback);
    } catch {
      return trimmed;
    }
  }

  if (typeof body === "object") {
    const record = body as Record<string, unknown>;
    if (isRoleForbiddenPayload(record)) return roleDeniedText();
    if (isStaffCredentialErrorPayload(record)) return staffCredentialPolicyText();
    const message = record.message;
    if (typeof message === "string" && message.trim()) return message.trim();
    if (Array.isArray(message)) {
      const parts = message.filter(
        (m): m is string => typeof m === "string" && Boolean(m.trim()),
      );
      if (parts.length) return parts.join(". ");
    }
    if (typeof record.error === "string" && record.error.trim()) {
      const errText = record.error.trim();
      if (isStaffCredentialErrorPayload(record)) return staffCredentialPolicyText();
      try {
        const nested = JSON.parse(errText) as Record<string, unknown>;
        if (isStaffCredentialErrorPayload(nested)) return staffCredentialPolicyText();
      } catch {
        /* plain text */
      }
      return errText;
    }
    if (typeof record.detail === "string" && record.detail.trim()) return record.detail.trim();
  }

  return fallback;
}
