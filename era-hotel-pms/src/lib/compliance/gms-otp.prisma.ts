import { randomBytes } from 'node:crypto';
import type { GmsPhase } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  createGmsSecretBox,
  createMockGmsPortal,
  type GmsDeps,
  type GmsHistoryEntry,
  type GmsMailer,
  type GmsStore,
} from '@/lib/compliance/gms-otp';

const localState = globalThis as typeof globalThis & { __eraGmsSessionKey?: string };

function sessionKeyMaterial(): string {
  const fromEnv = process.env.GMS_SESSION_KEY?.trim();
  if (fromEnv) return fromEnv;
  if (!localState.__eraGmsSessionKey) {
    localState.__eraGmsSessionKey = randomBytes(32).toString('hex');
  }
  return localState.__eraGmsSessionKey;
}

/** Default transport records nothing. A live mailbox adapter replaces this without logging the code. */
export const silentGmsMailer: GmsMailer = {
  async send() {
    return;
  },
};

export function prismaGmsStore(): GmsStore {
  return {
    async insertChallenge(row) {
      await prisma.gmsOtpChallenge.create({
        data: {
          id: row.id,
          organizationId: row.organizationId,
          emailNormalized: row.emailNormalized,
          codeHash: row.codeHash,
          expiresAt: new Date(row.expiresAt),
          consumedAt: row.consumedAt == null ? null : new Date(row.consumedAt),
          attempts: row.attempts,
        },
      });
    },
    async findChallenge(id, organizationId) {
      const row = await prisma.gmsOtpChallenge.findFirst({
        where: { id, organizationId },
      });
      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        emailNormalized: row.emailNormalized,
        codeHash: row.codeHash,
        expiresAt: row.expiresAt.getTime(),
        consumedAt: row.consumedAt?.getTime() ?? null,
        attempts: row.attempts,
      };
    },
    async saveChallenge(row) {
      await prisma.gmsOtpChallenge.update({
        where: { id: row.id },
        data: {
          attempts: row.attempts,
          consumedAt: row.consumedAt == null ? null : new Date(row.consumedAt),
        },
      });
    },
    async revokeSessions(organizationId, at) {
      await prisma.gmsPortalSession.updateMany({
        where: { organizationId, revokedAt: null },
        data: { revokedAt: new Date(at) },
      });
    },
    async insertSession(row) {
      await prisma.gmsPortalSession.create({
        data: {
          id: row.id,
          organizationId: row.organizationId,
          emailNormalized: row.emailNormalized,
          tokenSeal: row.tokenSeal,
          expiresAt: new Date(row.expiresAt),
          revokedAt: row.revokedAt == null ? null : new Date(row.revokedAt),
        },
      });
    },
    async findLatestSession(organizationId) {
      const row = await prisma.gmsPortalSession.findFirst({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
      });
      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        emailNormalized: row.emailNormalized,
        tokenSeal: row.tokenSeal,
        expiresAt: row.expiresAt.getTime(),
        revokedAt: row.revokedAt?.getTime() ?? null,
      };
    },
    async findRegistration(id, organizationId) {
      const row = await prisma.migrationRegistration.findFirst({
        where: { id, organizationId },
        include: { gmsEvents: { orderBy: { createdAt: 'asc' } } },
      });
      if (!row) return null;
      const history: GmsHistoryEntry[] = row.gmsEvents.map((event) => ({
        phase: event.phase,
        at: event.createdAt.getTime(),
        note: event.note,
      }));
      return {
        id: row.id,
        organizationId: row.organizationId,
        phase: row.gmsPhase,
        externalRef: row.externalRef,
        history,
      };
    },
    async saveRegistration(row) {
      await prisma.migrationRegistration.update({
        where: { id: row.id },
        data: {
          gmsPhase: row.phase as GmsPhase | null,
          externalRef: row.externalRef,
        },
      });
      await prisma.gmsStatusEvent.deleteMany({ where: { registrationId: row.id } });
      if (row.history.length) {
        await prisma.gmsStatusEvent.createMany({
          data: row.history.map((event) => ({
            organizationId: row.organizationId,
            registrationId: row.id,
            phase: event.phase,
            note: event.note,
            createdAt: new Date(event.at),
          })),
        });
      }
    },
  };
}

export function hotelGmsDeps(mailer: GmsMailer = silentGmsMailer): GmsDeps {
  return {
    store: prismaGmsStore(),
    mailer,
    box: createGmsSecretBox(sessionKeyMaterial()),
    portal: createMockGmsPortal(),
  };
}
