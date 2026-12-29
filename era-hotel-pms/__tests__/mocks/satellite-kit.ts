/** Jest stub — kit barrel pulls jose ESM under CJS Jest. */
const als: { organizationId?: string } = {};

export function authCookieName(): string {
  return process.env.AUTH_COOKIE_NAME ?? "era_hotel_session";
}

export function satelliteStaffAccessCookieName(service: string): string {
  if (service === "industry_hotel_pms") return "era_hotel_session";
  const slug = String(service).replace(/^industry_/, "").replace(/_/g, "-");
  return `era_${slug}_session`;
}

export function clearSatelliteStaffSessionCookies(
  res: { clearCookie?: (name: string, options?: unknown) => void },
  service: unknown,
): void {
  if (typeof res.clearCookie !== "function") return;
  const access = satelliteStaffAccessCookieName(String(service ?? "industry_hotel_pms"));
  res.clearCookie(access, {});
  res.clearCookie(access.replace(/_session$/, "_refresh"), {});
}

export function clearSatelliteStaffSessionCookiesWithLegacy(
  res: { clearCookie?: (name: string, options?: unknown) => void },
  service: unknown,
): void {
  clearSatelliteStaffSessionCookies(res, service);
  if (typeof res.clearCookie !== "function") return;
  res.clearCookie("era_session", {});
  res.clearCookie("era_session_refresh", {});
}

export function expressCookieReader(req: {
  cookies?: Record<string, string | undefined>;
}): { get: (name: string) => { value: string } | undefined } {
  return {
    get(name: string) {
      const v = req.cookies?.[name];
      return typeof v === "string" ? { value: v } : undefined;
    },
  };
}

export function expressKitHeaders(req: {
  get?: (name: string) => string | undefined;
  headers?: Record<string, unknown>;
}): { get: (name: string) => string | null } {
  return {
    get(name: string) {
      const direct = req.get?.(name);
      if (direct) return direct;
      const bag = req.headers ?? {};
      const lower = name.toLowerCase();
      const value = bag[lower] ?? bag[name];
      if (Array.isArray(value)) return value[0] == null ? null : String(value[0]);
      return value == null ? null : String(value);
    },
  };
}

export async function handleSatelliteStaffLogoutRequest(input: {
  res: { clearCookie?: (name: string, options?: unknown) => void };
  service: unknown;
  prisma?: unknown;
  cookies?: unknown;
  headers?: unknown;
  loadUser?: unknown;
  cookieName?: string;
}): Promise<void> {
  await finishSatelliteStaffLogout({
    res: input.res,
    service: input.service,
    prisma: input.prisma,
    sessionSub: undefined,
  });
}

export const STAFF_CREDENTIAL_CLASS = { STAFF: "STAFF", MANAGER: "MANAGER" } as const;

