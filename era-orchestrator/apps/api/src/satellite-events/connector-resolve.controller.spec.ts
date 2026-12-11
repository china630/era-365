import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import { ThrottlerGuard } from "@nestjs/throttler";
import {
  THROTTLER_LIMIT,
  THROTTLER_TTL,
} from "@nestjs/throttler/dist/throttler.constants";
import { ConnectorResolveController } from "./connector-resolve.controller";
import { SATELLITE_KEY_CLINIC, SATELLITE_KEY_FNB } from "./satellite-endpoint-registry.service";

describe("ConnectorResolveController", () => {
  function make(
    overrides: {
      findByPublicNumber?: (n: number) => Promise<{ id: string; publicOrgNumber: number; name: string } | null>;
      findEntitlement?: (orgId: string, key: string) => Promise<{ suspendedAt: Date | null } | null>;
      resolveLaunchBaseUrl?: (
        orgId: string,
        key: string,
      ) => Promise<{ baseUrl: string; source: string; satelliteKey: string } | null>;
    } = {},
  ) {
    const profiles = {
      findByPublicNumber:
        overrides.findByPublicNumber ??
        (async (n: number) =>
          n === 178209
            ? { id: "org-1", publicOrgNumber: 178209, name: "Demo" }
            : null),
    };
    const registry = {
      findOrganizationSatelliteEntitlement:
        overrides.findEntitlement ??
        (async () => ({ suspendedAt: null })),
      resolveLaunchBaseUrl:
        overrides.resolveLaunchBaseUrl ??
        (async (_orgId: string, key: string) => {
          expect(key).toBe(SATELLITE_KEY_CLINIC);
          return {
            baseUrl: "https://clinic.example.test",
            source: "registry",
            satelliteKey: key,
          };
        }),
    };
    return new ConnectorResolveController(profiles as any, registry as any);
  }

  const req = { ip: "127.0.0.1", headers: {} } as any;

  it("returns only baseUrl for known orgCode (no bearer)", async () => {
    const c = make();
    await expect(c.resolve("178209", req)).resolves.toEqual({
      baseUrl: "https://clinic.example.test",
    });
  });

  it("404 for unknown org", async () => {
    const c = make();
    await expect(c.resolve("000001", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("404 for bad orgCode", async () => {
    const c = make();
    await expect(c.resolve("abc", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("403 when clinic satellite suspended", async () => {
    const c = make({
      findEntitlement: async () => ({ suspendedAt: new Date() }),
    });
    await expect(c.resolve("178209", req)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("404 when launch URL missing", async () => {
    const c = make({
      resolveLaunchBaseUrl: async () => null,
    });
    await expect(c.resolve("178209", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("resolves product=fnb to the F&B satellite and keeps the clinic default", async () => {
    const seen: string[] = [];
    const c = make({
      resolveLaunchBaseUrl: async (_orgId: string, key: string) => {
        seen.push(key);
        return {
          baseUrl: key === SATELLITE_KEY_FNB ? "https://fnb.example.test" : "https://clinic.example.test",
          source: "registry",
          satelliteKey: key,
        };
      },
    });
    await expect(c.resolve("178209", req)).resolves.toEqual({
      baseUrl: "https://clinic.example.test",
    });
    await expect(c.resolve("178209", req, "fnb")).resolves.toEqual({
      baseUrl: "https://fnb.example.test",
    });
    await expect(c.resolve("178209", req, "nope")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(seen).toEqual([SATELLITE_KEY_CLINIC, SATELLITE_KEY_FNB]);
  });

  it("applies hard class-level throttle (30 / 60s) for resolve enumeration guard", () => {
    const limit = Reflect.getMetadata(
      `${THROTTLER_LIMIT}default`,
      ConnectorResolveController,
    );
    const ttl = Reflect.getMetadata(
      `${THROTTLER_TTL}default`,
      ConnectorResolveController,
    );
    expect(limit).toBe(30);
    expect(ttl).toBe(60_000);
  });

  it("mounts ThrottlerGuard on the controller (not a global APP_GUARD)", () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      ConnectorResolveController,
    ) as unknown[];
    expect(guards).toContain(ThrottlerGuard);
  });

  it("returns 429 on the 31st call for one IP+orgCode, and isolates other codes and IPs", async () => {
    const hits = new Map<string, number>();
    const storage = {
      async increment(key: string, ttl: number, limit: number) {
        const totalHits = (hits.get(key) ?? 0) + 1;
        hits.set(key, totalHits);
        return {
          totalHits,
          timeToExpire: ttl,
          isBlocked: totalHits > limit,
          timeToBlockExpire: ttl,
        };
      },
    };
    const guard = new ThrottlerGuard(
      { throttlers: [{ name: "default", ttl: 60_000, limit: 600 }] },
      storage,
      new Reflector(),
    );
    await guard.onModuleInit();
    const headers: string[] = [];
    const res = { header: (k: string) => headers.push(k) };
    const context = (ip: string, orgCode: string) =>
      ({
        getClass: () => ConnectorResolveController,
        getHandler: () => ConnectorResolveController.prototype.resolve,
        getType: () => "http",
        getArgs: () => [],
        getArgByIndex: () => undefined,
        switchToHttp: () => ({
          getRequest: () => ({ ip, headers: {}, query: { orgCode } }),
          getResponse: () => res,
        }),
      }) as never;

    for (let i = 0; i < 30; i++) {
      await expect(guard.canActivate(context("203.0.113.10", "111111"))).resolves.toBe(
        true,
      );
    }
    await expect(guard.canActivate(context("203.0.113.10", "111111"))).rejects.toMatchObject({
      status: 429,
    });
    await expect(guard.canActivate(context("203.0.113.10", "222222"))).resolves.toBe(true);
    await expect(guard.canActivate(context("203.0.113.11", "111111"))).resolves.toBe(true);
  });
});
