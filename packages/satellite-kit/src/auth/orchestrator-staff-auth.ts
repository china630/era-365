import type {
  OrchestratorMembershipDto,
  VerifyStaffCredentialsResponse,
} from "@era/contracts";
import {
  orchestratorMembershipDtoSchema,
  verifyStaffCredentialsRequestSchema,
  verifyStaffCredentialsResponseSchema,
} from "@era/contracts";
import { z } from "zod";

export type OrchestratorStaffAuthClientOptions = {
  controlPlaneBaseUrl: string;
  serviceToken: string;
  fetchImpl?: typeof fetch;
};

function normalizeBase(base: string): string {
  return base.replace(/\/$/, "");
}

function bearerHeaders(serviceToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${serviceToken}`,
    "Content-Type": "application/json",
  };
}

export async function verifyStaffCredentialsWithOrchestrator(
  opts: OrchestratorStaffAuthClientOptions,
  body: {
    identifier?: string;
    email?: string;
    password: string;
    organizationId?: string;
  },
): Promise<VerifyStaffCredentialsResponse> {
  const parsed = verifyStaffCredentialsRequestSchema.parse(body);
  const payload = {
    ...parsed,
    identifier: parsed.identifier?.trim() || undefined,
    email: parsed.email?.trim().toLowerCase() || undefined,
  };
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${normalizeBase(opts.controlPlaneBaseUrl)}/internal/v1/auth/verify-credentials`,
    {
      method: "POST",
      headers: bearerHeaders(opts.serviceToken),
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `verify-credentials failed (${res.status})`);
  }
  const json: unknown = await res.json();
  return verifyStaffCredentialsResponseSchema.parse(json);
}

const membershipListSchema = z.array(orchestratorMembershipDtoSchema);

export async function listOrchestratorMemberships(
  opts: OrchestratorStaffAuthClientOptions & { accessToken: string },
): Promise<OrchestratorMembershipDto[]> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(`${normalizeBase(opts.controlPlaneBaseUrl)}/memberships`, {
    headers: { Authorization: `Bearer ${opts.accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`memberships failed (${res.status})`);
  }
  const json: unknown = await res.json();
  return membershipListSchema.parse(json);
}

export async function resolveOrchestratorStaffUserIdByEmail(
  opts: OrchestratorStaffAuthClientOptions,
  email: string,
): Promise<{ userId: string; sessionVersion: number }> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${normalizeBase(opts.controlPlaneBaseUrl)}/internal/v1/auth/resolve-staff-email`,
    {
      method: "POST",
      headers: bearerHeaders(opts.serviceToken),
      body: JSON.stringify({ email }),
    },
  );
  if (!res.ok) {
    throw new Error(`resolve-staff-email failed (${res.status})`);
  }
  const json = (await res.json()) as {
    userId?: string;
    id?: string;
    sessionVersion?: number;
  };
  const userId = json.userId ?? json.id;
  if (!userId) throw new Error("resolve-staff-email missing userId");
  return {
    userId,
    sessionVersion: json.sessionVersion ?? 0,
  };
}

const mintStaffCpSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

/** S2S mint Orchestrator staff JWTs for support / CP proxy (unified auth PR5). */
export async function mintStaffCpSessionTokens(
  opts: OrchestratorStaffAuthClientOptions & {
    userId: string;
    organizationId: string;
  },
): Promise<{ accessToken: string; refreshToken: string } | null> {
  const userId = opts.userId.trim();
  const organizationId = opts.organizationId.trim();
  if (!userId || !organizationId) return null;
  const fetchFn = opts.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(
      `${normalizeBase(opts.controlPlaneBaseUrl)}/internal/v1/auth/mint-staff-cp-session`,
      {
        method: "POST",
        headers: bearerHeaders(opts.serviceToken),
        body: JSON.stringify({ userId, organizationId }),
      },
    );
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return mintStaffCpSessionSchema.parse(json);
  } catch {
    return null;
  }
}

export async function syncStaffCredentialToControlPlane(
  opts: OrchestratorStaffAuthClientOptions,
  body: {
    userId: string;
    passwordHash: string;
    mode: "replace";
    label?: string;
  },
): Promise<void> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${normalizeBase(opts.controlPlaneBaseUrl)}/internal/v1/auth/sync-staff-credential`,
    {
      method: "POST",
      headers: bearerHeaders(opts.serviceToken),
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `sync-staff-credential failed (${res.status})`);
  }
}

export async function switchOrchestratorOrganization(
  opts: OrchestratorStaffAuthClientOptions & {
    accessToken: string;
    organizationId: string;
  },
): Promise<{
  accessToken: string;
  refreshToken?: string;
  claims: Record<string, unknown>;
}> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${normalizeBase(opts.controlPlaneBaseUrl)}/auth/switch-organization`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ organizationId: opts.organizationId }),
    },
  );
  if (!res.ok) {
    throw new Error(`switch-organization failed (${res.status})`);
  }
  return (await res.json()) as {
    accessToken: string;
    refreshToken?: string;
    claims: Record<string, unknown>;
  };
}