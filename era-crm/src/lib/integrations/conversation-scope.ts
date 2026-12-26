import type { getSatelliteSession } from "@/lib/api-utils";
import {
  assertLeadInScope,
  assertOrphanRecordAccess,
  resolveLeadScopeFromGrants,
} from "@/lib/integrations/lead-scope";

type StaffSession = NonNullable<Awaited<ReturnType<typeof getSatelliteSession>>>;

/** Same scope gate as GET /api/conversations/:id/messages (CRM-SCOPE-01). */
export async function assertConversationInStaffScope(input: {
  organizationId: string;
  userId: string | undefined;
  conversation: { leadId: string | null; assigneeId: string | null };
  session: StaffSession;
}): Promise<void> {
  const userId = String(input.userId ?? "");
  if (input.conversation.leadId) {
    await assertLeadInScope({
      organizationId: input.organizationId,
      userId,
      leadId: input.conversation.leadId,
      permissions: input.session.permissions ?? [],
      isOwner: input.session.isOwner === true,
    });
    return;
  }
  assertOrphanRecordAccess({
    scope: resolveLeadScopeFromGrants({
      permissions: input.session.permissions ?? [],
      isOwner: input.session.isOwner === true,
    }),
    userId,
    assigneeOrUserId: input.conversation.assigneeId,
  });
}