import type { ScheduledProcedure } from '@/lib/clinic-procedure-validate';
import { getSecret } from "@era/satellite-kit/secrets";

const CLINIC_URL = process.env.CLINIC_BRIDGE_URL?.replace(/\/$/, '');

function clinicServiceToken(): string {
  return (
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN?.trim() ||
    getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim()
  );
}

export async function validateProcedureWithClinic(input: {
  organizationId: string;
  procedureCode: string;
  startAt: Date;
  endAt: Date;
  existing: ScheduledProcedure[];
}): Promise<{ ok: boolean; violations: Array<{ message: string }> }> {
  const TOKEN = clinicServiceToken();
  if (!CLINIC_URL || !TOKEN) {
    return { ok: true, violations: [] };
  }
  try {
    const res = await fetch(`${CLINIC_URL}/api/internal/v1/procedure-validate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        organizationId: input.organizationId,
        procedureCode: input.procedureCode,
        startAt: input.startAt,
        endAt: input.endAt,
        existing: input.existing,
      }),
    });
    if (!res.ok) {
      return { ok: true, violations: [] };
    }
    return res.json() as Promise<{ ok: boolean; violations: Array<{ message: string }> }>;
  } catch {
    return { ok: true, violations: [] };
  }
}
