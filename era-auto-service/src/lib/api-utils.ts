import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { nestHttpFrame } from "@/lib/nest-http-context";
import {
  describeStaffCredentialRouteError,
  readSatelliteStaffSession,
  type SatelliteStaffSessionPayload,
  prismaStaffUserSubOrControlPlane,
} from "@era/satellite-kit";
import { isSatelliteBillingBlockedError } from "@era/satellite-kit/billing/gate";
import { requireAutoSatellite, IndustryModuleInactiveError } from "@/lib/auto-module-gate";
import { prisma } from "@/lib/prisma";
import { assertApiRouteGrant, PermissionDeniedError } from "@/lib/auth/require";
import type { RoleGrantRow } from "@/lib/auth/permission-catalog";
import { grantsForUser, ROLE_GRANT_SELECT } from "@/lib/auth/auto-permission.service";

/** Same value as the kit `ERA_PATHNAME_HEADER`; the staff middleware overwrites any client copy. */
const PATHNAME_HEADER = "x-era-pathname";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function handleRouteError(err: unknown) {
  const staffCredential = describeStaffCredentialRouteError(err);
  if (staffCredential) {
    return NextResponse.json(staffCredential.body, { status: staffCredential.status });
  }
  if (isSatelliteBillingBlockedError(err)) {
    return NextResponse.json(
      { error: err.message, code: err.code, billingStatus: err.billingStatus },
      { status: err.status },
    );
  }
  if (err && typeof err === "object" && "issues" in err) {
    return jsonError("Validation failed", 400);
  }
  if (err instanceof IndustryModuleInactiveError) {
    return jsonError(err.message, err.status ?? 403);
  }
  if (err instanceof Error && err.name === "IndustryModuleInactiveError") {
    const status =
      "status" in err && typeof (err as { status?: number }).status === "number"
        ? (err as { status: number }).status
        : 403;
    return jsonError(err.message, status);
  }
  if (err instanceof Error && (err.name === "UnauthorizedError" || err.name === "PermissionDeniedError")) {
    return jsonError(err.message, err.name === "UnauthorizedError" ? 401 : 403);
  }
  const msg = err instanceof Error ? err.message : "Internal error";
  return jsonError(msg, 500);
}

export type StaffSession = SatelliteStaffSessionPayload & { permissions: string[] };

async function sessionStores(): Promise<{
  cookieStore: Awaited<ReturnType<typeof cookies>>;
  headerStore: Awaited<ReturnType<typeof headers>>;
}> {
  try {
    return { cookieStore: await cookies(), headerStore: await headers() };
  } catch {
    const frame = nestHttpFrame();
    if (!frame) throw new Error("No request context");
    return {
      cookieStore: frame.cookies as Awaited<ReturnType<typeof cookies>>,
      headerStore: frame.headers as Awaited<ReturnType<typeof headers>>,
    };
  }
}

/**
 * Staff session: org from the signed token, active user row, module gate, then
 * the grant for this API path from the role row (AS-RBAC-01).
 */
async function loadSatelliteSessionFromStores(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
  headerStore: Awaited<ReturnType<typeof headers>>,
  assertRouteGrant: boolean,
): Promise<StaffSession | null> {
  const staff = await readSatelliteStaffSession({
    cookies: cookieStore,
    headers: headerStore,
    loadUser: async ({ sub, organizationId }) => {
      const user = await prisma.user.findFirst({
        where: {
          organizationId,
          ...prismaStaffUserSubOrControlPlane(sub),
        },
        select: {
          organizationId: true,
          status: true,
          sessionVersion: true,
          login: true,
          email: true,
          role: { select: ROLE_GRANT_SELECT },
        },
      });
      return user
        ? {
            organizationId: user.organizationId,
            active: user.status === "ACTIVE",
            sessionVersion: user.sessionVersion,
            login: user.login,
            email: user.email,
            role: user.role as RoleGrantRow | null,
          }
        : null;
    },
  });
  if (!staff) return null;
  await requireAutoSatellite(staff.session.organizationId);
  const role = staff.user.role ?? null;
  const session: StaffSession = {
    ...staff.session,
    role: role?.code ?? staff.session.role,
    permissions: grantsForUser({
      login: staff.user.login ?? staff.session.login,
      email: staff.user.email ?? staff.session.email,
      role,
      isOwner: staff.session.isOwner === true,
      pin: staff.session.pin === true,
    }),
  };
  if (assertRouteGrant) {
    assertApiRouteGrant(session, headerStore.get(PATHNAME_HEADER), headerStore.get("x-era-method"));
  }
  return session;
}

/** Staff session with API route-grant door (AS-RBAC-01). */
export async function getSatelliteSession(): Promise<StaffSession | null> {
  try {
    const { cookieStore, headerStore } = await sessionStores();
    return await loadSatelliteSessionFromStores(cookieStore, headerStore, true);
  } catch (err) {
    if (err instanceof PermissionDeniedError || err instanceof IndustryModuleInactiveError) {
      throw err;
    }
    return null;
  }
}

/**
 * Session for optional tenant bind on public/auth/S2S routes — skips the
 * permission-catalog assertion so an existing cookie does not turn login into 403.
 */
export async function getSatelliteSessionForOptionalTenantBind(): Promise<StaffSession | null> {
  try {
    const { cookieStore, headerStore } = await sessionStores();
    return await loadSatelliteSessionFromStores(cookieStore, headerStore, false);
  } catch (err) {
    if (err instanceof IndustryModuleInactiveError) throw err;
    return null;
  }
}
