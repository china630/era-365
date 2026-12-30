import { requestOrganizationId } from "@/lib/request-organization";
import { resolveClinicProgramCode } from "@/lib/services/medical-package-resolve.service";
import { getSecret } from "@era/satellite-kit/secrets";

const TTL_MS = 60_000;
const cacheByOrg = new Map<string, { at: number; codes: Set<string> }>();

/** Current clinic template codes. Null when the clinic did not answer. */
export async function loadClinicProgramCodes(): Promise<Set<string> | null> {
  const org = requestOrganizationId();
  const hit = cacheByOrg.get(org);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.codes;
  const base = (process.env.CLINIC_INTERNAL_URL ?? process.env.CLINIC_URL ?? process.env.ERA_CLINIC_URL ?? "")
    .replace(/\/$/, "");
  const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!base || !token) return hit?.codes ?? null;
  const res = await fetch(
    `${base}/api/internal/v1/program-template-codes?organizationId=${encodeURIComponent(org)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    },
  ).catch(() => null);
  if (!res?.ok) return hit?.codes ?? null;
  const body = (await res.json().catch(() => null)) as { codes?: unknown } | null;
  const codes = new Set(
    (Array.isArray(body?.codes) ? body.codes : [])
      .map((code) => String(code).trim().toUpperCase())
      .filter(Boolean),
  );
  cacheByOrg.set(org, { at: Date.now(), codes });
  return codes;
}

export async function clinicProgramCodeForEvent(
  plan: { code?: string | null } | null | undefined,
): Promise<string | undefined> {
  const codes = await loadClinicProgramCodes();
  return resolveClinicProgramCode(plan?.code, codes) ?? undefined;
}

export async function acceptGuestPackageCode(
  raw: string | null | undefined,
): Promise<string | null> {
  const { acceptCatalogPackageCode } = await import(
    '@/lib/services/hotel-sellable-package.service'
  );
  const fromCatalog = await acceptCatalogPackageCode(raw);
  if (fromCatalog) return fromCatalog;
  // Catalog empty / misconfig: do not invent SKUs from clinic live dump or hardcode.
  return null;
}
