import type { PrismaService } from "../prisma/prisma.service";
import { verifyStaffPasswordHash } from "./staff-password.util";

const SSO_NO_PASSWORD = "sso:no-password";

export async function verifyStaffPasswordForUser(
  prisma: PrismaService,
  user: { id: string; passwordHash: string },
  password: string,
): Promise<boolean> {
  const candidates: string[] = [];
  const primary = user.passwordHash?.trim();
  if (primary && primary !== SSO_NO_PASSWORD) {
    candidates.push(primary);
  }
  const alternates = await prisma.userStaffPasswordCredential.findMany({
    where: { userId: user.id, revokedAt: null },
    select: { passwordHash: true },
  });
  for (const row of alternates) {
    const h = row.passwordHash?.trim();
    if (h) candidates.push(h);
  }
  for (const hash of candidates) {
    if (await verifyStaffPasswordHash(password, hash)) return true;
  }
  return false;
}

export async function addStaffPasswordCredential(
  prisma: PrismaService,
  input: {
    userId: string;
    passwordHash: string;
    label?: string | null;
  },
): Promise<void> {
  const hash = input.passwordHash.trim();
  if (!hash || hash === SSO_NO_PASSWORD) return;
  const existing = await prisma.userStaffPasswordCredential.findMany({
    where: { userId: input.userId, revokedAt: null },
    select: { passwordHash: true },
  });
  if (existing.some((r) => r.passwordHash === hash)) return;
  const wasRevoked = await prisma.userStaffPasswordCredential.findFirst({
    where: { userId: input.userId, passwordHash: hash, revokedAt: { not: null } },
    select: { id: true },
  });
  if (wasRevoked) return;
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true },
  });
  if (user?.passwordHash === hash) return;
  await createStaffPasswordCredentialRow(prisma, {
    userId: input.userId,
    passwordHash: hash,
    label: input.label ?? null,
  });
}

/** One-time satellite transfer marker (may match primary hash). */
export async function recordStaffCredentialTransferLabel(
  prisma: PrismaService,
  input: { userId: string; passwordHash: string; label: string },
): Promise<void> {
  const label = input.label.trim();
  if (!label) return;
  const existing = await prisma.userStaffPasswordCredential.findFirst({
    where: { userId: input.userId, label },
    select: { id: true },
  });
  if (existing) return;
  const hash = input.passwordHash.trim();
  if (!hash || hash === SSO_NO_PASSWORD) return;
  await createStaffPasswordCredentialRow(prisma, {
    userId: input.userId,
    passwordHash: hash,
    label,
  });
}

async function createStaffPasswordCredentialRow(
  prisma: PrismaService,
  input: { userId: string; passwordHash: string; label: string | null },
): Promise<void> {
  await prisma.userStaffPasswordCredential.create({
    data: {
      userId: input.userId,
      passwordHash: input.passwordHash.trim(),
      label: input.label?.trim() || null,
    },
  });
}

export async function replacePrimaryStaffPassword(
  prisma: PrismaService,
  userId: string,
  passwordHash: string,
): Promise<void> {
  const hash = passwordHash.trim();
  await prisma.$transaction([
    prisma.userStaffPasswordCredential.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: hash,
        sessionVersion: { increment: 1 },
      },
    }),
  ]);
}