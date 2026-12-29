/** Jest stub — kit barrel pulls jose ESM under CJS Jest. */
const als: { organizationId?: string } = {};

export function satelliteOrganizationId(): string {
  return process.env.ERA_SATELLITE_ORGANIZATION_ID || "test-org";
}

/** Jest stand-in for the kit guard used by tenant-scoped raw SQL. */
export function assertTenantRawOrganizationId(organizationId: string): string {
  const id = organizationId?.trim() ?? "";
  if (!id || id === "unbound" || id === "demo-org" || id === "demo-clinic-org" || id === "demo-bank-org-001") {
    throw new Error("organizationId is required for tenant-scoped raw SQL");
  }
  return id;
}

export function resolveSatelliteOrganizationId(opts?: {
  allowFallback?: boolean;
}): { organizationId: string; source: string } {
  const id =
    als.organizationId ||
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    (opts?.allowFallback ? "" : "");
  if (!id) throw new Error("unbound");
  return { organizationId: id, source: "mock" };
}

export function enterSatelliteTenant(ctx: { organizationId?: string }): void {
  als.organizationId = ctx.organizationId?.trim() || undefined;
}

export function resolveSatelliteTenantOrgId(): string | null {
  if (als.organizationId) return als.organizationId;
  const bind = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim();
  return bind || "test-org";
}

export function getSatelliteTenantContext():
  | { organizationId?: string }
  | undefined {
  return als.organizationId ? { organizationId: als.organizationId } : undefined;
}

export function runWithSatelliteTenant<T>(
  ctx: { organizationId?: string },
  fn: () => T,
): T {
  const prev = als.organizationId;
  als.organizationId = ctx.organizationId?.trim() || undefined;
  try {
    return fn();
  } finally {
    als.organizationId = prev;
  }
}

export async function runCronForEachTenant<T>(
  opts: {
    fetchPoolOrganizationIds?: () => Promise<string[]>;
  },
  work: (organizationId: string) => Promise<T>,
): Promise<
  { ok: true; results: T[] } | { ok: false; status: number; reason: string }
> {
  let ids: string[];
  if (process.env.ERA_DEPLOYMENT_TOPOLOGY === "SHARED") {
    if (!opts.fetchPoolOrganizationIds) {
      return { ok: false, status: 503, reason: "pool_registry_not_configured" };
    }
    ids = await opts.fetchPoolOrganizationIds();
    if (!ids.length) return { ok: false, status: 503, reason: "pool_registry_empty" };
  } else {
    const processOrg = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim();
    if (!processOrg) return { ok: false, status: 503, reason: "satellite_unbound" };
    ids = [processOrg];
  }
  const results: T[] = [];
  for (const organizationId of [...new Set(ids)]) {
    results.push(
      await runWithSatelliteTenant({ organizationId }, () =>
        work(organizationId),
      ),
    );
  }
  return { ok: true, results };
}

export function satelliteRuntimeConfig(): { deploymentTopology?: string } {
  return { deploymentTopology: process.env.ERA_DEPLOYMENT_TOPOLOGY };
}

export function fetchPoolOrganizationIdsFromOrch(): Promise<string[]> {
  return Promise.resolve([]);
}

export async function trySendPlatformNotification(): Promise<void> {}
export function platformNotificationsEnabled(): boolean {
  return false;
}

export function resetSatelliteTenantAlsForTests(): void {
  als.organizationId = undefined;
}

