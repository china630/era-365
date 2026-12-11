import { autoReleaseSlotKey } from "@/domain/planning/group-hold";
import { releaseDueGroupHolds } from "@/domain/planning/group-hold.service";

let lastSlot = "";
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

/**
 * Same work as POST /api/cron/group-hold-release. Idempotent: a released hold
 * is not released again.
 */
export async function runGroupHoldAutoReleaseAllOrgs(now = new Date()): Promise<{
  byOrganization: unknown[];
}> {
  if (running) return { byOrganization: [] };
  running = true;
  try {
    const { fetchClinicPoolOrganizationIds } = await import("@/lib/cron-organization-ids");
    const { runWithSatelliteTenant } = await import(
      /* webpackIgnore: true */ "@era/satellite-kit"
    );
    let orgs: string[];
    try {
      orgs = await fetchClinicPoolOrganizationIds();
    } catch (err) {
      console.error("[clinic] group-hold release pool list failed", err);
      return { byOrganization: [{ error: "pool_registry_failed" }] };
    }
    if (!orgs.length) {
      return { byOrganization: [{ error: "pool_registry_empty" }] };
    }
    const byOrganization = [];
    for (const organizationId of orgs) {
      const part = await runWithSatelliteTenant({ organizationId }, async () => {
        const released = await releaseDueGroupHolds(now);
        return { organizationId, released };
      });
      byOrganization.push(part);
    }
    return { byOrganization };
  } finally {
    running = false;
  }
}

/** In-process Asia/Baku tick, once per five-minute bucket. */
export function startGroupHoldAutoReleaseSchedule(): void {
  if (timer) return;
  const tick = () => {
    const slot = autoReleaseSlotKey(new Date());
    if (slot === lastSlot) return;
    lastSlot = slot;
    void runGroupHoldAutoReleaseAllOrgs()
      .then((result) => console.info("[clinic] group-hold auto-release", JSON.stringify(result)))
      .catch((err) => console.error("clinic group-hold auto-release failed", err));
  };
  timer = setInterval(tick, 30_000);
  if (typeof timer.unref === "function") timer.unref();
}
