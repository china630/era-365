import { UnauthorizedException } from "@nestjs/common";
import {
  replaceManagedSecretsSnapshot,
  resetManagedSecretsForTests,
} from "@era/satellite-kit/secrets";
import {
  assertInternalServiceToken,
  assertMatchingServiceToken,
} from "./internal-service-token.util";

function publish(entries: Record<string, string>) {
  const node = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  replaceManagedSecretsSnapshot(
    new Map(
      Object.entries(entries).map(([name, value]) => [
        name as "ERA_JWT_SECRET",
        { value, previous: null, previousValidUntilMs: null, rotatedAt: null },
      ]),
    ),
  );
  if (node === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = node;
}

describe("assertInternalServiceToken", () => {
  const prev = {
    named: process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN,
    cp: process.env.CONTROL_PLANE_SERVICE_TOKEN,
    nodeEnv: process.env.NODE_ENV,
  };

  afterEach(() => {
    resetManagedSecretsForTests();
    restore("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", prev.named);
    restore("CONTROL_PLANE_SERVICE_TOKEN", prev.cp);
    if (prev.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev.nodeEnv;
  });

  function restore(key: string, value: string | undefined) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  it("accepts CONTROL_PLANE_SERVICE_TOKEN when the named env is unset (prod)", () => {
    process.env.NODE_ENV = "production";
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    process.env.CONTROL_PLANE_SERVICE_TOKEN = "cp-token";
    publish({ CONTROL_PLANE_SERVICE_TOKEN: "cp-token" });
    expect(() =>
      assertInternalServiceToken("Bearer cp-token"),
    ).not.toThrow();
  });

  it("rejects a mismatched token in production", () => {
    process.env.NODE_ENV = "production";
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    process.env.CONTROL_PLANE_SERVICE_TOKEN = "cp-token";
    publish({ CONTROL_PLANE_SERVICE_TOKEN: "cp-token" });
    expect(() => assertInternalServiceToken("Bearer other")).toThrow(
      UnauthorizedException,
    );
  });
});

describe("assertMatchingServiceToken", () => {
  const prev = {
    named: process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN,
    cp: process.env.CONTROL_PLANE_SERVICE_TOKEN,
    sat: process.env.SATELLITE_EVENT_SERVICE_TOKEN,
    nodeEnv: process.env.NODE_ENV,
  };

  afterEach(() => {
    resetManagedSecretsForTests();
    restore("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", prev.named);
    restore("CONTROL_PLANE_SERVICE_TOKEN", prev.cp);
    restore("SATELLITE_EVENT_SERVICE_TOKEN", prev.sat);
    if (prev.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev.nodeEnv;
  });

  function restore(key: string, value: string | undefined) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  it("accepts SATELLITE_EVENT_SERVICE_TOKEN when INTERNAL differs (prod)", () => {
    process.env.NODE_ENV = "production";
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = "internal-token";
    process.env.CONTROL_PLANE_SERVICE_TOKEN = "cp-token";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "sat-token";
    publish({
      ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: "internal-token",
      CONTROL_PLANE_SERVICE_TOKEN: "cp-token",
      SATELLITE_EVENT_SERVICE_TOKEN: "sat-token",
    });
    expect(() =>
      assertMatchingServiceToken("Bearer sat-token"),
    ).not.toThrow();
  });

  it("rejects when no service token is configured (non-production)", () => {
    process.env.NODE_ENV = "test";
    delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    resetManagedSecretsForTests();
    expect(() => assertMatchingServiceToken("Bearer x")).toThrow(
      UnauthorizedException,
    );
  });

  it("rejects a token that matches none of the configured secrets", () => {
    process.env.NODE_ENV = "production";
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = "internal-token";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "sat-token";
    publish({
      ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: "internal-token",
      SATELLITE_EVENT_SERVICE_TOKEN: "sat-token",
    });
    expect(() => assertMatchingServiceToken("Bearer other")).toThrow(
      UnauthorizedException,
    );
  });
});
