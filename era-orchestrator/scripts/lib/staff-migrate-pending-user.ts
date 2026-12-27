export const STAFF_MIGRATE_PENDING_USER_ID = "__pending_user_create__";

export function isStaffMigratePendingUserId(userId: string | null | undefined): boolean {
  return userId === STAFF_MIGRATE_PENDING_USER_ID;
}