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
import { FnbNativeModule } from "./native/fnb-native.module";
import { KitApiController } from "./kit-api.controller";

void KitApiController;

@Module({
  imports: [FnbNativeModule],
})
class FnbNestModule {}

async function main() {
  await bootManagedSecrets();
  const app = await NestFactory.create(FnbNestModule, { logger: ["error", "warn"] });
  app.useGlobalInterceptors(
    new SatelliteMutationAuditInterceptor(async (row) => {
      await prisma.satelliteAuditLog.create({ data: row });
    }, ["/api/auth/session/refresh-permissions"]),
  );
  const http = app.getHttpAdapter().getInstance();
  http.use(express.json({ limit: "2mb" }));
  applySatelliteSingleOrganizationTenantMiddleware(http);
  try {
    const { upsertFnbOrgSnapshot } = await import("@/lib/fnb-org-snapshot");
    const { onSatelliteBoot } = await import("@era/satellite-kit/tenancy/boot");
    const result = await onSatelliteBoot({
      prisma,
      onSharedOrgSnapshot: async (organizationId, snap) => {
        await upsertFnbOrgSnapshot(organizationId, {
          edition: snap.edition,
          activeModules: snap.activeModules,
        });
      },
    });
    if (result.organizationId) {
      console.info(
        `[fnb-pos] nest organization bind hydrated source=${result.source} org=${result.organizationId}`,
      );
    } else {
      console.warn("[fnb-pos] nest organization bind not set at boot (Sync or env required in production)");
    }
  } catch (err) {
    console.error("[fnb-pos] nest onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
  const publicApi = [
    "/api/auth/login",
    "/api/auth/sso/exchange",
    "/api/auth/agency-sso/exchange",
    "/api/health",
    "/api/events/dispatch",
    "/api/locale",
    "/api/internal",
    "/api/integration/staff-provision",
    "/api/integration/settlement-confirmed",
    "/api/public/menu",
    "/api/public/platform-links",
    "/api/auth/pin",
    "/api/auth/card",
    "/api/auth/terminal",
  ];
  http.use((req: { originalUrl?: string; url?: string; headers: Record<string, unknown> }, res: { status: (code: number) => { json: (body: unknown) => void } }, next: () => void) => {
    const pathname = (req.originalUrl ?? req.url ?? "").split("?")[0];
    if (!pathname.startsWith("/api")) return next();
    if (publicApi.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return next();
    const cookie = String(req.headers.cookie ?? "");
    const bearer = String(req.headers.authorization ?? "");
    if (!cookie && !bearer.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  });
  try {
    const { startFnbFiscalSaleQueueBackgroundDrain } = await import(
      "@/lib/fiscal-sale-queue.service"
    );
    startFnbFiscalSaleQueueBackgroundDrain();
  } catch (err) {
    console.error("[fnb-pos] fiscal sale queue drain timer skipped", err);
  }
  try {
    const { startStaffOutletOrchestratorBackfillWorker } = await import(
      "@/lib/staff-outlet-orchestrator-backfill.service"
    );
    startStaffOutletOrchestratorBackfillWorker();
  } catch (err) {
    console.error("[fnb-pos] staff-outlet orchestrator backfill worker skipped", err);
  }
  const port = Number(process.env.NEST_PORT ?? process.env.FNB_NEST_PORT ?? 13202);
  await app.listen(port, "127.0.0.1");
  console.log(`fnb nest http://127.0.0.1:${port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
