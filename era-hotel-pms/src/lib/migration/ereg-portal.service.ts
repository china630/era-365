import { randomBytes } from "node:crypto";
import { getCalendarDaysRange } from "@era/satellite-kit";
import { getSecret } from "@era/satellite-kit/secrets";
import { bakuDateKey, todayBakuYmd } from "@era/satellite-kit/time";
import { prisma } from "@/lib/prisma";
import { createGmsSecretBox } from "@/lib/compliance/gms-otp";
import { createIdentityObjectStore } from "@/lib/identity/object-store";
import { EregCookieJar, EregPortalError } from "@/lib/migration/ereg-protocol";
import {
  EregV2Client,
  createFetchEregTransport,
  manualTwoFactorProvider,
  parseApplicationList,
  type EregTransport,
} from "@/lib/migration/ereg-client";
import { addCalendarDays, registrationDeadline, type DeadlineKind } from "@/lib/migration/ereg-deadline";
import { httpPortalListClient } from "@/lib/migration/ereg-list-html";
import { pollPortalList, type LocalPortalApp } from "@/lib/migration/ereg-poller";
import { queueMembership, queueTabFor, type EregQueueTab } from "@/lib/migration/ereg-queue-policy";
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
  DEFAULT_DESK_POLICY,
  normalizeDeskPolicy,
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

function settingsView(
  row: Parameters<typeof publicMigrationSettings>[0] &
    Parameters<typeof serviceHoursFromStored>[0] & {
      pollIntervalMinutes?: number;
      registrationDeadlineDays?: number;
      registrationDeadlineKind?: string;
      portalPageSize?: number;
    },
) {
  return {
    ...publicMigrationSettings(row, box()),
    serviceHours: serviceHoursFromStored(row),
    ...normalizeDeskPolicy(undefined, row),
  };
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
      ...DEFAULT_DESK_POLICY,
    };
  }
  return settingsView(row);
}

export async function saveMigrationSettingsView(input: MigrationSettingsInput) {
  const previous = await prisma.hotelMigrationSettings.findFirst();
  const sealed = sealMigrationSettings(input, previous, box());
  const data = { ...sealed, ...hoursColumns(input, previous), ...normalizeDeskPolicy(input, previous) };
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
    pollIntervalMinutes: normalizeDeskPolicy(undefined, await prisma.hotelMigrationSettings.findFirst()).pollIntervalMinutes,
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
    const reason = item.statusCode === 4 ? item.rejectionReason : local.rejectionReason;
    const changed =
      next !== local.eregStatus ||
      item.statusCode !== local.portalStatusCode ||
      (item.statusCode === 4 && (item.rejectionReason ?? null) !== (local.rejectionReason ?? null));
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
        rejectionReason: reason,
      },
    });
    if (changed) {
      await rememberPortalStatus({
        organizationId: local.organizationId,
        registrationId: local.id,
        fromStatus: local.eregStatus,
        toStatus: next,
        fromPortalCode: local.portalStatusCode,
        toPortalCode: item.statusCode,
        rejectionReason: item.statusCode === 4 ? item.rejectionReason : null,
        raw: item.raw,
      });
    }
    updated += 1;
  }
  return { updated, total: rows.length };
}

async function rememberPortalStatus(input: {
  organizationId: string;
  registrationId: string;
  fromStatus: EregFunnelStatus | null;
  toStatus: EregFunnelStatus;
  fromPortalCode: number | null;
  toPortalCode: number | null;
  rejectionReason: string | null;
  raw: unknown;
  seenAt?: Date;
}) {
  await prisma.eregStatusHistory.create({
    data: {
      organizationId: input.organizationId,
      registrationId: input.registrationId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      fromPortalCode: input.fromPortalCode,
      toPortalCode: input.toPortalCode,
      seenAt: input.seenAt ?? new Date(),
      rejectionReason: input.rejectionReason,
      rawJson: JSON.stringify(input.raw ?? {}),
    },
  });
}

const queueGuestSelect = {
  id: true,
  fullName: true,
  nationality: true,
  documents: { select: { docType: true, nationality: true, docNumber: true } },
  documentScans: { select: { id: true } },
} as const;

