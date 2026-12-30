/**
 * Periodic OAuth token renew + calendar task sync (T-I24 / T-I28).
 */
import { renewExpiringOAuthTokens } from "@/lib/integrations/oauth-google-ms.service";
import { syncOpenTasksToCalendars } from "@/lib/integrations/calendar-sync.service";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { runIntegrationWorkerTick } from "@/lib/integrations/worker-readiness";
import {
  crmIntegrationWorkersUseSharedIsolation,
  listCrmIntegrationWorkerOrganizationIds,
  logCrmIntegrationWorkerOrgFailure,
} from "@/lib/integrations/worker-tenant";

let started = false;

async function renewOAuthForEachOrganization(): Promise<void> {
  const orgIds = await listCrmIntegrationWorkerOrganizationIds();
  const isolate = crmIntegrationWorkersUseSharedIsolation();
  for (const organizationId of orgIds) {
    try {
      await runWithSatelliteTenant({ organizationId }, async () => {
        const n = await renewExpiringOAuthTokens();
        if (n) console.log("[oauth-renew] refreshed", n);
        const c = await syncOpenTasksToCalendars();
        if (c) console.log("[calendar-sync] upserted", c);
      });
    } catch (err) {
      if (!isolate) throw err;
      logCrmIntegrationWorkerOrgFailure("oauth-renew", organizationId, err);
    }
  }
}

export function runOauthRenewTick(): Promise<"idle" | "ran"> {
  return runIntegrationWorkerTick(() => renewOAuthForEachOrganization());
}

export function startOauthRenewLoop(intervalMs = 15 * 60_000): void {
  if (started) return;
  started = true;
  const tick = () => {
    void runOauthRenewTick().catch((err) => console.error("[oauth-renew]", err));
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
}
