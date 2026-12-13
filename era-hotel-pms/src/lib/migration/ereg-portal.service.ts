import { randomBytes } from "node:crypto";
import { getSecret } from "@era/satellite-kit/secrets";
import { todayBakuYmd } from "@era/satellite-kit/time";
import { prisma } from "@/lib/prisma";
import { createGmsSecretBox } from "@/lib/compliance/gms-otp";
import { createIdentityObjectStore } from "@/lib/identity/object-store";
import { EregPortalError } from "@/lib/migration/ereg-protocol";
import {
  EregV2Client,
  createFetchEregTransport,
  manualTwoFactorProvider,
  parseApplicationList,
  type EregTransport,
} from "@/lib/migration/ereg-client";
import {
  buildSaveApplicationPayload,
  DEFAULT_EREG_DRAFT,
  toPortalDate,
  type EregDraft,
} from "@/lib/migration/ereg-payload";
import {
  funnelFromPortalCode,
  portalCodeForCommand,
  type EregFunnelStatus,
} from "@/lib/migration/ereg-funnel";
import {
  assessGmsWindow,
  holdQueueAcrossClosedWindow,
  isQuietPortalFailure,
  serviceHoursFromStored,
  twoFactorFailureTone,
  type GmsWindowAssessment,
} from "@/lib/migration/gms-service-hours";
import {
  openMigrationCredentials,
  publicMigrationSettings,
  sealMigrationSettings,
  type MigrationSettingsInput,
} from "@/lib/migration/ereg-settings";

const state = globalThis as typeof globalThis & { __eraEregBox?: string };

