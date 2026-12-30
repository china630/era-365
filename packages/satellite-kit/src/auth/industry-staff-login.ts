import { z } from "zod";
import { enterSatelliteTenant } from "../tenancy/satellite-tenant-context";
import {
  findUserByCredential,
  verifySatelliteUserPassword,
  type SatelliteUserRecord,
} from "./login-user";
import { ORG_NO_RE } from "./resolve-login-org";
import { readStaffLoginBody, readStaffLoginJson, resolveStaffLoginTenant } from "./staff-login-org";
import type { KitHeaderSource } from "../http/kit-call";
import { staffLoginInvalidBodyError } from "./staff-login-validation";

const bodySchema = z
  .object({
    login: z.string(),
    password: z.string(),
    /** Required unless the host already names the organization. */
    orgNo: z.string().regex(ORG_NO_RE).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.login.trim()) {
      ctx.addIssue({ code: "custom", message: "login required", path: ["login"] });
    }
    if (!data.password.trim()) {
      ctx.addIssue({ code: "custom", message: "password required", path: ["password"] });
    }
  });

export type OpenedStaffLogin =
  | { ok: true; login: string; password: string; organizationId: string }
  | {
      ok: false;
      status: 400 | 401 | 429;
      error: string;
      code?: string;
    };

export type IndustryStaffLoginResult =
  | { ok: true; user: SatelliteUserRecord; organizationId: string }
  | { ok: false; status: 400 | 401 | 429; error: string; code?: string };

/**
 * Shared staff-login prefix: JSON, then orgNo → UUID.
 * Does not enter the tenant. `enterWith` does not survive the return to the
 * caller, so the function that queries Prisma must call `enterSatelliteTenant`
 * itself immediately before that query.
 */
export async function openStaffLogin(input: {
  request?: Request;
  headers?: KitHeaderSource;
  body?: unknown;
  isShared: boolean;
  satelliteKey?: string;
}): Promise<OpenedStaffLogin> {
  if (!input.request && !input.headers) {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }
  const rawBody = input.request
    ? await readStaffLoginJson(input.request)
    : readStaffLoginBody(input.body);
  if (!rawBody.ok) {
    return { ok: false, status: rawBody.status, error: rawBody.error };
  }
  const body = bodySchema.safeParse(rawBody.raw);
  if (!body.success) {
    const invalid = staffLoginInvalidBodyError();
    return {
      ok: false,
      status: invalid.status,
      error: invalid.error,
      code: invalid.code,
    };
  }
  const source: Request | KitHeaderSource = input.headers ?? (input.request as Request);
  const tenant = await resolveStaffLoginTenant({
    orgNo: body.data.orgNo,
    isShared: input.isShared,
    request: source,
    satelliteKey: input.satelliteKey,
  });
  if (!tenant.ok) {
    return { ok: false, status: tenant.status, error: tenant.error };
  }
  const organizationId = tenant.organizationId?.trim() || "";
  if (!organizationId) {
    return { ok: false, status: 400, error: "orgNo is required" };
  }
  return {
    ok: true,
    login: body.data.login,
    password: body.data.password,
    organizationId,
  };
}

/**
 * Industry `User` login. Enters the tenant in this function, then finds the
 * credential inside that org and checks the password. The satellite route
 * keeps session, roles, and cookies.
 */
export async function authenticateIndustryStaffLogin(input: {
  request?: Request;
  headers?: KitHeaderSource;
  body?: unknown;
  prisma: unknown;
  isShared: boolean;
  satelliteKey?: string;
}): Promise<IndustryStaffLoginResult> {
  const opened = await openStaffLogin(input);
  if (!opened.ok) return opened;
  enterSatelliteTenant({ organizationId: opened.organizationId });
  const user = await findUserByCredential(input.prisma, opened.login, opened.organizationId);
  if (!(await verifySatelliteUserPassword(opened.password, user)) || !user) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }
  return { ok: true, user, organizationId: user.organizationId };
}
