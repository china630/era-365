import { assertClinicAdminRoute } from "@/lib/auth/clinic-admin-guard";
import type { ClinicJson } from "@/lib/clinic-json";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";

export async function assertClinicImportAccess(
  req: { url: string },
): Promise<
  | { session: SatelliteStaffSessionPayload; error?: undefined }
  | { session?: undefined; error: ClinicJson }
> {
  const guard = await assertClinicAdminRoute(req);
  if (guard.error) return { error: guard.error };
  return { session: guard.session };
}
