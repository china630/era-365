import { z } from "zod";

/** Canonical staff session services per ADR unified-auth-and-sessions §3.1 */
export const STAFF_SESSION_SERVICE_KEYS = [
  "orchestrator",
  "finance_core",
  "industry_hotel_pms",
  "industry_clinic",
  "industry_fnb_pos",
  "industry_retail",
  "industry_logistics",
  "industry_construction",
  "industry_crm",
  "industry_auto_service",
  "industry_wholesale",
  "industry_banking",
] as const;

export type StaffSessionServiceKey = (typeof STAFF_SESSION_SERVICE_KEYS)[number];

const serviceKeySchema = z.enum(STAFF_SESSION_SERVICE_KEYS);

const SESSION_COOKIE_BY_SERVICE: Record<StaffSessionServiceKey, string> = {
  orchestrator: "era_orchestrator_session",
  finance_core: "era_finance_session",
  industry_hotel_pms: "era_hotel_session",
  industry_clinic: "era_clinic_session",
  industry_fnb_pos: "era_fnb_session",
  industry_retail: "era_retail_session",
  industry_logistics: "era_logistics_session",
  industry_construction: "era_construction_session",
  industry_crm: "era_crm_session",
  industry_auto_service: "era_auto_service_session",
  industry_wholesale: "era_wholesale_session",
  industry_banking: "era_bank_session",
};

/** httpOnly cookie name `era_<service>_session` per ADR §3.1 */
export function staffSessionCookieName(service: StaffSessionServiceKey): string {
  return SESSION_COOKIE_BY_SERVICE[service];
}

export type StaffSessionJwtClaims = {
  /** Orchestrator `User.id` UUID */
  sub: string;
  email: string;
  organizationId: string;
  role: string;
  roles: string[];
  isOwner: boolean;
  financeRole?: string;
  permissions: string[];
  /** Invalidates sessions after password reset / force change */
  sessionVersion: number;
};

export const staffSessionJwtClaimsSchema = z.object({
  sub: z.string().uuid(),
  email: z.string().email(),
  organizationId: z.string().uuid(),
  role: z.string().min(1),
  roles: z.array(z.string()),
  isOwner: z.boolean(),
  financeRole: z.string().optional(),
  permissions: z.array(z.string()),
  sessionVersion: z.number().int().nonnegative(),
});

export type StaffSessionCookieAttributes = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  maxAge?: number;
};

/** ADR §3.1 cookie attributes for staff session cookies. */
export function staffSessionCookieAttributes(options?: {
  maxAgeSec?: number;
  production?: boolean;
}): StaffSessionCookieAttributes {
  const production =
    options?.production ??
    (typeof process !== "undefined" && process.env.NODE_ENV === "production");
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: production,
    ...(options?.maxAgeSec != null ? { maxAge: options.maxAgeSec } : {}),
  };
}

export function parseStaffSessionServiceKey(
  value: string,
): StaffSessionServiceKey | null {
  const parsed = serviceKeySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export type OrchestratorMembershipDto = {
  organizationId: string;
  organizationName: string | null;
  role: string;
  isOwner: boolean;
  isHome?: boolean;
  operatingMode?: string | null;
  parentOrgId?: string | null;
  joinedAt?: string;
};

export const orchestratorMembershipDtoSchema = z.object({
  organizationId: z.string().uuid(),
  organizationName: z.string().nullable(),
  role: z.string(),
  isOwner: z.boolean(),
  isHome: z.boolean().optional(),
  operatingMode: z.string().nullable().optional(),
  parentOrgId: z.string().uuid().nullable().optional(),
  joinedAt: z.string().optional(),
});

export type VerifyStaffCredentialsRequest = {
  /** Login, phone, or email. */
  identifier?: string;
  /** Deprecated: use identifier. Kept for older callers. */
  email?: string;
  password: string;
  organizationId?: string;
};

export const verifyStaffCredentialsRequestSchema = z
  .object({
    identifier: z.string().min(1).optional(),
    email: z.string().email().optional(),
    password: z.string().min(1),
    organizationId: z.string().uuid().optional(),
  })
  .refine((v) => Boolean(v.identifier?.trim() || v.email?.trim()), {
    message: "identifier or email is required",
  });

export type VerifyStaffCredentialsResponse = {
  userId: string;
  email: string;
  sessionVersion: number;
  memberships: OrchestratorMembershipDto[];
  active: {
    organizationId: string | null;
    role: string | null;
    roles: string[];
    isOwner: boolean;
    permissions: string[];
    financeRole: string | null;
  };
};

export const verifyStaffCredentialsResponseSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  sessionVersion: z.number().int().nonnegative(),
  memberships: z.array(orchestratorMembershipDtoSchema),
  active: z.object({
    organizationId: z.string().uuid().nullable(),
    role: z.string().nullable(),
    roles: z.array(z.string()),
    isOwner: z.boolean(),
    permissions: z.array(z.string()),
    financeRole: z.string().nullable(),
  }),
});