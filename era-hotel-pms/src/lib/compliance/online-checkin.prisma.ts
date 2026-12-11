import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import {
  ONLINE_CHECKIN_TTL_MS,
  assertOnlineCheckInEnabled,
  guestAutofillFromSubmission,
  hashCheckInToken,
  issueCheckInToken,
  newInviteId,
  normalizePreArrival,
  onlineCheckInHidden,
  publicSubmissionView,
  readCheckInToken,
  type OnlineCheckInPhase,
  type PreArrivalInput,
} from '@/lib/compliance/online-checkin';

const localState = globalThis as typeof globalThis & { __eraOnlineCheckInKey?: string };

export function onlineCheckInKeyMaterial(): string {
  const fromEnv = process.env.ONLINE_CHECKIN_TOKEN_KEY?.trim();
  if (fromEnv) return fromEnv;
  if (!localState.__eraOnlineCheckInKey) {
    localState.__eraOnlineCheckInKey = randomBytes(32).toString('hex');
  }
  return localState.__eraOnlineCheckInKey;
}

export async function readReservationOnlineCheckIn(
  reservationId: string,
  enabled: boolean,
): Promise<{ phase: OnlineCheckInPhase; expiresAt: string | null }> {
  assertOnlineCheckInEnabled(enabled);
  const submission = await prisma.preArrivalSubmission.findFirst({
    where: { reservationId },
    orderBy: { createdAt: 'desc' },
  });
  if (submission?.status === 'COMPLETED') {
    return { phase: 'COMPLETED', expiresAt: null };
  }
  const invite = await prisma.onlineCheckInInvite.findFirst({
    where: { reservationId, revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!invite || invite.expiresAt.getTime() <= Date.now()) {
    return { phase: 'NONE', expiresAt: null };
  }
  return { phase: 'AWAITING', expiresAt: invite.expiresAt.toISOString() };
}

export async function issueReservationOnlineCheckInLink(input: {
  reservationId: string;
  organizationId: string;
  enabled: boolean;
  now?: number;
}): Promise<{ phase: 'AWAITING'; expiresAt: string; path: string }> {
  assertOnlineCheckInEnabled(input.enabled);
  const reservation = await prisma.reservation.findFirst({
    where: { id: input.reservationId, organizationId: input.organizationId },
    select: { id: true },
  });
  if (!reservation) {
    throw Object.assign(new Error('Reservation not found'), { status: 404, code: 'NOT_FOUND' });
  }
  const now = input.now ?? Date.now();
  await prisma.onlineCheckInInvite.updateMany({
    where: { reservationId: input.reservationId, revokedAt: null },
    data: { revokedAt: new Date(now) },
  });
  const inviteId = newInviteId();
  const expiresAt = now + ONLINE_CHECKIN_TTL_MS;
  const token = issueCheckInToken({
    organizationId: input.organizationId,
    inviteId,
    expiresAt,
    key: onlineCheckInKeyMaterial(),
  });
  await prisma.onlineCheckInInvite.create({
    data: {
      id: inviteId,
      organizationId: input.organizationId,
      reservationId: input.reservationId,
      tokenHash: hashCheckInToken(token),
      expiresAt: new Date(expiresAt),
    },
  });
  return {
    phase: 'AWAITING',
    expiresAt: new Date(expiresAt).toISOString(),
    path: `/online-checkin/${token}`,
  };
}

async function loadOpenInvite(token: string, now: number) {
  const parsed = readCheckInToken(token, onlineCheckInKeyMaterial(), now);
  if (!parsed) onlineCheckInHidden();
  const invite = await prisma.onlineCheckInInvite.findFirst({
    where: { id: parsed.inviteId, organizationId: parsed.organizationId },
  });
  if (!invite || invite.revokedAt || invite.tokenHash !== hashCheckInToken(token)) {
    onlineCheckInHidden();
  }
  if (invite.expiresAt.getTime() <= now) onlineCheckInHidden();
  return { invite, organizationId: parsed.organizationId };
}

export async function readPublicOnlineCheckIn(input: {
  token: string;
  enabled: boolean;
  now?: number;
}) {
  if (!input.enabled) onlineCheckInHidden();
  const now = input.now ?? Date.now();
  const { invite } = await loadOpenInvite(input.token, now);
  const submission = await prisma.preArrivalSubmission.findFirst({
    where: { reservationId: invite.reservationId },
    orderBy: { createdAt: 'desc' },
  });
  if (submission?.status === 'COMPLETED') {
    return publicSubmissionView({
      reservationId: invite.reservationId,
      status: 'COMPLETED',
      citizenship: submission.citizenship,
      arrivalTime: submission.arrivalTime,
      documentLast4: submission.documentLast4,
    });
  }
  return publicSubmissionView({
    reservationId: invite.reservationId,
    status: 'AWAITING',
  });
}

export async function submitPublicOnlineCheckIn(input: {
  token: string;
  enabled: boolean;
  body: PreArrivalInput;
  now?: number;
}) {
  if (!input.enabled) onlineCheckInHidden();
  const now = input.now ?? Date.now();
  const { invite, organizationId } = await loadOpenInvite(input.token, now);
  const existing = await prisma.preArrivalSubmission.findFirst({
    where: { reservationId: invite.reservationId, status: 'COMPLETED' },
  });
  if (existing) {
    return publicSubmissionView({
      reservationId: invite.reservationId,
      status: 'COMPLETED',
      citizenship: existing.citizenship,
      arrivalTime: existing.arrivalTime,
      documentLast4: existing.documentLast4,
    });
  }
  const reservation = await prisma.reservation.findFirst({
    where: { id: invite.reservationId, organizationId },
    select: { id: true, guestId: true },
  });
  if (!reservation) onlineCheckInHidden();
  const normalized = normalizePreArrival(input.body, now);
  const autofill = guestAutofillFromSubmission(normalized);
  await prisma.guest.update({
    where: { id: reservation.guestId },
    data: {
      nationality: autofill.nationality,
      birthDate: new Date(`${autofill.birthDate}T00:00:00.000Z`),
    },
  });
  const already = await prisma.guestDocument.findFirst({
    where: { guestId: reservation.guestId, docNumber: autofill.documentNumber },
    select: { id: true },
  });
  if (!already) {
    await prisma.guestDocument.create({
      data: {
        organizationId,
        guestId: reservation.guestId,
        docType: autofill.documentType,
        docNumber: autofill.documentNumber,
        nationality: autofill.nationality,
        isPrimary: true,
      },
    });
  }
  await prisma.preArrivalSubmission.create({
    data: {
      organizationId,
      reservationId: reservation.id,
      guestId: reservation.guestId,
      status: 'COMPLETED',
      citizenship: normalized.citizenship,
      birthDate: new Date(`${normalized.birthDate}T00:00:00.000Z`),
      documentType: normalized.documentType,
      documentLast4: normalized.documentLast4,
      arrivalTime: normalized.arrivalTime,
      documentMetaJson: normalized.documentMeta ? JSON.stringify(normalized.documentMeta) : null,
      rulesAcceptedAt: new Date(normalized.rulesAcceptedAt),
    },
  });
  return publicSubmissionView({
    reservationId: reservation.id,
    status: 'COMPLETED',
    citizenship: normalized.citizenship,
    arrivalTime: normalized.arrivalTime,
    documentLast4: normalized.documentLast4,
  });
}
