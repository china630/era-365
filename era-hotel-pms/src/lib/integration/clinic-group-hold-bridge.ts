import { requestOrganizationId } from '@/lib/request-organization';
import { getSecret } from "@era/satellite-kit/secrets";

export type ClinicGroupGuest = {
  key: string;
  displayName: string;
  globalPersonId?: string | null;
  hotelReservationId?: string | null;
  phone?: string | null;
};

export type ClinicGroupPlaceResult = {
  skipped: boolean;
  placed?: number;
  error?: string;
};

function clinicBaseUrl(): string | null {
  const base = (
    process.env.CLINIC_URL ??
    process.env.ERA_CLINIC_URL ??
    process.env.CLINIC_API_URL ??
    ''
  ).replace(/\/$/, '');
  return base || null;
}

/**
 * Hotel → clinic bulk placement over the clinic bridge.
 * Passport stays on the hotel guest. Clinic receives the display name and MDM id.
 */
export async function notifyClinicGroupPlacement(input: {
  organizationId?: string;
  groupCode: string;
  members: ClinicGroupGuest[];
  fetchImpl?: typeof fetch;
}): Promise<ClinicGroupPlaceResult> {
  const base = clinicBaseUrl();
  if (!base) return { skipped: true };
  const secret = getSecret("CLINIC_BRIDGE_SECRET").trim();
  if (!secret) throw new Error("CLINIC_BRIDGE_SECRET is required");
  let organizationId = input.organizationId;
  if (!organizationId) {
    try {
      organizationId = requestOrganizationId();
    } catch {
      return { skipped: true, error: 'ORG' };
    }
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const res = await fetchImpl(`${base}/api/integration/group-hold/place`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-clinic-bridge-secret': secret,
    },
    body: JSON.stringify({
      organizationId,
      groupCode: input.groupCode,
      members: input.members.map((member) => ({
        key: member.key,
        displayName: member.displayName,
        globalPersonId: member.globalPersonId ?? null,
        hotelReservationId: member.hotelReservationId ?? null,
      })),
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    return { skipped: false, error: `CLINIC_${res.status}` };
  }
  const body = (await res.json().catch(() => ({}))) as { placed?: number };
  return { skipped: false, placed: body.placed ?? 0 };
}
