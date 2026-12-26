import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { ControlPlanePrismaService } from "../prisma/control-plane-prisma.service";
import { PrismaService } from "../prisma/prisma.service";
import { SupportAdminController } from "./support-admin.controller";
import { SupportGeminiClient } from "./support-gemini.client";
import { SupportHourlyCron } from "./support-hourly.cron";
import { SupportOutbound } from "./support-outbound";
import { SupportSecretReader } from "./support-secrets";
import { SupportWebhooksController } from "./support-webhooks.controller";
import { SupportController } from "./support.controller";
import { SupportModule } from "./support.module";
import { SupportService } from "./support.service";

describe("SupportModule dependency injection", () => {
  it("compiles and resolves the Gemini client, service, and controllers", async () => {
    const prisma = {
      eraManagedSecret: { findUnique: jest.fn() },
      systemConfig: { findUnique: jest.fn() },
      auditLog: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn() },
      getPgPool: jest.fn().mockReturnValue({
        query: jest.fn().mockResolvedValue({ rows: [{ exists: false }], rowCount: 0 }),
      }),
      $connect: jest.fn(),
      $disconnect: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [SupportModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(ControlPlanePrismaService)
      .useValue(prisma)
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    expect(moduleRef.get(SupportGeminiClient)).toBeInstanceOf(SupportGeminiClient);
    expect(moduleRef.get(SupportService)).toBeInstanceOf(SupportService);
    expect(moduleRef.get(SupportSecretReader)).toBeInstanceOf(SupportSecretReader);
    expect(moduleRef.get(SupportOutbound)).toBeInstanceOf(SupportOutbound);
    expect(moduleRef.get(SupportHourlyCron)).toBeInstanceOf(SupportHourlyCron);
    expect(moduleRef.get(SupportController)).toBeInstanceOf(SupportController);
    expect(moduleRef.get(SupportAdminController)).toBeInstanceOf(SupportAdminController);
    expect(moduleRef.get(SupportWebhooksController)).toBeInstanceOf(SupportWebhooksController);

    const client = moduleRef.get(SupportGeminiClient);
    await expect(
      client.complete({
        apiKey: "",
        model: "gemini-2.5-flash",
        system: "system",
        user: "user",
        fallback: "SAFE_REPLY",
      }),
    ).resolves.toEqual({ text: "SAFE_REPLY", source: "fallback" });

    await moduleRef.close();
  });
});
