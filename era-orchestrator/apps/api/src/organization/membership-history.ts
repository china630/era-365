import {
  MembershipDeactivationSource,
  OrganizationMembershipEventType,
  Prisma,
  UserRole,
} from "@era365/database";

export type MembershipEventWrite = {
  organizationId: string;
  userId?: string | null;
  eventType: OrganizationMembershipEventType;
  actorUserId?: string | null;
  role?: UserRole | null;
  previousRole?: UserRole | null;
  organizationRoleId?: string | null;
  source?: MembershipDeactivationSource | null;
  reason?: string | null;
  inviteEmail?: string | null;
  payload?: Record<string, unknown>;
  createdAt?: Date;
};

type EventWriter = {
  organizationMembershipEvent: {
    create: (args: {
      data: Prisma.OrganizationMembershipEventUncheckedCreateInput;
    }) => Promise<unknown>;
  };
};

/** Append-only. Pass the transaction client when the change shares a transaction. */
export async function appendMembershipEvent(
  db: EventWriter,
  input: MembershipEventWrite,
): Promise<void> {
  await db.organizationMembershipEvent.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId ?? null,
      eventType: input.eventType,
      actorUserId: input.actorUserId ?? null,
      role: input.role ?? null,
      previousRole: input.previousRole ?? null,
      organizationRoleId: input.organizationRoleId ?? null,
      source: input.source ?? null,
      reason: input.reason?.trim() || null,
      inviteEmail: input.inviteEmail?.trim().toLowerCase() || null,
      payload: (input.payload ?? {}) as Prisma.InputJsonValue,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    },
  });
}
