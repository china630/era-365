import { HttpException } from "@nestjs/common";
import {
  describeLoginHostBinding,
  resolveLoginOrganizationId,
  type KitHeaderSource,
} from "@era/satellite-kit";
import { getClinicPoolOrganizationIds } from "@/lib/clinic-pool-tenant";

/**
 * Temporary compatibility (Nafta SHARED, single org in pool, no process bind):
 * when the caller omits organizationId, use the only pool member. Otherwise fail closed.
 * Explicit ids must be members of the cached pool list.
 */
export async function resolveClinicPoolOrganizationId(opts: {
  organizationId?: string | null;
  headers?: KitHeaderSource;
}): Promise<string> {
  const pool = await getClinicPoolOrganizationIds();
  const explicit = opts.organizationId?.trim();
  if (explicit) {
    if (!pool.includes(explicit)) {
      throw new HttpException(
        { error: "organization not enabled for this clinic pool", code: "ORG_NOT_IN_POOL" },
        403,
      );
    }
    return explicit;
  }

  if (opts.headers) {
    const binding = describeLoginHostBinding(opts.headers);
    if (binding.hostBound && binding.orgNo) {
      try {
        const resolved = await resolveLoginOrganizationId(binding.orgNo);
        if ("organizationId" in resolved && typeof resolved.organizationId === "string") {
          const id = resolved.organizationId.trim();
          if (pool.includes(id)) return id;
        }
      } catch {
        /* fall through */
      }
    }
  }

  if (pool.length === 1) return pool[0]!;
  throw new HttpException(
    {
      error: "organizationId required when multiple organizations share this clinic",
      code: "ORG_REQUIRED",
    },
    400,
  );
}