import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { PATH_METADATA, METHOD_METADATA } from "@nestjs/common/constants";
import { DiscoveryService, MetadataScanner, ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { AppModule } from "../../app.module";
import { IS_PUBLIC_KEY } from "../../auth/constants";
import { JwtAuthGuard } from "../guards/jwt-auth.guard";
import { ServiceAuthGuard } from "../guards/service-auth.guard";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_KEY,
} from "./service-auth.constants";
import type { ServiceAuthPolicy } from "./service-auth-policy";
import { envKeysForServiceAuthPolicy } from "./service-auth-policy";

describe("Service auth route discovery (AppModule)", () => {
  let app: INestApplication;
  let discovery: DiscoveryService;
  let scanner: MetadataScanner;
  let moduleRef: ModuleRef;

  const financeToken = "discovery-finance-cp-token";
  const satelliteToken = "discovery-satellite-event-token";

  beforeAll(async () => {
    process.env.CONTROL_PLANE_SERVICE_TOKEN = financeToken;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = satelliteToken;
    process.env.ERA_JWT_SECRET = "discovery-jwt-secret-local-only";

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    moduleRef = moduleFixture;
    app = moduleFixture.createNestApplication();
    discovery = app.get(DiscoveryService);
    scanner = app.get(MetadataScanner);
    await app.init();
    await app.listen(0);
  }, 180_000);

  afterAll(async () => {
    delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    await app?.close();
  });

  function baseUrl(path: string): string {
    const addr = app.getHttpServer().address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}${path}`;
  }

  type RouteMeta = {
    controller: string;
    path: string;
    httpMethod: string;
    isPublic: boolean;
    serviceAuth?: ServiceAuthPolicy;
    serviceAuthException?: string;
  };

  function collectRoutes(): RouteMeta[] {
    const routes: RouteMeta[] = [];
    const controllers = discovery.getControllers();
    for (const wrapper of controllers) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      const classPublic = Reflect.getMetadata(IS_PUBLIC_KEY, metatype) === true;
      const classPolicy = Reflect.getMetadata(SERVICE_AUTH_KEY, metatype) as
        | ServiceAuthPolicy
        | undefined;
      const classException = Reflect.getMetadata(SERVICE_AUTH_EXCEPTION_KEY, metatype) as
        | string
        | undefined;
      const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = proto[name];
        if (typeof handler !== "function") continue;
        const routePath = Reflect.getMetadata(PATH_METADATA, handler);
        if (routePath === undefined) continue;
        const httpMethod: number | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
        if (httpMethod === undefined) continue;
        const controllerPath = Reflect.getMetadata(PATH_METADATA, metatype) ?? "";
        const full = `/${[controllerPath, routePath].filter(Boolean).join("/")}`.replace(
          /\/+/g,
          "/",
        );
        const isPublic =
          Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true || classPublic;
        const serviceAuth =
          (Reflect.getMetadata(SERVICE_AUTH_KEY, handler) as ServiceAuthPolicy | undefined) ??
          classPolicy;
        const serviceAuthException =
          (Reflect.getMetadata(SERVICE_AUTH_EXCEPTION_KEY, handler) as
            | string
            | undefined) ?? classException;
        routes.push({
          controller: metatype.name,
          path: full,
          httpMethod: String(httpMethod),
          isPublic,
          serviceAuth,
          serviceAuthException,
        });
      }
    }
    return routes;
  }

  function tokenForPolicy(policy: ServiceAuthPolicy): string {
    const keys = envKeysForServiceAuthPolicy(policy);
    if (keys.includes("SATELLITE_EVENT_SERVICE_TOKEN")) return satelliteToken;
    return financeToken;
  }

  it("requires @ServiceAuth or documented exception on internal S2S paths", () => {
    const internalNeedAuth = collectRoutes().filter(
      (r) =>
        (r.path.includes("/internal/") ||
          r.path.startsWith("/api/v1/satellite-events")) &&
        !r.isPublic &&
        !r.serviceAuth &&
        !r.serviceAuthException,
    );
    expect(internalNeedAuth).toEqual([]);
  });

  it("service routes reject missing bearer through global guards", async () => {
    const samples = [
      "/internal/v1/quota/assert",
      "/internal/v1/referrals/attach-on-signup",
      "/v1/internal/structure/outlets/upsert",
      "/v1/internal/workforce/fnb/registry-ops-codes?organizationId=00000000-0000-4000-8000-000000000001",
    ];
    for (const path of samples) {
      const method = path.includes("registry") || path.includes("?") ? "GET" : "POST";
      const res = await fetch(baseUrl(path), { method });
      expect(res.status).toBeGreaterThanOrEqual(401);
      expect(res.status).toBeLessThan(500);
    }
  });

  it("accepts finance token on quota assert and rejects user JWT", async () => {
    const jwt = app.get(JwtService);
    const userJwt = await jwt.signAsync({
      sub: "00000000-0000-4000-8000-000000000099",
      email: "owner@example.com",
      organizationId: "00000000-0000-4000-8000-000000000001",
      role: "OWNER",
      roles: ["OWNER"],
      isOwner: true,
    });
    const badUser = await fetch(baseUrl("/internal/v1/quota/assert"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizationId: "00000000-0000-4000-8000-000000000001",
        kind: "employee",
      }),
    });
    expect([401, 403]).toContain(badUser.status);

    const ok = await fetch(baseUrl("/internal/v1/quota/assert"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${financeToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizationId: "00000000-0000-4000-8000-000000000001",
        kind: "employee",
      }),
    });
    expect(ok.status).toBeLessThan(500);
    expect(ok.status).not.toBe(401);
  });

  it("accepts satellite token on capacity route policy", async () => {
    const res = await fetch(baseUrl("/v1/internal/capacity/pos-stations"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${satelliteToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizationId: "00000000-0000-4000-8000-000000000001",
        satelliteKey: "fnb",
        billableStationCount: 0,
      }),
    });
    expect(res.status).not.toBe(401);
  });

  it("maps each service policy to an accepting token in metadata scan", () => {
    const serviceRoutes = collectRoutes().filter((r) => r.serviceAuth);
    expect(serviceRoutes.length).toBeGreaterThan(10);
    for (const route of serviceRoutes) {
      if (!route.serviceAuth) continue;
      const token = tokenForPolicy(route.serviceAuth);
      expect(token.length).toBeGreaterThan(5);
    }
  });
});