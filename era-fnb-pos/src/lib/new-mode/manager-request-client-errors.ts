type ApprovalKey = "errorLineBlocked" | "errorCheckBlocked" | "errorTicketPending";

const CODE_KEYS: Record<string, ApprovalKey> = {
  MANAGER_REQUEST_LINE_BLOCKED: "errorLineBlocked",
  MANAGER_REQUEST_CHECK_BLOCKED: "errorCheckBlocked",
  MANAGER_REQUEST_PENDING: "errorTicketPending",
};

/** Map manager-request API error codes to localized approval strings. */
export function managerRequestApprovalErrorMessage(
  code: string | undefined,
  t: (key: ApprovalKey) => string,
): string | undefined {
  if (!code) return undefined;
  const key = CODE_KEYS[code];
  if (!key) return undefined;
  return t(key);
}