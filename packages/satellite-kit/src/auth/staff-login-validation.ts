export const STAFF_LOGIN_INVALID_BODY = "STAFF_LOGIN_INVALID_BODY" as const;

export function staffLoginInvalidBodyError(): {
  ok: false;
  status: 400;
  error: string;
  code: typeof STAFF_LOGIN_INVALID_BODY;
} {
  return {
    ok: false,
    status: 400,
    error: "Invalid login request",
    code: STAFF_LOGIN_INVALID_BODY,
  };
}

export function staffLoginFailureJsonBody(input: {
  error: string;
  code?: string;
}): Record<string, unknown> {
  if (input.code) {
    return { error: input.error, code: input.code };
  }
  return { error: input.error };
}