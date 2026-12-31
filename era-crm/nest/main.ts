import "reflect-metadata";
import "@/lib/sat-bff-config";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import express from "express";
import {
  applySatelliteSingleOrganizationTenantMiddleware,
  createSatelliteApiController,
  SatelliteMutationAuditInterceptor,
} from "@era/satellite-kit/nest";
import { bootManagedSecrets } from "@era/satellite-kit/secrets/store";
import { prisma } from "@/lib/prisma";
import { registerCrmRoutes } from "./generated/register";
import { registerKitRoutes } from "./kit-routes";
import { registerIntegrationsRoutes } from "./integrations-routes";
import { startOutboxWorkerLoop } from "@/lib/integrations/outbox.worker";
import { startInboundWorkerLoop } from "@/lib/integrations/inbound.worker";
import { startEmailPollerLoop } from "@/lib/integrations/email.poller";
import { startOauthRenewLoop } from "@/lib/integrations/oauth-renew.worker";

const router = express.Router();
registerCrmRoutes(router);
registerKitRoutes(router);
registerIntegrationsRoutes(router);
const CrmApiController = createSatelliteApiController(router);

@Module({
  controllers: [CrmApiController],
})
class CrmNestModule {}

async function main() {
  await bootManagedSecrets();
  // Nest serves /api and owns the integration timers. Next instrumentation
  // hydrates only the UI process, so this process must boot the bind itself.
  // SHARED still clears the process bind (kit); workers then idle.
  try {
    const { onSatelliteBoot, getRuntimeOrganizationId } = await import(
      "@era/satellite-kit/tenancy/boot"
    );
    const result = await onSatelliteBoot({ prisma, satelliteKey: "industry_crm" });
    // SHARED boot clears the process bind after hydrate. Log the id that remains.
    const organizationId = getRuntimeOrganizationId();
    if (organizationId) {
      console.info(
        `[crm] nest organization bind hydrated source=${result.source} org=${organizationId}`,
      );
    } else {
      console.warn(
        "[crm] nest organization bind not set at boot (Sync or env required in production)",
      );
    }
  } catch (err) {
    console.error("[crm] nest onSatelliteBoot failed", err);
    if (err instanceof Error && err.message.includes("[managed-secrets]")) throw err;
  }
  try {
    const { ensureCrmIntegrationsKek } = await import(
      "@/lib/integrations/crm-kek"
    );
    await ensureCrmIntegrationsKek();
  } catch (e) {
    // Non-fatal in dev; production enable paths still fail-closed.
    // eslint-disable-next-line no-console
    console.warn(
      `[crm] KEK bootstrap: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  const app = await NestFactory.create(CrmNestModule, { logger: ["error", "warn"] });
  app.useGlobalInterceptors(
    new SatelliteMutationAuditInterceptor(async (row) => {
      await prisma.satelliteAuditLog.create({ data: row });
    }),
  );
  const http = app.getHttpAdapter().getInstance();

  // TZ T-I05: capture raw body for HMAC *before* any JSON parser consumes the stream.
  http.use(
    "/api/integrations/hooks",
    express.json({
      limit: "5mb",
      verify: (req, _res, buf) => {
        (req as { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  http.use(express.json({ limit: "2mb" }));
  applySatelliteSingleOrganizationTenantMiddleware(http);

  const publicApi = [
    "/api/auth/login",
    "/api/auth/sso/exchange",
    "/api/auth/agency-sso/exchange",
    "/api/health",
    "/api/events/dispatch",
    "/api/locale",
    "/api/internal",
    "/api/integration/staff-provision",
    "/api/integrations/hooks",
    "/api/integrations/ics",
    "/api/public/platform-links",
  ];
  http.use(
    (
      req: { originalUrl?: string; url?: string; headers: Record<string, unknown> },
      res: { status: (code: number) => { json: (body: unknown) => void } },
      next: () => void,
    ) => {
      const pathname = String(req.originalUrl ?? req.url ?? "").split("?")[0];
      if (!pathname.startsWith("/api")) return next();
      if (publicApi.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
        return next();
      }
      const cookie = String(req.headers.cookie ?? "");
      const bearer = String(req.headers.authorization ?? "");
      if (!cookie && !bearer.startsWith("Bearer ")) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      next();
    },
  );
  const port = Number(process.env.NEST_PORT ?? process.env.CRM_NEST_PORT ?? 13207);
  await app.listen(port, "127.0.0.1");
  console.log(`crm nest http://127.0.0.1:${port}`);
  // TZ T-I05 / T-I06 / T-I13 / T-I24 / T-I28: workers + OAuth renew + calendar sync.
  startInboundWorkerLoop();
  startOutboxWorkerLoop();
  startEmailPollerLoop();
  startOauthRenewLoop();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