export async function listEregQueue(filter: { status?: string; tab?: string; q?: string }) {
  const settings = await prisma.hotelMigrationSettings.findFirst();
  const policy = normalizeDeskPolicy(undefined, settings);
  const today = todayBakuYmd();
  const stays = await prisma.reservation.findMany({
    where: { status: "IN_HOUSE" },
    select: {
      id: true,
      checkInDate: true,
      guest: { select: queueGuestSelect },
      paxGuests: { select: { guest: { select: queueGuestSelect } } },
    },
    take: 300,
  });
  type Person = {
    guestId: string;
    guestName: string;
    nationality: string | null;
    documents: { docType: string; nationality: string | null; docNumber: string }[];
    scanCount: number;
    inHouse: boolean;
    checkInYmd: string | null;
    reservationId: string | null;
  };
  const people = new Map<string, Person>();
  function addPerson(
    guest: {
      id: string;
      fullName: string;
      nationality: string | null;
      documents: { docType: string; nationality: string | null; docNumber: string }[];
      documentScans: { id: string }[];
    } | null,
    stay: { id: string; checkInDate: Date },
  ) {
    if (!guest || people.has(guest.id)) return;
    people.set(guest.id, {
      guestId: guest.id,
      guestName: guest.fullName,
      nationality: guest.nationality,
      documents: guest.documents,
      scanCount: guest.documentScans.length,
      inHouse: true,
      checkInYmd: bakuDateKey(stay.checkInDate),
      reservationId: stay.id,
    });
  }
  for (const stay of stays) {
    addPerson(stay.guest, stay);
    for (const pax of stay.paxGuests) addPerson(pax.guest, stay);
  }
  const flagged = await prisma.migrationRegistration.findMany({
    where: { eregStatus: "NEEDS_TERMINATION" },
    include: { guest: { select: queueGuestSelect } },
  });
  for (const row of flagged) {
    if (people.has(row.guestId)) continue;
    people.set(row.guestId, {
      guestId: row.guestId,
      guestName: row.guest.fullName,
      nationality: row.guest.nationality,
      documents: row.guest.documents,
      scanCount: row.guest.documentScans.length,
      inHouse: false,
      checkInYmd: null,
      reservationId: row.reservationId,
    });
  }
  const regs = await prisma.migrationRegistration.findMany({
    where: { guestId: { in: [...people.keys()] }, eregStatus: { not: null } },
    orderBy: { updatedAt: "desc" },
  });
  const regByGuest = new Map<string, (typeof regs)[number]>();
  for (const row of regs) {
    if (!regByGuest.has(row.guestId)) regByGuest.set(row.guestId, row);
  }
  let workingDays: Map<string, boolean> | null = null;
  const anchors = [...people.values()].map((person) => person.checkInYmd).filter((day): day is string => Boolean(day));
  try {
    const from = anchors.sort()[0] ?? today;
    const points = await getCalendarDaysRange(from, addCalendarDays(today, 120), "az");
    if (points.length) {
      workingDays = new Map(points.map((point) => [point.date.slice(0, 10), point.isWorking]));
    }
  } catch {
    workingDays = null;
  }
  const kind: DeadlineKind = policy.registrationDeadlineKind === "WORKING" ? "working" : "calendar";
  const needle = filter.q?.trim().toLowerCase() ?? "";
  const tab = EREG_QUEUE_TABS_SAFE(filter.tab);
  const rows = [...people.values()].flatMap((person) => {
    const reg = regByGuest.get(person.guestId) ?? null;
    const member = queueMembership({
      inHouse: person.inHouse,
      needsTermination: reg?.eregStatus === "NEEDS_TERMINATION",
      guestNationality: person.nationality,
      documents: person.documents,
      scanCount: person.scanCount,
    });
    if (!member.include) return [];
    const passport = person.documents.find((doc) => doc.docType.toUpperCase() === "PASSPORT");
    const queueTab = queueTabFor(reg?.eregStatus ?? null, reg?.portalStatusCode ?? null);
    if (tab && queueTab !== tab) return [];
    if (filter.status && reg?.eregStatus !== filter.status) return [];
    const anchor = person.checkInYmd;
    const clock = anchor
      ? registrationDeadline({
          anchorYmd: anchor,
          todayYmd: today,
          days: policy.registrationDeadlineDays,
          kind,
          workingDays,
        })
      : null;
    const guestName = person.guestName;
    const documentNumber = passport?.docNumber ?? null;
    if (needle) {
      const hay = [guestName, documentNumber, reg?.portalAppNumber, reg?.portalRegistrationId]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return [];
    }
    return [{
      id: reg?.id ?? `stay:${person.guestId}`,
      registrationId: reg?.id ?? null,
      localOnly: !reg,
      status: reg?.status ?? null,
      eregStatus: reg?.eregStatus ?? null,
      tab: queueTab,
      guestId: person.guestId,
      guestName,
      nationality: member.nationalityAlpha3,
      missingPassportScan: member.missingPassportScan,
      documentNumber,
      reservationId: reg?.reservationId ?? person.reservationId,
      portalRegistrationId: reg?.portalRegistrationId ?? null,
      portalAppNumber: reg?.portalAppNumber ?? null,
      validUntil: reg?.validUntil ?? null,
      daysRemain: reg?.daysRemain ?? null,
      terminationDate: reg?.terminationDate ?? null,
      rejectionReason: reg?.rejectionReason ?? null,
      portalStatusCode: reg?.portalStatusCode ?? null,
      createdAt: reg?.createdAt ?? null,
      needsTermination: reg?.eregStatus === "NEEDS_TERMINATION",
      deadlineDue: clock?.dueYmd ?? null,
      deadlineDaysLeft: clock?.daysLeft ?? null,
      deadlineOverdue: clock?.overdue ?? false,
      inHouse: person.inHouse,
    }];
  });
  return holdQueueAcrossClosedWindow(rows);
}

