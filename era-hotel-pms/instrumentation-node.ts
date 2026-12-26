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
        `[hotel-pms] organization bind hydrated source=${result.source} org=${result.organizationId}`,
      );
    } else {
      console.warn("[hotel-pms] organization bind not set at boot (Sync or env required in production)");
    }
  } catch (err) {
    console.error("[hotel-pms] onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
  // Clinic lifecycle and infotour auto-release run in nest/main.ts.
  // Next only hydrates the UI bind so the timers are not started twice.
}
