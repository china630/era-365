export async function registerNode() {
  await import("@/lib/sat-bff-config");
  const { bootManagedSecrets } = await import(
    /* webpackIgnore: true */ "@era/satellite-kit/secrets/store"
  );
  await bootManagedSecrets();
  const { prisma } = await import("@/lib/prisma");
  const { onSatelliteBoot } = await import(
    /* webpackIgnore: true */ "@era/satellite-kit/tenancy/boot"
  );
  try {
    const result = await onSatelliteBoot({ prisma });
    if (result.organizationId) {
      console.info(
        `[clinic] organization bind hydrated source=${result.source} org=${result.organizationId}`,
      );
    } else {
      console.warn("[clinic] organization bind not set at boot (Sync or env required in production)");
    }
  } catch (err) {
    console.error("[clinic] onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
  const { startClinicStayReconcile } = await import("@/lib/stay-reconcile-schedule");
  startClinicStayReconcile();
  const { startProcedureNoShowSweepSchedule } = await import(
    "@/lib/procedure-no-show-schedule"
  );
  startProcedureNoShowSweepSchedule();
  const { startClosedUnpaidSweepSchedule } = await import(
    "@/lib/closed-unpaid-schedule"
  );
  startClosedUnpaidSweepSchedule();
  const { startGroupHoldAutoReleaseSchedule } = await import(
    "@/lib/group-hold-release-schedule"
  );
  startGroupHoldAutoReleaseSchedule();
}
