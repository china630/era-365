export async function register() {
  await import("@/lib/sat-bff-config");
  if (process.env.NEXT_RUNTIME === "edge") return;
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
        `[construction] organization bind hydrated source=${result.source} org=${result.organizationId}`,
      );
    } else {
      console.warn("[construction] organization bind not set at boot (Sync or env required in production)");
    }
  } catch (err) {
    console.error("[construction] onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
}
