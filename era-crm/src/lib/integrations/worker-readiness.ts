import {
  resolveSatelliteOrganizationId,
  SatelliteOrganizationUnboundError,
} from "@era/satellite-kit/tenancy/boot";
import { satelliteRuntimeConfig } from "@era/satellite-kit";
import { peekCrmIntegrationsKek } from "@/lib/integrations/crm-kek";
import { resolveCrmIntegrationWorkerOrganizations } from "@/lib/integrations/worker-tenant";

export type IntegrationWorkerBlocker = "organization_unbound" | "kek_unconfigured";

const warned = new Set<IntegrationWorkerBlocker>();
let warnedSharedPool = false;

/**
 * Inbound, outbox, IMAP, and OAuth workers share one process.
 * DEDICATED / ONPREM keep polling when the org is bound (env, bind file, or
 * `onSatelliteBoot` hydrate) and `CRM_INTEGRATIONS_KEK` is already loaded.
 * SHARED boot clears the process bind on purpose; these loops then idle
 * instead of scanning every tenant through an unfiltered client.
 * A missing KEK does not generate a key and does not call `encrypt` / `decrypt`.
 */
export function integrationWorkerBlocker(): IntegrationWorkerBlocker | null {
  if (!peekCrmIntegrationsKek()) return "kek_unconfigured";
  if (satelliteRuntimeConfig().deploymentTopology === "SHARED") {
    return null;
  }
  try {
    const organizationId = resolveSatelliteOrganizationId().organizationId.trim();
    if (!organizationId) return "organization_unbound";
  } catch (err) {
    if (err instanceof SatelliteOrganizationUnboundError) return "organization_unbound";
    throw err;
  }
  return null;
}

export function warnSharedPoolRegistryIdle(poolRegistryFailed: boolean): void {
  if (warnedSharedPool) return;
  warnedSharedPool = true;
  if (poolRegistryFailed) {
    console.warn(
      "[crm-workers] SHARED: orchestrator pool registry failed or is unreachable; inbound, outbox, email-poller, and oauth-renew idle until registry responds.",
    );
    return;
  }
  console.warn(
    "[crm-workers] SHARED: orchestrator pool registry returned no enabled organizations for industry_crm; workers idle until orgs are entitled.",
  );
}

export function warnIntegrationWorkersIdle(blocker: IntegrationWorkerBlocker): void {
  if (warned.has(blocker)) return;
  warned.add(blocker);
  if (blocker === "organization_unbound") {
    console.warn(
      "[crm-workers] ERA_SATELLITE_ORGANIZATION_ID is unset and the satellite organization is not bound; inbound, outbox, email-poller, and oauth-renew idle until Sync or env binds an organization. Tenant queries are not run.",
    );
    return;
  }
  console.warn(
    "[crm-workers] CRM_INTEGRATIONS_KEK missing in env and crm_system_config (fail-closed); inbound, outbox, email-poller, and oauth-renew idle until a KEK is configured. Encryption and provider calls stay disabled.",
  );
}

export async function runIntegrationWorkerTick(
  work: (orgIds: string[]) => Promise<unknown>,
): Promise<"idle" | "ran"> {
  const blocker = integrationWorkerBlocker();
  if (blocker) {
    warnIntegrationWorkersIdle(blocker);
    return "idle";
  }
  let snapshot: Awaited<ReturnType<typeof resolveCrmIntegrationWorkerOrganizations>>;
  try {
    snapshot = await resolveCrmIntegrationWorkerOrganizations();
  } catch (err) {
    if (err instanceof SatelliteOrganizationUnboundError) {
      warnIntegrationWorkersIdle("organization_unbound");
      return "idle";
    }
    throw err;
  }
  if (!snapshot.orgIds.length) {
    if (satelliteRuntimeConfig().deploymentTopology === "SHARED") {
      warnSharedPoolRegistryIdle(snapshot.poolRegistryFailed);
    } else {
      warnIntegrationWorkersIdle("organization_unbound");
    }
    return "idle";
  }
  await work(snapshot.orgIds);
  return "ran";
}

export function resetIntegrationWorkerReadinessForTests(): void {
  warned.clear();
  warnedSharedPool = false;
}