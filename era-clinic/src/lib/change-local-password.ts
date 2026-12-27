import {
  changeUnifiedStaffLocalPassword,
  UnifiedLocalPasswordError,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

export const LOCAL_PASSWORD_MIN_LENGTH = 8;

export { UnifiedLocalPasswordError as LocalPasswordError };

export async function changeLocalPassword(input: {
  userId: string;
  organizationId: string;
  login: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await changeUnifiedStaffLocalPassword({
    prisma,
    sessionSub: input.userId,
    identifier: input.login,
    organizationId: input.organizationId,
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
  });
}