function isProduction(): boolean {
  return (process.env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}

function boxKey(): string {
  const session = process.env.GMS_SESSION_KEY?.trim();
  if (session) return session;
  let dedicated = "";
  try {
    dedicated = getSecret("HOTEL_SECRET_BOX_KEY").trim();
  } catch (err) {
    if (isProduction()) {
      throw err instanceof Error ? err : new Error("HOTEL_SECRET_BOX_KEY is required in production");
    }
  }
  if (dedicated) return dedicated;
  if (isProduction()) {
    throw new Error("HOTEL_SECRET_BOX_KEY is required in production");
  }
  if (!state.__eraEregBox) state.__eraEregBox = randomBytes(32).toString("hex");
  return state.__eraEregBox;
}

function box() {
  return createGmsSecretBox(boxKey());
}

const SESSION_MS = 8 * 60 * 60 * 1000;

type TransportFactory = () => EregTransport;

let transportFactory: TransportFactory = () => createFetchEregTransport();

export function setEregTransportForTests(factory: TransportFactory | null) {
  transportFactory = factory ?? (() => createFetchEregTransport());
}

function portalBase(): string {
  return (process.env.EREG_V2_BASE_URL?.trim() || "https://e-regv2.migration.gov.az").replace(/\/$/, "");
}

async function latestSession() {
  return prisma.eregPortalSession.findFirst({
    where: { revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
}

async function clientFromSession(): Promise<EregV2Client> {
  const secret = box();
  const row = await latestSession();
  const client = new EregV2Client(transportFactory(), portalBase());
  if (!row) {
    await client.bootstrapCsrf();
    return client;
  }
  const cookies = JSON.parse(secret.open(row.cookieJarSeal)) as Record<string, string>;
  client.jar.restore(cookies);
  client.csrf = row.csrfSeal ? secret.open(row.csrfSeal) : null;
  if (!client.csrf) await client.bootstrapCsrf();
  return client;
}

async function persistClient(
  client: EregV2Client,
  flags: { signedIn?: boolean; twoFactorPending?: boolean },
) {
  const secret = box();
  const current = await latestSession();
  const signedIn = flags.signedIn ?? Boolean(current?.signedInAt);
  const twoFactorPending = flags.twoFactorPending ?? Boolean(current?.twoFactorPending);
  const data = {
    cookieJarSeal: secret.seal(JSON.stringify(client.jar.snapshot())),
    csrfSeal: client.csrf ? secret.seal(client.csrf) : null,
    signedInAt: signedIn ? current?.signedInAt ?? new Date() : null,
    twoFactorPending,
    expiresAt: new Date(Date.now() + SESSION_MS),
  };
  if (current) {
    await prisma.eregPortalSession.update({ where: { id: current.id }, data });
    return;
  }
  await prisma.eregPortalSession.create({ data });
}

function hoursColumns(input: MigrationSettingsInput, previous: { serviceHoursCheck: boolean; serviceTimeZone: string; serviceHoursJson: string } | null) {
  const hours = serviceHoursFromStored(
    input.serviceHours
      ? {
          serviceHoursCheck: input.serviceHours.checkEnabled,
          serviceTimeZone: input.serviceHours.timeZone,
          serviceHoursJson: JSON.stringify(input.serviceHours.days),
        }
      : previous,
  );
  return {
    serviceHoursCheck: hours.checkEnabled,
    serviceTimeZone: hours.timeZone,
    serviceHoursJson: JSON.stringify(hours.days),
  };
}

function settingsView(row: Parameters<typeof publicMigrationSettings>[0] & Parameters<typeof serviceHoursFromStored>[0]) {
  return { ...publicMigrationSettings(row, box()), serviceHours: serviceHoursFromStored(row) };
}

export async function readServiceWindow(at = new Date()): Promise<GmsWindowAssessment> {
  const row = await prisma.hotelMigrationSettings.findFirst();
  return assessGmsWindow(serviceHoursFromStored(row), at);
}

export async function getMigrationSettingsView() {
  const row = await prisma.hotelMigrationSettings.findFirst();
  if (!row) {
    return {
      username: "",
      passwordSet: false,
      portalAddressId: "",
      portalAddressLabel: "",
      stayPeriodDays: 90,
      arrivalReasonCode: "9",
      applicantPersonCode: "2",
      notificationLanguage: "1",
      serviceHours: serviceHoursFromStored(null),
    };
  }
  return settingsView(row);
}

export async function saveMigrationSettingsView(input: MigrationSettingsInput) {
  const previous = await prisma.hotelMigrationSettings.findFirst();
  const sealed = sealMigrationSettings(input, previous, box());
  const data = { ...sealed, ...hoursColumns(input, previous) };
  const row = previous
    ? await prisma.hotelMigrationSettings.update({ where: { id: previous.id }, data })
    : await prisma.hotelMigrationSettings.create({ data });
  return settingsView(row);
}

/** Leaves the queue, drafts, and scans untouched. */
export async function deferEregUntilWindow() {
  const serviceWindow = await readServiceWindow();
  const pending = await prisma.migrationRegistration.count({
    where: { eregStatus: { in: ["TO_SEND", "NEEDS_TERMINATION"] } },
  });
  return { deferred: true, pending, serviceWindow };
}

export function quietPortalResult(err: unknown, serviceWindow: GmsWindowAssessment) {
  const kind = isQuietPortalFailure(err) ? "timeout" : "field";
  if (twoFactorFailureTone(serviceWindow.outside, kind) !== "info") return null;
  return { informational: true as const, serviceWindow };
}

export async function eregSessionView() {
  const row = await latestSession();
  return {
    signedIn: Boolean(row?.signedInAt) && !row?.twoFactorPending,
    twoFactorPending: Boolean(row?.twoFactorPending),
    expiresAt: row?.expiresAt.toISOString() ?? null,
    serviceWindow: await readServiceWindow(),
  };
}

export async function eregCaptcha(requester: "registrationCaptcha" | "searchByDocCaptcha") {
  const client = await clientFromSession();
  const envelope = await client.getCaptcha(requester);
  await persistClient(client, {});
  const value = typeof envelope.Value === "string" ? envelope.Value : "";
  return { imageBase64: value };
}

export async function eregRequestTwoFactor(captcha: string) {
  const settings = await prisma.hotelMigrationSettings.findFirst();
  if (!settings) throw new EregPortalError([{ Field: "username", Message: "Migration settings are empty" }]);
  const creds = openMigrationCredentials(settings, box());
  const client = await clientFromSession();
  const envelope = await client.getTwoFactorEmail({
    Username: creds.username,
    Password: creds.password,
    Remember: true,
    Captcha: captcha,
  });
  const status = (envelope.Value as { Status?: number } | null)?.Status ?? 0;
  const signedIn = status === 9;
  await persistClient(client, { signedIn, twoFactorPending: status === 10 });
  return { status, needsTwoFactor: status === 10, signedIn };
}

export async function eregSignIn(captcha: string, twoFactorCode: string) {
  const settings = await prisma.hotelMigrationSettings.findFirst();
  if (!settings) throw new EregPortalError([{ Field: "username", Message: "Migration settings are empty" }]);
  const creds = openMigrationCredentials(settings, box());
  const client = await clientFromSession();
  await client.signInWithProvider({
    Username: creds.username,
    Password: creds.password,
    Remember: true,
    Captcha: captcha,
    provider: manualTwoFactorProvider(twoFactorCode),
  });
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  return eregSessionView();
}

export async function eregResendTwoFactor() {
  const settings = await prisma.hotelMigrationSettings.findFirst();
  if (!settings) throw new EregPortalError([{ Field: "username", Message: "Migration settings are empty" }]);
  const creds = openMigrationCredentials(settings, box());
  const client = await clientFromSession();
  await client.getTwoFactorEmailAgain({ Username: creds.username });
  await persistClient(client, { signedIn: false, twoFactorPending: true });
  return { resent: true };
}

export async function eregRefreshCatalogs() {
  const client = await clientFromSession();
  const countries = await client.getCountries();
  const batch = await client.getSystemCatalogsBatch();
  const addresses = await client.addressesList();
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  const now = new Date();
  for (const [catalogKey, payload] of [
    ["countries", countries.Value],
    ["system", batch.Value],
    ["addresses", addresses.Value],
  ] as const) {
    const payloadJson = JSON.stringify(payload ?? null);
    const existing = await prisma.eregCatalogCache.findFirst({ where: { catalogKey } });
    if (existing) {
      await prisma.eregCatalogCache.update({
        where: { id: existing.id },
        data: { payloadJson, fetchedAt: now },
      });
    } else {
      await prisma.eregCatalogCache.create({ data: { catalogKey, payloadJson, fetchedAt: now } });
    }
  }
  return { refreshed: true };
}

export async function eregAddresses() {
  const cached = await prisma.eregCatalogCache.findFirst({ where: { catalogKey: "addresses" } });
  if (!cached) return [];
  const value = JSON.parse(cached.payloadJson) as unknown;
  const list = Array.isArray(value) ? value : [];
  return list
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const id = row.Id ?? row.id;
      if (id == null) return null;
      const label = [row.Name, row.Address, row.Title].find((part) => typeof part === "string") as
        | string
        | undefined;
      return { id: String(id), label: label ?? String(id) };
    })
    .filter((row): row is { id: string; label: string } => row != null);
}

function parsePortalDate(value: string | null): Date | null {
  if (!value) return null;
  const dmy = /^(\d{2})-(\d{2})-(\d{4})/.exec(value);
  if (dmy) return new Date(`${dmy[3]}-${dmy[2]}-${dmy[1]}T00:00:00.000Z`);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (iso) return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  return null;
}

export async function eregSyncStatuses() {
  const client = await clientFromSession();
  const envelope = await client.applicationsList({});
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  const rows = parseApplicationList(envelope.Value);
  let updated = 0;
  for (const item of rows) {
    const where = item.registrationId
      ? { portalRegistrationId: item.registrationId }
      : item.appNumber
        ? { portalAppNumber: item.appNumber }
        : null;
    if (!where) continue;
    const local = await prisma.migrationRegistration.findFirst({ where });
    if (!local || !local.eregStatus || item.statusCode == null) continue;
    const next = funnelFromPortalCode(item.statusCode, local.eregStatus);
    await prisma.migrationRegistration.update({
      where: { id: local.id },
      data: {
        eregStatus: next,
        portalStatusCode: item.statusCode,
        portalRegistrationId: item.registrationId ?? local.portalRegistrationId,
        portalAppNumber: item.appNumber ?? local.portalAppNumber,
        validUntil: parsePortalDate(item.validUntil) ?? local.validUntil,
        daysRemain: item.daysRemain,
        terminationDate: parsePortalDate(item.terminationDate) ?? local.terminationDate,
        rejectionReason: item.statusCode === 4 ? item.rejectionReason : local.rejectionReason,
      },
    });
    updated += 1;
  }
  return { updated, total: rows.length };
}

export async function listEregQueue(filter: { status?: string; q?: string }) {
  const status = filter.status as EregFunnelStatus | undefined;
  const rows = await prisma.migrationRegistration.findMany({
    where: {
      eregStatus: status ? status : { not: null },
      ...(filter.q
        ? {
            OR: [
              { portalRegistrationId: { contains: filter.q, mode: "insensitive" } },
              { portalAppNumber: { contains: filter.q, mode: "insensitive" } },
              { guest: { fullName: { contains: filter.q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: { guest: { select: { id: true, fullName: true, nationality: true } } },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return holdQueueAcrossClosedWindow(rows.map((row) => ({
    id: row.id,
    status: row.status,
    eregStatus: row.eregStatus,
    guestId: row.guestId,
    guestName: row.guest.fullName,
    nationality: row.guest.nationality,
    reservationId: row.reservationId,
    portalRegistrationId: row.portalRegistrationId,
    portalAppNumber: row.portalAppNumber,
    validUntil: row.validUntil,
    daysRemain: row.daysRemain,
    terminationDate: row.terminationDate,
    rejectionReason: row.rejectionReason,
    portalStatusCode: row.portalStatusCode,
    createdAt: row.createdAt,
    needsTermination: row.eregStatus === "NEEDS_TERMINATION",
  })));
}

export async function sendQueuedApplications() {
  const rows = await prisma.migrationRegistration.findMany({
    where: { eregStatus: "TO_SEND" },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  let sent = 0;
  for (const row of rows) {
    try {
      await sendEregApplication(row.id);
      sent += 1;
    } catch (err) {
      const serviceWindow = await readServiceWindow();
      const quiet = quietPortalResult(err, serviceWindow);
      if (quiet) return { sent, kept: rows.length - sent, informational: true, serviceWindow };
      throw err;
    }
  }
  return { sent, kept: rows.length - sent, informational: false, serviceWindow: await readServiceWindow() };
}

export async function getEregDraft(id: string) {
  const row = await prisma.migrationRegistration.findFirst({
    where: { id },
    include: {
      guest: { include: { documents: true } },
    },
  });
  if (!row) throw Object.assign(new Error("Registration not found"), { status: 404 });
  const settings = await prisma.hotelMigrationSettings.findFirst();
  const stored = row.eregFormJson ? (JSON.parse(row.eregFormJson) as Partial<EregDraft>) : {};
  const passport = row.guest.documents.find((doc) => doc.docType.toUpperCase() === "PASSPORT");
  const draft: EregDraft = {
    ...DEFAULT_EREG_DRAFT,
    surname: row.guest.lastName ?? "",
    givenName: row.guest.firstName ?? "",
    birthDate: row.guest.birthDate ? row.guest.birthDate.toISOString().slice(0, 10) : "",
    documentNumber: passport?.docNumber ?? "",
    stayPeriod: settings?.stayPeriodDays ?? 90,
    arrivalReasonCode: settings?.arrivalReasonCode ?? "9",
    applicantPersonCode: settings?.applicantPersonCode ?? "2",
    language: settings?.notificationLanguage ?? "1",
    addressId: settings?.portalAddressId ?? "",
    arrivalDate: todayBakuYmd(),
    ...stored,
  };
  const scans = await prisma.guestDocumentScan.findMany({
    where: { guestId: row.guestId },
    orderBy: { pageIndex: "asc" },
  });
  return {
    id: row.id,
    eregStatus: row.eregStatus,
    rejectionReason: row.rejectionReason,
    draft,
    scans: scans.map((scan) => ({
      id: scan.id,
      role: scan.role,
      pageIndex: scan.pageIndex,
      contentType: scan.contentType,
      byteSize: scan.byteSize,
      storageKey: scan.storageKey,
    })),
  };
}

export async function saveEregDraft(id: string, draft: EregDraft) {
  await prisma.migrationRegistration.update({
    where: { id },
    data: { eregFormJson: JSON.stringify(draft) },
  });
  return getEregDraft(id);
}

async function scanBase64(storageKey: string): Promise<string> {
  const store = await createIdentityObjectStore();
  const bytes = await store.get(storageKey);
  return bytes.toString("base64");
}

export async function sendEregApplication(id: string) {
  const card = await getEregDraft(id);
  const images: string[] = [];
  let visaImage = card.draft.visaImage;
  for (const scan of card.scans) {
    const b64 = await scanBase64(scan.storageKey);
    if (scan.role === "VISA") visaImage = visaImage || b64;
    else images.push(b64);
  }
  const payload = buildSaveApplicationPayload({
    ...card.draft,
    documentImages: images.length ? images : card.draft.documentImages,
    visaImage,
  });
  const client = await clientFromSession();
  const saved = await client.saveApplication(payload);
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  const parsed = parseApplicationList([saved.Value])[0];
  await prisma.migrationRegistration.update({
    where: { id },
    data: {
      eregStatus: "SUBMITTED",
      portalStatusCode: parsed?.statusCode ?? 2,
      portalRegistrationId: parsed?.registrationId,
      portalAppNumber: parsed?.appNumber,
      submittedAt: new Date(),
      eregFormJson: JSON.stringify({ ...card.draft, documentImages: [], visaImage: "" }),
    },
  });
  return { eregStatus: "SUBMITTED" as const };
}

export async function changeEregApplication(id: string, command: "terminate" | "cancel", terminationDate?: string) {
  const row = await prisma.migrationRegistration.findFirst({ where: { id } });
  if (!row?.portalAppNumber && !row?.portalRegistrationId) {
    throw new EregPortalError([{ Field: "Id", Message: "Application is not on the portal yet" }]);
  }
  const status = portalCodeForCommand(command);
  const portalDate =
    terminationDate && /^\d{4}-\d{2}-\d{2}/.test(terminationDate)
      ? toPortalDate(terminationDate)
      : terminationDate;
  const client = await clientFromSession();
  await client.changeApplicationStatus({
    Id: row.portalRegistrationId || row.portalAppNumber || id,
    Status: status,
    ...(command === "terminate" && portalDate ? { TerminationDate: portalDate } : {}),
  });
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  const eregStatus: EregFunnelStatus = command === "terminate" ? "TERMINATED" : "CANCELLED";
  await prisma.migrationRegistration.update({
    where: { id },
    data: {
      eregStatus,
      portalStatusCode: status,
      terminationDate:
        command === "terminate" && terminationDate
          ? parsePortalDate(terminationDate)
          : row.terminationDate,
    },
  });
  return { eregStatus };
}

export async function loadEregNotification(id: string) {
  const row = await prisma.migrationRegistration.findFirst({ where: { id } });
  if (!row?.portalAppNumber) {
    throw new EregPortalError([{ Field: "appNumber", Message: "Application number is missing" }]);
  }
  const client = await clientFromSession();
  const html = await client.getApplicationEmailNotification(row.portalAppNumber);
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  const store = await createIdentityObjectStore();
  const key = `mdm/identity-documents/notifications/${row.organizationId}/${row.id}.html`;
  await store.put(key, Buffer.from(html, "utf8"), "text/html");
  await prisma.migrationRegistration.update({
    where: { id },
    data: { notificationHtmlKey: key },
  });
  return { html, storageKey: key };
}

export async function confirmEregNotification(id: string) {
  const row = await prisma.migrationRegistration.findFirst({ where: { id } });
  if (!row?.portalAppNumber) {
    throw new EregPortalError([{ Field: "appNumber", Message: "Application number is missing" }]);
  }
  const client = await clientFromSession();
  await client.confirmEmailNotificationViewed(row.portalAppNumber);
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  return { confirmed: true };
}

export async function searchEregByDocument(documentNumber: string, captcha: string) {
  const client = await clientFromSession();
  const envelope = await client.searchByDocument({ DocumentNumber: documentNumber, Captcha: captcha });
  await persistClient(client, { signedIn: true, twoFactorPending: false });
  return { value: envelope.Value };
}
