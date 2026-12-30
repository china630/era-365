import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { randomUUID } from "node:crypto";
import { AuthService } from "../auth/auth.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { ServiceAuthGuard } from "../common/guards/service-auth.guard";
import { StructureInternalController } from "./structure-internal.controller";
import { StructureService } from "./structure.service";

describe("StructureInternalController (HTTP + global JwtAuthGuard)", () => {
  let app: INestApplication;
  const serviceToken = "orch-structure-internal-http-guard-token";
  const organizationId = randomUUID();

  const structure = {
    backfillFnbCommercialOutlets: jest.fn().mockResolvedValue({ synced: 0 }),
    upsertOutletFromSatellite: jest.fn().mockResolvedValue({ id: "co-1" }),
  };

  beforeAll(async () => {
    resetManagedSecretsForTests();
    process.env.NODE_ENV = "test";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = serviceToken;
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      controllers: [StructureInternalController],
      providers: [
        Reflector,
        JwtAuthGuard,
        ServiceAuthGuard,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: ServiceAuthGuard },
        {
          provide: AuthService,
          useValue: {
            verifyAccessToken: jest
              .fn()
              .mockRejectedValue(new Error("service bearer is not a user JWT")),
          },
        },
        { provide: StructureService, useValue: structure },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
  });

  afterAll(async () => {
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    await app?.close();
  });

  function baseUrl(path: string): string {
    const addr = app.getHttpServer().address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}${path}`;
  }

  function serviceHeaders(token: string): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      "x-service-token": token,
      "Content-Type": "application/json",
    };
  }

  it("returns 401 for missing bearer (service-token check, not user JWT)", async () => {
    const res = await fetch(baseUrl("/v1/internal/structure/outlets/sync-fnb"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId }),
    });
    expect(res.status).toBe(401);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toMatch(/internal service token/i);
  });

  it("accepts F&B-style sync-fnb with service bearer (not Invalid or expired token)", async () => {
    const res = await fetch(baseUrl("/v1/internal/structure/outlets/sync-fnb"), {
      method: "POST",
      headers: serviceHeaders(serviceToken),
      body: JSON.stringify({ organizationId }),
    });
    expect(res.status).toBe(201);
    expect(structure.backfillFnbCommercialOutlets).toHaveBeenCalledWith(organizationId);
  });

  it("accepts retail-style outlets/upsert with dual headers", async () => {
    const res = await fetch(baseUrl("/v1/internal/structure/outlets/upsert"), {
      method: "POST",
      headers: serviceHeaders(serviceToken),
      body: JSON.stringify({
        organizationId,
        satelliteKey: "industry_retail",
        code: "R1",
        name: "Retail One",
      }),
    });
    expect(res.status).toBe(201);
    expect(structure.upsertOutletFromSatellite).toHaveBeenCalled();
  });

  it("rejects wrong service token", async () => {
    const res = await fetch(baseUrl("/v1/internal/structure/outlets/upsert"), {
      method: "POST",
      headers: serviceHeaders("wrong"),
      body: JSON.stringify({
        organizationId,
        satelliteKey: "industry_fnb_pos",
        code: "NAFTANI",
        name: "Café",
      }),
    });
    expect(res.status).toBe(401);
  });
});