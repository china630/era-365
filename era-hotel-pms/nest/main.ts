import "reflect-metadata";
import "@/lib/sat-bff-config";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import express from "express";
import {
  SatelliteMutationAuditInterceptor,
  applySatelliteSingleOrganizationTenantMiddleware,
} from "@era/satellite-kit/nest";
import { bootManagedSecrets } from "@era/satellite-kit/secrets/store";
import { prisma } from "@/lib/prisma";
import { HotelNativeModule } from "./native/hotel-native.module";
import { KitApiController } from "./kit-api.controller";

void KitApiController;

@Module({
  imports: [HotelNativeModule],
})
class HotelGuestNestModule {}

async function main() {
  await bootManagedSecrets();
  const app = await NestFactory.create(HotelGuestNestModule, { logger: ["error", "warn"] });
  app.useGlobalInterceptors(
    new SatelliteMutationAuditInterceptor(async (row) => {
      await prisma.satelliteAuditLog.create({ data: row });
    }, ["/api/auth/session/refresh-permissions"]),
  );
  const http = app.getHttpAdapter().getInstance();
  // Elektraweb bridge batches folio/guest envelopes; default 100kb yields 413.
  http.use(express.json({ limit: "5mb" }));
  applySatelliteSingleOrganizationTenantMiddleware(http);
  // F9: the API process is Nest. Next instrumentation still hydrates the UI
  // process bind; timers live only here so they are not started twice.
  try {
    const { onSatelliteBoot } = await import("@era/satellite-kit/tenancy/boot");
    const result = await onSatelliteBoot({ prisma });
    if (result.organizationId) {
      console.info(
        `[hotel-pms] nest organization bind hydrated source=${result.source} org=${result.organizationId}`,
      );
    } else {
      console.warn("[hotel-pms] nest organization bind not set at boot (Sync or env required in production)");
    }
  } catch (err) {
    console.error("[hotel-pms] nest onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
  try {
    const { startClinicLifecycleOutbox } = await import("@/lib/integration/clinic-lifecycle-outbox");
    startClinicLifecycleOutbox();
  } catch (err) {
    console.error("[hotel-pms] clinic lifecycle outbox timer skipped", err);
  }
  try {
    const { startInfotourAutoReleaseSchedule } = await import(
      "@/lib/infotour-auto-release-schedule"
    );
    startInfotourAutoReleaseSchedule();
  } catch (err) {
    console.error("[hotel] infotour auto-release schedule skipped", err);
  }
  try {
    const { startChannelAriDrainSchedule } = await import(
      "@/lib/channel/channel-ari-drain-schedule"
    );
    startChannelAriDrainSchedule();
  } catch (err) {
    console.error("[hotel-pms] channel ARI drain timer skipped", err);
  }
  try {
    const { startHotelWebhookDrainSchedule } = await import("@/lib/open-api/webhook-drain-schedule");
    startHotelWebhookDrainSchedule();
  } catch (err) {
    console.error("[hotel-pms] webhook drain timer skipped", err);
  }
  try {
    const { startHotelFiscalSaleQueueBackgroundDrain } = await import(
      "@/lib/fiscal-sale-queue.service"
    );
    startHotelFiscalSaleQueueBackgroundDrain();
  } catch (err) {
    console.error("[hotel-pms] fiscal sale queue drain timer skipped", err);
  }
  const port = Number(process.env.NEST_PORT ?? process.env.HOTEL_NEST_PORT ?? 13201);
  await app.listen(port, "127.0.0.1");
  console.log(`hotel guest nest http://127.0.0.1:${port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
