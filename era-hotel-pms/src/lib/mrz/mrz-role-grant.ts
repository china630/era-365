import {
  PERMISSIONS,
  parsePermissions,
  permissionsForRole,
  permissionsJsonNeedsTemplate,
  serializePermissions,
  type Permission,
} from "@/lib/auth/permissions";
import { MRZ_DEFAULT_GRANT_ROLES } from "@/lib/mrz/scan-access";

function isDefaultMrzRole(roleCode: string): boolean {
  return (MRZ_DEFAULT_GRANT_ROLES as readonly string[]).includes(roleCode);
}

/**
 * JSON to store when the hotel enables MRZ, or null when the role already
 * has the grant or is not a default front-office role.
 * Invalid JSON is replaced by that role's template (which includes the grant).
 * A valid array, including an intentional empty one, only gains this one key.
 */
export function permissionsJsonWithDefaultMrz(
  roleCode: string,
  permissionsJson: string | null | undefined,
): string | null {
  if (!isDefaultMrzRole(roleCode)) return null;
  if (permissionsJsonNeedsTemplate(permissionsJson)) {
    const template = permissionsForRole(roleCode);
    if (!template.includes(PERMISSIONS.GUESTS_MRZ)) return null;
    return serializePermissions(template);
  }
  const current = parsePermissions(permissionsJson ?? "[]");
  if (current.includes(PERMISSIONS.GUESTS_MRZ)) return null;
  return serializePermissions([...current, PERMISSIONS.GUESTS_MRZ] as Permission[]);
}
