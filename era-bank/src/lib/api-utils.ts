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
import { prisma } from "@/lib/prisma";
import { permissionsForSession } from "@/lib/auth/bank-permission.service";
import {
  BankingEntitlementError,
  BankEngineError,
} from "@/lib/engine-client";
import {
  requireBankSatellite,
  IndustryModuleInactiveError,
} from "@/lib/bank-module-gate";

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
  if (err instanceof BankingEntitlementError) {
    return jsonError(err.message, 403);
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
  if (err instanceof BankEngineError) {
    return NextResponse.json(err.body ?? { error: err.message }, {
      status: err.status,
    });
  }
  if (err && typeof err === "object" && "issues" in err) {
    return jsonError("Validation failed", 400);
  }
  if (err instanceof Error) {
    const status =
      "status" in err && typeof (err as { status?: number }).status === "number"
        ? (err as { status: number }).status
        : undefined;
    if (err.message === "Unauthorized") {
      return jsonError(err.message, 401);
    }
    if (err.message.startsWith("Forbidden")) {
      return jsonError(err.message, 403);
    }
    if (status === 404 || status === 400) {
      return jsonError(err.message, status);
    }
    return jsonError(err.message, status ?? 500);
  }
  return jsonError("Internal error", 500);
}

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

async function loadBankStaffSession(
  enforceModuleGate: boolean,
): Promise<SatelliteStaffSessionPayload | null> {
  const { cookieStore, headerStore } = await sessionStores();
  const staff = await readSatelliteStaffSession({
    cookies: cookieStore,
    headers: headerStore,
    loadUser: async ({ sub, organizationId }) => {
      const user = await prisma.opsUser.findFirst({
        where: {
          organizationId,
          ...prismaStaffUserSubOrControlPlane(sub),
        },
        select: {
          organizationId: true,
          status: true,
          sessionVersion: true,
          opsRole: { select: { code: true, permissionsJson: true } },
        },
      });
      return user
        ? {
            organizationId: user.organizationId,
            active: user.status === "ACTIVE",
            sessionVersion: user.sessionVersion,
            opsRole: user.opsRole,
          }
        : null;
    },
  });
  if (!staff) return null;
  const { session, user } = staff;
  if (enforceModuleGate) {
    await requireBankSatellite(session.organizationId);
  }
  return { ...session, permissions: permissionsForSession(session, user.opsRole) };
}

/**
 * Staff session: org from the signed token, active OpsUser row, banking gate,
 * grants from the DB. No session → null (401); module off →
 * IndustryModuleInactiveError (403). Call once per handler, inside try.
 */
export async function getSatelliteSession(): Promise<SatelliteStaffSessionPayload | null> {
  try {
    return await loadBankStaffSession(true);
  } catch (err) {
    if (isSatelliteBillingBlockedError(err) || err instanceof IndustryModuleInactiveError) {
      throw err;
    }
    return null;
  }
}

/**
 * Session for optional tenant bind on public/auth/S2S routes — skips the banking
 * module gate so a stale cookie does not turn login into 403.
 */
export async function getSatelliteSessionForOptionalTenantBind(): Promise<SatelliteStaffSessionPayload | null> {
  try {
    return await loadBankStaffSession(false);
  } catch (err) {
    if (isSatelliteBillingBlockedError(err) || err instanceof IndustryModuleInactiveError) {
      throw err;
    }
    return null;
  }
}