export function staffCredentialClassForRoleCode(
  roleCode: string | null | undefined,
): (typeof STAFF_CREDENTIAL_CLASS)[keyof typeof STAFF_CREDENTIAL_CLASS] {
  const code = roleCode?.trim() ?? "";
  if (
    /(?:^|[_-])(ADMIN|MANAGER|DIRECTOR|OWNER|SUPERVISOR|HEAD)(?:$|[_-])/i.test(code) ||
    code === "Hotel_Admin" ||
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

export async function finishSatelliteStaffLogout(input: {
  res: { clearCookie?: (name: string, options?: unknown) => void };
  service: unknown;
  prisma?: unknown;
  sessionSub?: string | null;
}): Promise<void> {
  clearSatelliteStaffSessionCookiesWithLegacy(input.res, input.service);
  const sub = input.sessionSub?.trim();
  const prisma = input.prisma as
    | { user?: { updateMany?: (args: unknown) => Promise<unknown> } }
    | undefined;
  if (sub && prisma?.user?.updateMany) {
    await prisma.user.updateMany({
      where: { OR: [{ id: sub }, { controlPlaneUserId: sub }] },
      data: { sessionVersion: { increment: 1 } },
    });
  }
}

export function satelliteOrganizationId(): string {
  return process.env.ERA_SATELLITE_ORGANIZATION_ID || "test-org";
}

export function enterSatelliteTenant(ctx: { organizationId?: string }): void {
  als.organizationId = ctx.organizationId?.trim() || undefined;
}

export function resolveSatelliteTenantOrgId(): string | null {
  if (als.organizationId) return als.organizationId;
  const bind = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim();
  return bind || null;
}

/** ALS / request store only — matches kit `peekSatelliteRequestOrganizationId`. */
export function peekSatelliteRequestOrganizationId(): string | undefined {
  return als.organizationId;
}

export function getSatelliteTenantContext(): { organizationId?: string } | undefined {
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

/** Test helper: clear enterWith store between cases. */
export function resetSatelliteTenantAlsForTests(): void {
  als.organizationId = undefined;
}

export function getRuntimeConfigMemory(): { vendorBridgesEnabled?: boolean } {
  return {};
}

export async function hashPassword(password: string): Promise<string> {
  return `salt:${password}`;
}

export class StaffPinRequiredError extends Error {
  readonly statusCode = 400;
  readonly code = "PIN_REQUIRED";
  constructor(message = "Staff PIN or pinHash is required") {
    super(message);
    this.name = "StaffPinRequiredError";
  }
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
  if (pin) return { passwordHash: await hashPassword(pin) };
  throw new StaffPinRequiredError();
}

export class IndustryModuleInactiveError extends Error {
  constructor(message = "Industry module inactive") {
    super(message);
    this.name = "IndustryModuleInactiveError";
  }
}

/** Placement slice — load real kit implementation (CJS dist). */
export {
  exportOrgSlice,
  exportOrgSliceLabSummary,
  importOrgSlice,
  ORG_SLICE_FORMAT_VERSION,
  ORG_SLICE_NOTE_HOTEL_V1,
} from "../../../packages/satellite-kit/dist/placement/slice-export.js";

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

/** Barrel mock cannot load the kit phone module (Jest compiles that CJS to an empty export). */
export function normalizePersonPhone(input: { raw: string; nationalityIso?: string | null }) {
  const raw = String(input.raw ?? "").trim();
  if (!raw) {
    return { status: "empty" as const, display: "", e164: null, reasonKey: "empty" };
  }
  if (raw.startsWith("+")) {
    return { status: "unchanged" as const, display: raw, e164: raw, reasonKey: "unchanged" };
  }
  return { status: "unchanged" as const, display: raw, e164: null, reasonKey: "unchanged" };
}

/** Safety-net double: missing or wrong service token is a 401, never an open gate. */
export function assertEnvServiceToken(): { ok: false; status: 401; error: string } {
  return { ok: false, status: 401, error: "Service token rejected" };
}

export function agencyAuthCookieName(): string {
  return "era_agency_session";
}

export function getBearerOrCookieToken(): string | undefined {
  return undefined;
}

export function satelliteRuntimeConfig(): { deploymentTopology: string } {
  return { deploymentTopology: "DEDICATED" };
}

export async function trySendPlatformNotification(): Promise<void> {
  return undefined;
}

export async function runCronForEachTenant(): Promise<{ ok: false; status: 401; reason: string }> {
  return { ok: false, status: 401, reason: "unauthorized" };
}

export function resolveSatelliteOrganizationId(): { organizationId: string; source: "fallback" } {
  return { organizationId: "", source: "fallback" };
}

export function resolveSatelliteEventServiceToken(): string {
  return "";
}

export function isFolkloreS2sToken(): boolean {
  return false;
}

export async function readSatelliteStaffSession(): Promise<null> {
  return null;
}

export function resolveHotelModuleKey(moduleKey: string): string {
  return String(moduleKey ?? "");
}

/** Barrel stub. The taxonomy spec imports the real mapper by path. */
export function resolveHotelModuleForPathname(pathname: string): string | null {
  const path = pathname.split("?")[0] ?? "";
  if (path === "/api/tours" || path.startsWith("/api/tours/")) return "hotel_transfers";
  return null;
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

export async function authenticateIndustryStaffLogin(): Promise<{
  ok: false;
  status: 401;
  error: string;
}> {
  return { ok: false, status: 401, error: "Invalid credentials" };
}

export async function authenticateUnifiedIndustryStaffLogin(): Promise<{
  ok: false;
  status: 401;
  error: string;
}> {
  return { ok: false, status: 401, error: "Invalid credentials" };
}

export async function finishUnifiedStaffLoginCookies(input: {
  jsonBody: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  return input.jsonBody;
}

export async function handleSatelliteStaffRefreshRequest(): Promise<{
  ok: false;
  status: 401;
  body: { error: string };
}> {
  return { ok: false, status: 401, body: { error: "Unauthorized" } };
}

export function orchestratorStaffAuthClientFromEnv(): {
  controlPlaneBaseUrl: string;
  serviceToken: string;
} {
  return { controlPlaneBaseUrl: "http://127.0.0.1:3999", serviceToken: "test-token" };
}

export async function resolveOrchestratorStaffUserIdByEmail(): Promise<{
  userId: string;
  sessionVersion: number;
}> {
  return {
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sessionVersion: 0,
  };
}

export class SatelliteOrganizationUnboundError extends Error {
  constructor(message = "Satellite organizationId is not bound") {
    super(message);
    this.name = "SatelliteOrganizationUnboundError";
  }
}

export class CronOrganizationListError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.reason = reason;
    this.name = "CronOrganizationListError";
  }
}

/** Pool registry is unavailable in the DB-free safety net, same as an unbound process. */
export async function listCronOrganizationIds(): Promise<string[]> {
  throw new SatelliteOrganizationUnboundError();
}

export async function verifyAgencySession(token: string): Promise<{
  agencyId: string;
  organizationId: string;
  email: string;
  agencyCode: string;
}> {
  if (token !== "agency-token") throw new Error("Invalid agency session");
  return {
    agencyId: "agency-1",
    organizationId: "11111111-1111-4111-8111-111111111111",
    email: "agency@example.test",
    agencyCode: "AG",
  };
}

export async function requireSatelliteModule(): Promise<void> {
  return undefined;
}

export async function assertHotelModuleActive(): Promise<void> {
  return undefined;
}

export function isPlatformSuperAdminUser(): boolean {
  return false;
}

export function isOrganizationPlacementFrozen(organizationId?: string | null): boolean {
  const org = organizationId?.trim() || "";
  if (!org) return false;
  const frozen = (process.env.ERA_PLACEMENT_FROZEN_ORG_IDS ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return frozen.includes(org);
}

export function placementFrozenJsonBody(): { error: string } {
  return { error: "Organization frozen for placement hop" };
}

export function expressKitHeaders(req: { get?: (name: string) => string | undefined }) {
  return { get: (name: string) => req.get?.(name) ?? null };
}

export function createRuntimeConfigHandlers() {
  return {
    readFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
    writeFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
  };
}

export function createOrganizationBindHandlers() {
  return {
    readFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
    writeFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
  };
}

export function readPlatformLinks() {
  return { status: 200, body: { links: [] } };
}

export async function fetchVoenPreviewFromRequest(req: { url: string }): Promise<{ voen: string }> {
  return { voen: new URL(req.url).searchParams.get("voen") ?? "" };
}

export function personPhoneDedupDigits(raw: string) {
  return String(raw ?? "").replace(/\D/g, "");
}

export const PERSON_PHONE_POLISH_REGIONS = ["AZ", "KZ", "RU", "TR"] as const;

export {
  normalizeListPagination,
  parsePaginatedList,
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZE_OPTIONS,
} from "../../../packages/satellite-kit/dist/ui/paginated-list.js";

export {
  HTTP_MUTATION_ENTITY_TYPE,
  isMutationAuditExemptPath,
  isHttpMutationMethod,
  withMutationAudit,
} from "../../../packages/satellite-kit/dist/audit/mutation-audit-belt.js";

/**
 * Test double for the public login host probe. Production parsing stays in the kit;
 * this only proves the Nest handler passes a header reader and returns the object.
 */
export function describeLoginHostBinding(source: {
  get?: (name: string) => string | null;
}): { hostBound: boolean; orgNo?: string } {
  const host = source?.get?.("x-forwarded-host") || source?.get?.("host") || "";
  return host ? { hostBound: true, orgNo: "from-header" } : { hostBound: false };
}

