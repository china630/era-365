import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { randomUUID } from "node:crypto";
import { ConfigModule } from "@nestjs/config";
import { AuthService } from "../../auth/auth.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { ServiceAuthGuard } from "../../common/guards/service-auth.guard";
import { resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { LicensingSeatsController } from "./licensing-seats.controller";
import { WorkforceSeatService } from "./workforce-seat.service";

describe("LicensingSeatsController (HTTP + global guards)", () => {
  let app: INestApplication;
  const internalToken = "licensing-orch-internal-token";
  const organizationId = randomUUID();

  beforeAll(async () => {
    resetManagedSecretsForTests();
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = internalToken;
    process.env.NODE_ENV = "test";
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      controllers: [LicensingSeatsController],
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
              .mockRejectedValue(new Error("not a user JWT")),
          },
        },
        {
          provide: WorkforceSeatService,
          useValue: {
            checkSeatPolicy: jest.fn().mockResolvedValue({ allowed: true }),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
  });

  afterAll(async () => {
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    await app?.close();
  });

  function url(): string {
    const addr = app.getHttpServer().address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}/internal/v1/licensing/seats/check`;
  }

  it("returns 401 without bearer", async () => {
    const res = await fetch(url(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId }),
    });
    expect(res.status).toBe(401);
  });

  it("accepts ORCHESTRATOR_INTERNAL bearer (hotel licensing client)", async () => {
    const res = await fetch(url(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${internalToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ organizationId, globalPersonId: randomUUID() }),
    });
    expect([200, 201]).toContain(res.status);
  });
});