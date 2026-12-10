import { releaseDuePromoAllotments } from "@/lib/services/infotour-promo.service";
import { autoReleaseSlotKey } from "@/lib/services/infotour-variant";

let lastSlot = "";
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

/** Same work as POST /api/cron/infotour-auto-release. A second pass is a no-op. */
export async function runInfotourAutoReleaseAllOrgs(now = new Date()): Promise<{
  byOrganization: unknown[];
}> {
  if (running) return { byOrganization: [] };
  running = true;
  try {
    const { fetchHotelPoolOrganizationIds } = await import("@/lib/cron-organization-ids");
    const { runWithSatelliteTenant } = await import(
      /* webpackIgnore: true */ "@era/satellite-kit"
    );
    let orgs: string[];
    try {
      orgs = await fetchHotelPoolOrganizationIds();
    } catch (err) {
      console.error("[hotel] infotour auto-release pool list failed", err);
      return { byOrganization: [{ error: "pool_registry_failed" }] };
    }
    if (!orgs.length) return { byOrganization: [{ error: "pool_registry_empty" }] };
    const byOrganization = [];
    for (const organizationId of orgs) {
      const part = await runWithSatelliteTenant({ organizationId }, async () => {
        const result = await releaseDuePromoAllotments(now);
        return { organizationId, ...result };
      });
      byOrganization.push(part);
    }
    return { byOrganization };
  } finally {
    running = false;
  }
}

/** In-process Asia/Baku tick, once per five-minute bucket. */
export function startInfotourAutoReleaseSchedule(): void {
  if (timer) return;
  const tick = () => {
    const slot = autoReleaseSlotKey(new Date());
    if (slot === lastSlot) return;
    lastSlot = slot;
    void runInfotourAutoReleaseAllOrgs()
      .then((result) => console.info("[hotel] infotour auto-release", JSON.stringify(result)))
      .catch((err) => console.error("hotel infotour auto-release failed", err));
  };
  timer = setInterval(tick, 30_000);
  if (typeof timer.unref === "function") timer.unref();
}
