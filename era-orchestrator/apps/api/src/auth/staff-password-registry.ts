import type { PrismaService } from "../prisma/prisma.service";
import { verifyStaffPasswordHash } from "./staff-password.util";

const SSO_NO_PASSWORD = "sso:no-password";

/** Verify password against orchestrator primary hash only (single SoR). */
export async function verifyStaffPasswordForUser(
  prisma: PrismaService,
  user: { id: string; passwordHash: string },
  password: string,
): Promise<boolean> {
  const primary = user.passwordHash?.trim();
  if (!primary || primary === SSO_NO_PASSWORD) return false;
  return verifyStaffPasswordHash(password, primary);
}

/** Replace staff primary password and invalidate all sessions (password reset / admin set). */
export async function replacePrimaryStaffPassword(
  prisma: PrismaService,
  userId: string,
  passwordHash: string,
): Promise<void> {
  const hash = passwordHash.trim();
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: hash,
      sessionVersion: { increment: 1 },
    },
  });
}

/** Record a completed one-time satellite import (label only; never stores password hash). */
export async function recordStaffSatelliteImportLabel(
  prisma: PrismaService,
  input: { userId: string; label: string },
): Promise<void> {
  const label = input.label.trim();
  if (!label) return;
  const existing = await prisma.userStaffSatelliteImport.findUnique({
    where: { userId_label: { userId: input.userId, label } },
    select: { id: true },
  });
  if (existing) return;
  await prisma.userStaffSatelliteImport.create({
    data: { userId: input.userId, label },
  });
}

export async function hasStaffSatelliteImportLabel(
  prisma: PrismaService,
  input: { userId: string; label: string },
): Promise<boolean> {
  const label = input.label.trim();
  if (!label) return false;
  const row = await prisma.userStaffSatelliteImport.findUnique({
    where: { userId_label: { userId: input.userId, label } },
    select: { id: true },
  });
  return Boolean(row);
}