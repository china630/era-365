import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { RequestMethod } from "@nestjs/common/enums/request-method.enum";
import { DiscoveryService, MetadataScanner } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { AppModule } from "../../app.module";
import {
  discoverHttpRoutes,
  httpMethodName,
  internalPathsMissingAuth,
  serviceRoutesRequiringAuth,
} from "./service-auth-route-discovery";
import type { ServiceAuthPolicy } from "./service-auth-policy";
import { resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import * as managedSecretsStore from "@era/satellite-kit/secrets/store";
import * as serviceAuthValidate from "./service-auth-validate";

describe("Service auth route discovery (AppModule)", () => {
  let app: INestApplication;
  let discovery: DiscoveryService;
  let scanner: MetadataScanner;

  const financeToken = "discovery-finance-cp-token";
  const satelliteToken = "discovery-satellite-event-token";
  const internalToken = "discovery-orch-internal-token";
  const orgId = "00000000-0000-4000-8000-000000000001";

  beforeAll(async () => {
    jest
      .spyOn(managedSecretsStore, "ensureManagedSecretsFresh")
      .mockResolvedValue(undefined);
    resetManagedSecretsForTests();
    process.env.NODE_ENV = "test";
    process.env.CONTROL_PLANE_SERVICE_TOKEN = financeToken;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = satelliteToken;
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = internalToken;
    process.env.ERA_JWT_SECRET = "discovery-jwt-secret-local-only";

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    discovery = app.get(DiscoveryService);
    scanner = app.get(MetadataScanner);
    await app.init();
    await app.listen(0);
    // App boot may hydrate managed secrets from Postgres; tests use fixed distinct tokens.
    resetManagedSecretsForTests();
    process.env.CONTROL_PLANE_SERVICE_TOKEN = financeToken;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = satelliteToken;
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = internalToken;
  }, 180_000);

  afterAll(async () => {
    delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    await app?.close();
  });

  function baseUrl(path: string): string {
    const addr = app.getHttpServer().address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}${path}`;
  }

  function samplePath(path: string): string {
    return path
      .replace(/:key\b/g, "site.contact_email")
      .replace(/:orgNo\b/g, "104221")
      .replace(/:id\b/g, orgId)
      .replace(/:channelId\b/g, orgId)
      .replace(/:ownerUserId\b/g, orgId)
      .replace(/:employmentId\b/g, orgId)
      .replace(/:code\b/g, "demo");
  }

  function primaryToken(policy: ServiceAuthPolicy, path: string): string {
    if (
      path.includes("/internal/v1/quota") ||
      path.includes("/internal/v1/referrals") ||
      path.includes("/internal/v1/network-documents")
    ) {
      return financeToken;
    }
    switch (policy) {
      case "satelliteEventOnly":
      case "siteConfigInternalRead":
        return satelliteToken;
      case "licensingSeatCheck":
      case "orchestratorInternalOrControlPlane":
        return internalToken;
      case "financeControlPlane":
      case "financeControlPlaneHeader":
        return financeToken;
      default:
        return satelliteToken;
    }
  }

  function headersForToken(
    token: string,
    policy?: ServiceAuthPolicy,
  ): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    if (policy === "financeControlPlaneHeader") {
      h["x-control-plane-service-token"] = token;
    }
    if (
      policy === "controlPlaneOrSatellite" ||
      policy === "satelliteEventOnly" ||
      policy === "siteConfigInternalRead"
    ) {
      h["x-service-token"] = token;
    }
    return h;
  }

  function isServiceAuthRejection(status: number, body: string): boolean {
    if (status === 403) return true;
    if (status !== 401) return false;
    return /service token|internal service token|Bearer token required|User access tokens|not configured|not accepted on this route/i.test(
      body,
    );
  }

  async function requestRoute(
    path: string,
    method: RequestMethod,
    headers?: Record<string, string>,
  ): Promise<Response> {
    const methodName = httpMethodName(method);
    const url = baseUrl(samplePath(path));
    const init: RequestInit = { method: methodName, headers: headers ?? {} };
    if (methodName === "POST" || methodName === "PUT" || methodName === "PATCH") {
      init.body = JSON.stringify({
        organizationId: orgId,
        kind: "employee",
        satelliteKey: "industry_hotel_pms",
        billableStationCount: 0,
        roomCount: 0,
        bedCount: 0,
        organizationCreatedAt: new Date().toISOString(),
        name: "x",
        taxId: "1234567890",
        apiKey: "test",
      });
    }
    if (methodName === "GET" && path.includes("registry-ops-codes")) {
      return fetch(`${url}?organizationId=${orgId}`, init);
    }
    if (methodName === "GET" && path.includes("?")) {
      return fetch(url, init);
    }
    if (methodName === "GET" && path.includes("organizationId")) {
      return fetch(`${url}?organizationId=${orgId}`, init);
    }
    return fetch(url, init);
  }

  it("has no internal S2S paths without @ServiceAuth, @ServiceAuthExempt, or @ServiceAuthException", () => {
    const routes = discoverHttpRoutes(discovery, scanner);
    expect(internalPathsMissingAuth(routes)).toEqual([]);
  });

  it("covers every @ServiceAuth route with HTTP auth matrix", async () => {
    const routes = serviceRoutesRequiringAuth(discoverHttpRoutes(discovery, scanner));
    expect(routes.length).toBeGreaterThan(15);

    for (const route of routes) {
      if (!route.policy) continue;
      const valid = primaryToken(route.policy, route.path);
      const ok = await requestRoute(
        route.path,
        route.httpMethod,
        headersForToken(valid, route.policy),
      );
      const okBody = await ok.text();
      if (isServiceAuthRejection(ok.status, okBody)) {
        throw new Error(
          `Expected service auth pass for ${httpMethodName(route.httpMethod)} ${route.path} (${route.policy}) got ${ok.status}: ${okBody.slice(0, 200)}`,
        );
      }

      const missing = await requestRoute(route.path, route.httpMethod);
      const missingBody = await missing.text();
      expect(isServiceAuthRejection(missing.status, missingBody)).toBe(true);

      const wrong = await requestRoute(
        route.path,
        route.httpMethod,
        headersForToken("totally-wrong-token-value", route.policy),
      );
      const wrongBody = await wrong.text();
      expect(isServiceAuthRejection(wrong.status, wrongBody)).toBe(true);

      const outOfPolicy =
        route.policy === "satelliteEventOnly"
          ? financeToken
          : route.policy === "financeControlPlane" ||
              route.policy === "financeControlPlaneHeader"
            ? satelliteToken
            : "wrong-policy-token";
      if (outOfPolicy !== valid) {
        const badPolicy = await requestRoute(
          route.path,
          route.httpMethod,
          headersForToken(outOfPolicy, route.policy),
        );
        const badPolicyBody = await badPolicy.text();
        expect(isServiceAuthRejection(badPolicy.status, badPolicyBody)).toBe(true);
      }
    }
  }, 120_000);

  it("rejects valid user JWT on service-only quota route", async () => {
    const jwt = app.get(JwtService);
    const userJwt = await jwt.signAsync({
      sub: "00000000-0000-4000-8000-000000000099",
      email: "owner@example.com",
      organizationId: orgId,
      role: "OWNER",
      roles: ["OWNER"],
      isOwner: true,
    });
    const res = await fetch(baseUrl("/internal/v1/quota/assert"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ organizationId: orgId, kind: "employee" }),
    });
    expect([401, 403]).toContain(res.status);
  });

  it("rejects service token on user JWT route", async () => {
    const res = await fetch(baseUrl("/v1/structure/outlets"), {
      method: "GET",
      headers: { Authorization: `Bearer ${financeToken}` },
    });
    expect(res.status).toBe(401);
  });

  it("rejects anonymous on user JWT route", async () => {
    const res = await fetch(baseUrl("/v1/structure/outlets"), { method: "GET" });
    expect(res.status).toBe(401);
  });

  it("fails closed when server tokens are unset", async () => {
    const prev = {
      cp: process.env.CONTROL_PLANE_SERVICE_TOKEN,
      sat: process.env.SATELLITE_EVENT_SERVICE_TOKEN,
      internal: process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN,
    };
    delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;

    const res = await fetch(baseUrl("/internal/v1/quota/assert"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: orgId, kind: "employee" }),
    });
    expect([401, 403]).toContain(res.status);

    process.env.CONTROL_PLANE_SERVICE_TOKEN = prev.cp;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = prev.sat;
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = prev.internal;
  });

  it("calls validateServiceAuthPolicy for quota (regression: spy must stay wired)", async () => {
    const spy = jest.spyOn(serviceAuthValidate, "validateServiceAuthPolicy");
    const res = await fetch(baseUrl("/internal/v1/quota/assert"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${financeToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ organizationId: orgId, kind: "employee" }),
    });
    expect(spy).toHaveBeenCalled();
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
    spy.mockRestore();
  });
});