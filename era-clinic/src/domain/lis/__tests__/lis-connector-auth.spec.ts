const prismaMock = {
  $queryRaw: jest.fn(),
  lisConnector: {
    findFirst: jest.fn(() => {
      throw new Error("tenant-scoped lisConnector.findFirst must not be used for agent token lookup");
    }),
  },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  authenticateLisConnector,
  LisConnectorAuthError,
} from "@/domain/lis/lis-connector-auth.service";
import { sha256Hex } from "@/domain/lis/lis-crypto";

const ORG_ENV_KEYS = [
  "ERA_SATELLITE_ORGANIZATION_ID",
  "ERA_BANK_ORGANIZATION_ID",
  "ORGANIZATION_ID",
] as const;

const TOKEN = "lisc_unit_test_connector_token"; // secrets-scan:allow (unit-test fixture, not a real token)

function activeRow(organizationId = "org-nafta") {
  return {
    id: "conn-1",
    organizationId,
    tokenHash: sha256Hex(TOKEN),
    hmacRequired: false,
    status: "ACTIVE" as const,
    statusReason: null,
  };
}

describe("authenticateLisConnector (unbound process org)", () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    jest.clearAllMocks();
    for (const key of ORG_ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ORG_ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it("authenticates a valid token and returns the connector organizationId when the process bind is cleared", async () => {
    prismaMock.$queryRaw.mockResolvedValue([activeRow("org-nafta")]);

    const auth = await authenticateLisConnector(
      `Bearer ${TOKEN}`,
      "{}",
      undefined,
      String(Date.now()),
    );

    expect(auth).toEqual({
      id: "conn-1",
      organizationId: "org-nafta",
      status: "ACTIVE",
      hmacRequired: false,
      rawToken: TOKEN,
    });
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prismaMock.lisConnector.findFirst).not.toHaveBeenCalled();
  });

  it("returns 401-style REVOKED for a revoked connector without a tenant-scoped find", async () => {
    prismaMock.$queryRaw.mockResolvedValue([
      { ...activeRow(), status: "REVOKED", statusReason: "rotated" },
    ]);

    await expect(
      authenticateLisConnector(`Bearer ${TOKEN}`, "{}", undefined, String(Date.now())),
    ).rejects.toMatchObject({
      name: "Error",
      code: "REVOKED",
      status: "REVOKED",
      statusReason: "rotated",
    } satisfies Partial<LisConnectorAuthError>);
    expect(prismaMock.lisConnector.findFirst).not.toHaveBeenCalled();
  });

  it("rejects an unknown token", async () => {
    prismaMock.$queryRaw.mockResolvedValue([]);

    await expect(
      authenticateLisConnector(`Bearer ${TOKEN}`, "{}", undefined, String(Date.now())),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "Invalid connector token" });
  });
});
