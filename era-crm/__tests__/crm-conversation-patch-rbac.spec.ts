import express from "express";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { assertApiRouteGrant, assertPermission, PermissionDeniedError } from "@/lib/auth/require";

const findFirst = jest.fn();
const update = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    conversation: {
      findFirst: (...args: unknown[]) => findFirst(...args),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

jest.mock("@/lib/integrations/conversation-scope", () => ({
  assertConversationInStaffScope: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/ai/crm-memory-episode", () => ({
  writeConversationClosedEpisode: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@era/satellite-kit", () => {
  class IndustryModuleInactiveError extends Error {}
  return {
    IndustryModuleInactiveError,
    describeStaffCredentialRouteError: jest.fn(() => null),
    requireSatelliteModule: jest.fn(async () => undefined),
    readSatelliteStaffSession: jest.fn(async () => null),
    runWithSatelliteTenant: jest.fn(async (_ctx: unknown, fn: () => Promise<unknown>) => fn()),
  };
});

const getSatelliteSession = jest.fn();

jest.mock("@/lib/api-utils", () => {
  const actual = jest.requireActual<typeof import("@/lib/api-utils")>("@/lib/api-utils");
  return {
    ...actual,
    getSatelliteSession: (...args: unknown[]) => getSatelliteSession(...args),
  };
});

import { registerIntegrationsRoutes } from "../nest/integrations-routes";

function staffSession(permissions: string[]) {
  return {
    sub: "user-a",
    login: "staff",
    role: "SALES_AGENT",
    organizationId: "org-1",
    permissions,
    isOwner: false,
  };
}

async function patchClose(permissions: string[]) {
  getSatelliteSession.mockResolvedValue(staffSession(permissions));
  const app = express();
  app.use(express.json());
  registerIntegrationsRoutes(app);

  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/conversations/conv-1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CLOSED" }),
    });
    const body = (await res.json()) as { error?: string };
    return { status: res.status, body };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

describe("PATCH /api/conversations/:id close RBAC", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    findFirst.mockResolvedValue({
      id: "conv-1",
      organizationId: "org-1",
      leadId: "lead-1",
      assigneeId: null,
      status: "OPEN",
    });
    update.mockResolvedValue({
      id: "conv-1",
      organizationId: "org-1",
      status: "CLOSED",
    });
  });

  it("catalog any-of allows read-only on PATCH; handler requires CONVERSATIONS_WRITE", () => {
    const readOnly = staffSession([PERMISSIONS.CONVERSATIONS_READ]);
    expect(() =>
      assertApiRouteGrant(readOnly, "/api/conversations/conv-1", "PATCH"),
    ).not.toThrow();
    expect(() => assertPermission(readOnly, PERMISSIONS.CONVERSATIONS_WRITE)).toThrow(
      PermissionDeniedError,
    );
  });

  it("returns 403 when staff has CONVERSATIONS_READ only", async () => {
    const result = await patchClose([PERMISSIONS.CONVERSATIONS_READ]);
    expect(result.status).toBe(403);
    expect(findFirst).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("closes conversation when staff has CONVERSATIONS_WRITE", async () => {
    const result = await patchClose([PERMISSIONS.CONVERSATIONS_WRITE]);
    expect(result.status).toBe(200);
    expect(findFirst).toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "conv-1" },
        data: { status: "CLOSED" },
      }),
    );
  });
});