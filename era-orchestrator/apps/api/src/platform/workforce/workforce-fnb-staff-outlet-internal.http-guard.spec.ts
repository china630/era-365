import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { randomUUID } from "node:crypto";
import { AuthService } from "../../auth/auth.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { ServiceAuthGuard } from "../../common/guards/service-auth.guard";
import { WorkforceFnbStaffOutletInternalController } from "./workforce-fnb-staff-outlet-internal.controller";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

describe("WorkforceFnbStaffOutletInternalController (HTTP + global JwtAuthGuard)", () => {
  let app: INestApplication;
  const serviceToken = "orch-fnb-internal-http-guard-token";
  const organizationId = randomUUID();

  const outlets = {
    listRegistryOpsCodes: jest.fn().mockResolvedValue(["NAFTANI"]),
    replaceForEmployment: jest.fn().mockResolvedValue({ revision: 1 }),
    backfillFromFnbExport: jest.fn().mockResolvedValue({ imported: 0, skipped: [] }),
  };

  beforeAll(async () => {
    resetManagedSecretsForTests();
    process.env.NODE_ENV = "test";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = serviceToken;
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      controllers: [WorkforceFnbStaffOutletInternalController],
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
        { provide: WorkforceFnbStaffOutletService, useValue: outlets },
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

  it("returns 401 for missing bearer (service-token check, not user session)", async () => {
    const res = await fetch(
      `${baseUrl("/v1/internal/workforce/fnb/registry-ops-codes")}?organizationId=${organizationId}`,
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toMatch(/internal service token/i);
  });

  it("does not treat a service bearer as a user JWT (no Invalid or expired token)", async () => {
    const res = await fetch(
      `${baseUrl("/v1/internal/workforce/fnb/registry-ops-codes")}?organizationId=${organizationId}`,
      { headers: serviceHeaders(serviceToken) },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { codes?: string[] };
    expect(body.codes).toEqual(["NAFTANI"]);
    expect(outlets.listRegistryOpsCodes).toHaveBeenCalledWith(organizationId);
  });

  it("rejects wrong service token", async () => {
    const res = await fetch(
      `${baseUrl("/v1/internal/workforce/fnb/registry-ops-codes")}?organizationId=${organizationId}`,
      { headers: serviceHeaders("wrong-token") },
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toMatch(/internal service token/i);
  });

  it("accepts F&B replace path with dual headers (Bearer + x-service-token)", async () => {
    const employmentId = randomUUID();
    const res = await fetch(
      baseUrl("/v1/internal/workforce/fnb/staff-outlet-access/replace"),
      {
        method: "POST",
        headers: serviceHeaders(serviceToken),
        body: JSON.stringify({
          organizationId,
          employmentId,
          outletCodes: ["NAFTANI"],
          elevated: true,
        }),
      },
    );
    expect(res.status).toBe(201);
    expect(outlets.replaceForEmployment).toHaveBeenCalled();
  });

  it("accepts F&B backfill path with service token", async () => {
    const res = await fetch(
      baseUrl("/v1/internal/workforce/fnb/staff-outlet-access/backfill"),
      {
        method: "POST",
        headers: serviceHeaders(serviceToken),
        body: JSON.stringify({
          organizationId,
          rows: [],
        }),
      },
    );
    expect(res.status).toBe(201);
    expect(outlets.backfillFromFnbExport).toHaveBeenCalledWith(organizationId, []);
  });
});