function EREG_QUEUE_TABS_SAFE(value: string | undefined): EregQueueTab | null {
  if (value === "new" || value === "waiting" || value === "confirmed" || value === "rejected" || value === "archive") {
    return value;
  }
  return null;
}

export async function sendQueuedApplications(ids?: string[]) {
  const rows = await prisma.migrationRegistration.findMany({
    where: {
      eregStatus: "TO_SEND",
      ...(ids?.length ? { id: { in: ids.slice(0, 50) } } : {}),
    },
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

export async function listEregHistory(id: string) {
  const rows = await prisma.eregStatusHistory.findMany({
    where: { registrationId: id },
    orderBy: { seenAt: "asc" },
    take: 200,
  });
  return rows.map((row) => ({
    id: row.id,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    fromPortalCode: row.fromPortalCode,
    toPortalCode: row.toPortalCode,
    seenAt: row.seenAt,
    rejectionReason: row.rejectionReason,
  }));
}

/** Read-only. A closed window or a dead session does not call the portal and does not sign in. */
export async function pollEregPortal(force: boolean) {
  const settings = await prisma.hotelMigrationSettings.findFirst();
  const policy = normalizeDeskPolicy(undefined, settings);
  const serviceWindow = await readServiceWindow();
  const session = await latestSession();
  const signedIn = Boolean(session?.signedInAt) && !session?.twoFactorPending;
  let client = httpPortalListClient(transportFactory(), portalBase(), null);
  if (signedIn && session) {
    const jar = new EregCookieJar();
    jar.restore(JSON.parse(box().open(session.cookieJarSeal)) as Record<string, string>);
    client = httpPortalListClient(transportFactory(), portalBase(), jar.header() || null);
  }
  const stored = await prisma.migrationRegistration.findMany({
    where: { eregStatus: { not: null } },
    include: { guest: { include: { documents: { select: { docType: true, docNumber: true } } } } },
    take: 300,
  });
  const locals: LocalPortalApp[] = stored.flatMap((row) => {
    if (!row.eregStatus) return [];
    const passport = row.guest.documents.find((doc) => doc.docType.toUpperCase() === "PASSPORT");
    return [{
      id: row.id,
      eregStatus: row.eregStatus,
      portalStatusCode: row.portalStatusCode,
      portalAppNumber: row.portalAppNumber,
      portalRegistrationId: row.portalRegistrationId,
      documentNumber: passport?.docNumber ?? null,
      rejectionReason: row.rejectionReason,
    }];
  });
  const outcome = await pollPortalList({
    now: new Date(),
    windowOpen: serviceWindow.open,
    signedIn,
    lastPollAt: settings?.lastPortalPollAt ?? null,
    intervalMinutes: policy.pollIntervalMinutes,
    force,
    pageSize: policy.portalPageSize,
    client,
    locals,
  });
  if (outcome.kind === "skipped") {
    return { ...outcome, serviceWindow, sessionExpired: outcome.reason === "session-expired" };
  }
  for (const change of outcome.changes) {
    const local = stored.find((row) => row.id === change.registrationId);
    if (!local) continue;
    await rememberPortalStatus({
      organizationId: local.organizationId,
      registrationId: local.id,
      fromStatus: change.fromStatus,
      toStatus: change.toStatus,
      fromPortalCode: change.fromPortalCode,
      toPortalCode: change.toPortalCode,
      rejectionReason: change.rejectionReason,
      raw: change.raw,
      seenAt: new Date(change.seenAt),
    });
    await prisma.migrationRegistration.update({
      where: { id: local.id },
      data: {
        eregStatus: change.toStatus,
        portalStatusCode: change.toPortalCode,
        rejectionReason: change.toPortalCode === 4 ? change.rejectionReason : local.rejectionReason,
      },
    });
  }
  if (settings) {
    await prisma.hotelMigrationSettings.update({
      where: { id: settings.id },
      data: { lastPortalPollAt: new Date() },
    });
  }
  return { ...outcome, serviceWindow, sessionExpired: false };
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
    portalRegistrationId: row.portalRegistrationId,
    portalAppNumber: row.portalAppNumber,
    portalStatusCode: row.portalStatusCode,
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
  const before = await prisma.migrationRegistration.findFirst({ where: { id } });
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
  if (before?.eregStatus && before.eregStatus !== "SUBMITTED") {
    await rememberPortalStatus({
      organizationId: before.organizationId,
      registrationId: id,
      fromStatus: before.eregStatus,
      toStatus: "SUBMITTED",
      fromPortalCode: before.portalStatusCode,
      toPortalCode: parsed?.statusCode ?? 2,
      rejectionReason: null,
      raw: parsed?.raw ?? {},
    });
  }
  return { eregStatus: "SUBMITTED" as const };
}

/** Portal Redaktə. The desk asks first. A local card that was never sent stays on saveEregDraft. */
export async function editEregApplication(id: string) {
  const before = await prisma.migrationRegistration.findFirst({ where: { id } });
  if (!before?.portalAppNumber && !before?.portalRegistrationId) {
    throw new EregPortalError([{ Field: "Id", Message: "Application is not on the portal yet" }]);
  }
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
  const current = before.eregStatus ?? "SUBMITTED";
  const next = parsed?.statusCode != null ? funnelFromPortalCode(parsed.statusCode, current) : current;
  await prisma.migrationRegistration.update({
    where: { id },
    data: {
      eregStatus: next,
      portalStatusCode: parsed?.statusCode ?? before.portalStatusCode,
      portalRegistrationId: parsed?.registrationId ?? before.portalRegistrationId,
      portalAppNumber: parsed?.appNumber ?? before.portalAppNumber,
      eregFormJson: JSON.stringify({ ...card.draft, documentImages: [], visaImage: "" }),
    },
  });
  if (before.eregStatus && (next !== before.eregStatus || (parsed?.statusCode != null && parsed.statusCode !== before.portalStatusCode))) {
    await rememberPortalStatus({
      organizationId: before.organizationId,
      registrationId: id,
      fromStatus: before.eregStatus,
      toStatus: next,
      fromPortalCode: before.portalStatusCode,
      toPortalCode: parsed?.statusCode ?? before.portalStatusCode,
      rejectionReason: parsed?.statusCode === 4 ? parsed.rejectionReason : null,
      raw: parsed?.raw ?? {},
    });
  }
  return { eregStatus: next };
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
  if (row.eregStatus) {
    await rememberPortalStatus({
      organizationId: row.organizationId,
      registrationId: row.id,
      fromStatus: row.eregStatus,
      toStatus: eregStatus,
      fromPortalCode: row.portalStatusCode,
      toPortalCode: status,
      rejectionReason: null,
      raw: { command },
    });
  }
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