export async function hashPassword(password: string): Promise<string> {
  return `salt:${password}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (stored === "sso:no-password") return false;
  return stored === `salt:${password}`;
}

export class StaffPinRequiredError extends Error {
  readonly statusCode = 400;
  readonly code = "PIN_REQUIRED";
  constructor(message = "Staff PIN or pinHash is required") {
    super(message);
    this.name = "StaffPinRequiredError";
  }
}

export const STAFF_CREDENTIAL_CLASS = { STAFF: "STAFF", MANAGER: "MANAGER" } as const;

export function staffCredentialClassForRoleCode(
  roleCode: string | null | undefined,
): (typeof STAFF_CREDENTIAL_CLASS)[keyof typeof STAFF_CREDENTIAL_CLASS] {
  const code = roleCode?.trim() ?? "";
  if (
    /(?:^|[_-])(ADMIN|MANAGER|DIRECTOR|OWNER|SUPERVISOR|HEAD)(?:$|[_-])/i.test(code) ||
    /_ADMIN$/i.test(code) ||
    /^ADMIN_/i.test(code) ||
    code === "CLINIC_ADMIN" ||
    code === "Manager"
  ) {
    return STAFF_CREDENTIAL_CLASS.MANAGER;
  }
  return STAFF_CREDENTIAL_CLASS.STAFF;
}

export async function upsertOrchestratorStaffAccount(): Promise<{
  userId: string;
  sessionVersion: number;
}> {
  return { userId: "00000000-0000-4000-8000-000000000099", sessionVersion: 0 };
}

export async function rollbackOrchestratorStaffAccount(): Promise<void> {
  return undefined;
}

export async function setOrchestratorStaffPlainPassword(): Promise<{
  sessionVersion: number;
}> {
  return { sessionVersion: 1 };
}

export async function syncOrchestratorStaffTierOnRoleChange(): Promise<{
  sessionVersion?: number;
}> {
  return {};
}

export async function applyStaffProvisionOrchestratorCredentialSync(): Promise<{
  controlPlaneUserId?: string;
  sessionVersion?: number;
}> {
  return {
    controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
    sessionVersion: 0,
  };
}

const ORCH_USER_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class StaffProvisionLegacyLocalUserIdError extends Error {
  readonly code = "STAFF_PROVISION_LEGACY_LOCAL_USER_ID" as const;
  readonly localUserId: string;
  constructor(localUserId: string) {
    super(`legacy ${localUserId}`);
    this.name = "StaffProvisionLegacyLocalUserIdError";
    this.localUserId = localUserId;
  }
}

export function resolveStaffProvisionUserKeys(input: {
  mode: "create" | "update";
  existingUserId?: string | null;
  controlPlaneUserId?: string | null;
}): { userId: string; controlPlaneUserId: string } {
  const cpId = input.controlPlaneUserId?.trim() ?? "";
  if (!ORCH_USER_ID_RE.test(cpId)) throw new Error("missing orch id");
  if (input.mode === "create") return { userId: cpId, controlPlaneUserId: cpId };
  const existingId = input.existingUserId?.trim() ?? "";
  if (existingId === cpId) return { userId: cpId, controlPlaneUserId: cpId };
  if (ORCH_USER_ID_RE.test(existingId)) throw new Error("mismatch");
  throw new StaffProvisionLegacyLocalUserIdError(existingId);
}

export async function applyStaffProvisionLocalUser(input: {
  mode: "create" | "update";
  existingUserId?: string | null;
  controlPlaneUserId?: string | null;
  onLegacyLocalUserId?: (localUserId: string) => Promise<void>;
  updateExisting: (keys: { userId: string; controlPlaneUserId: string }) => Promise<void>;
  createNew: (keys: { userId: string; controlPlaneUserId: string }) => Promise<void>;
}): Promise<{ satelliteUserId: string }> {
  try {
    const keys = resolveStaffProvisionUserKeys(input);
    if (input.mode === "update") {
      await input.updateExisting(keys);
      return { satelliteUserId: keys.userId };
    }
    await input.createNew(keys);
    return { satelliteUserId: keys.userId };
  } catch (err) {
    if (
      err instanceof StaffProvisionLegacyLocalUserIdError &&
      input.mode === "update" &&
      input.onLegacyLocalUserId
    ) {
      await input.onLegacyLocalUserId(err.localUserId);
    }
    throw err;
  }
}

export function describeStaffCredentialRouteError(): null {
  return null;
}

export async function resolveStaffSecret(input: {
  pin?: string | null;
  pinHash?: string | null;
}): Promise<{ passwordHash: string }> {
  const pinHash = input.pinHash?.trim();
  if (pinHash && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(pinHash)) {
    return { passwordHash: pinHash };
  }
  const pin = input.pin?.trim();
  if (pin) {
    return { passwordHash: await hashPassword(pin) };
  }
  throw new StaffPinRequiredError();
}

export const saleForSatelliteRouted = jest.fn();
export const voidForSatelliteRouted = jest.fn();
export const refundForSatelliteRouted = jest.fn();
export function isFiscalSkipped(outcome: unknown): boolean {
  return Boolean(
    outcome &&
      typeof outcome === "object" &&
      "skipped" in outcome &&
      (outcome as { skipped?: boolean }).skipped,
  );
}
export function paymentMethodsSynced(_organizationId?: string): boolean {
  return false;
}
export function listPaymentMethodsForSatellite(_input?: unknown): Array<{ code: string }> {
  return [];
}
export async function auditMutation(): Promise<void> {}

export const resolveOperatingMode = jest.fn().mockReturnValue("STANDALONE");
export const resolveSettlementPolicy = jest.fn();
export const shouldDeferWalkInToHub = jest.fn().mockReturnValue(false);
export const shouldRouteRevenueToParent = jest.fn().mockReturnValue(false);
export const linkPersonIdentity = jest.fn();
export const lookupGlobalPersonByFin = jest.fn().mockResolvedValue({ globalPersonId: null });
export function isValidAzFin(fin: string): boolean {
  return /^[0-9A-HJ-NP-Za-hj-np-z]{7}$/.test(fin.trim());
}
export const getPersonOpsProfile = jest.fn().mockResolvedValue(null);
export const ensurePersonAccessGrant = jest.fn().mockResolvedValue(true);
export function normalizePersonSex(raw: unknown): "MALE" | "FEMALE" | "UNKNOWN" | undefined {
  if (raw == null || raw === "") return undefined;
  const s = String(raw).trim().toUpperCase();
  if (s === "M" || s === "MALE") return "MALE";
  if (s === "F" || s === "FEMALE") return "FEMALE";
  if (s === "OTHER" || s === "UNKNOWN") return "UNKNOWN";
  return undefined;
}
export function parsePersonBirthDate(raw?: string | Date | null): Date | undefined {
  if (raw == null || raw === "") return undefined;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const s = String(raw).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function composePersonFullName(
  firstName?: string | null,
  middleName?: string | null,
  lastName?: string | null,
): string {
  return [firstName, middleName, lastName]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(" ");
}

export function splitFullNameToParts(fullName: string | null | undefined): {
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
} {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: null, middleName: null, lastName: null };
  if (parts.length === 1) return { firstName: parts[0]!, middleName: null, lastName: null };
  if (parts.length === 2) {
    return { firstName: parts[0]!, middleName: null, lastName: parts[1]! };
  }
  return {
    firstName: parts[0]!,
    middleName: parts.slice(1, -1).join(" "),
    lastName: parts[parts.length - 1]!,
  };
}

export function resolveIncomingNameParts(input: {
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
}) {
  const first = input.firstName?.trim() || null;
  const middle = input.middleName?.trim() || null;
  const last = input.lastName?.trim() || null;
  if (first || last) return { firstName: first, middleName: middle, lastName: last };
  const blob = input.fullName?.trim();
  if (!blob) return null;
  return splitFullNameToParts(blob);
}

export function normalizeNationalityIso(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().toUpperCase();
  if (!s || s === "OTHER" || s === "UNKNOWN") return null;
  if (/^[A-Z]{2}$/.test(s)) return s;
  return null;
}

export const listPersonIdentifiers = jest.fn().mockResolvedValue({ identifiers: [] });
export const fetchControlPlaneOrganizationName = jest
  .fn()
  .mockResolvedValue(null);

export class UnifiedLocalPasswordError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "UnifiedLocalPasswordError";
    this.status = status;
  }
}

/** Jest stub for clinic `changeLocalPassword` unit tests (uses prisma mocks). */
export async function changeUnifiedStaffLocalPassword(input: {
  prisma: {
    user: {
      findFirst?: (args: unknown) => Promise<{
        id: string;
        status: string;
        passwordHash: string;
      } | null>;
      findUnique?: (args: { where: { id: string } }) => Promise<{
        id: string;
        status: string;
        passwordHash: string;
      } | null>;
      update: (args: {
        where: { id: string };
        data: { passwordHash: string };
      }) => Promise<unknown>;
    };
  };
  sessionSub: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const { prisma, sessionSub, currentPassword, newPassword } = input;
  let user =
    (prisma.user.findFirst &&
      (await prisma.user.findFirst({
        where: { AND: [{ id: sessionSub }] },
      }))) ||
    (prisma.user.findUnique &&
      (await prisma.user.findUnique({ where: { id: sessionSub } }))) ||
    null;
  if (!user || user.status !== "ACTIVE") {
    throw new UnifiedLocalPasswordError("Unauthorized", 401);
  }
  if (user.passwordHash === "sso:no-password") {
    throw new UnifiedLocalPasswordError("SSO accounts have no local password", 403);
  }
  const stored = user.passwordHash.startsWith("salt:")
    ? user.passwordHash.slice("salt:".length)
    : user.passwordHash;
  if (currentPassword !== stored) {
    throw new UnifiedLocalPasswordError("Current password is incorrect", 401);
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: `salt:${newPassword}` },
  });
}

/** Full-org OrgFullSliceV2 (product path). */
export {
  ORG_FULL_SLICE_FORMAT_VERSION,
  ORG_FULL_SLICE_NOTE,
  buildDelegatesFromPrismaClient,
  checksumFullSlicePayload,
  exportFullOrgSlice,
  exportFullOrgSliceLabSummary,
  fullOrgSliceSummary,
  importFullOrgSlice,
  listTenantModelNames,
  orderTenantModelsByFk,
  prismaClientKeyForModel,
} from "../../../packages/satellite-kit/dist/placement/full-org-slice.js";
