jest.mock("@/lib/prisma", () => ({
  prisma: {
    integrationConnection: { findMany: jest.fn(), update: jest.fn() },
    task: { findMany: jest.fn() },
  },
}));

import { CONNECTION_LAST_ERROR } from "@/lib/integrations/connection-last-error";
import { gcalUpsertEvent } from "@era/integrations-kit";
import { prisma } from "@/lib/prisma";
import { syncOpenTasksToCalendars } from "@/lib/integrations/calendar-sync.service";

jest.mock("@/lib/integrations/connections.service", () => ({
  resolveSecrets: jest.fn(() => ({ accessToken: "token" })),
}));

jest.mock("@era/integrations-kit", () => ({
  createHttpClient: jest.fn(() => ({})),
  gcalUpsertEvent: jest.fn(),
  ms365UpsertEvent: jest.fn(),
}));

const CONN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORG_ID = "11111111-1111-4111-8111-111111111111";

const connectionRow = {
  id: CONN_ID,
  organizationId: ORG_ID,
  providerKey: "gcal",
  enabled: true,
  configJson: "{}",
  routingJson: "{}",
  secretsEnc: "v1:aa:bb:cc",
};

function task(id: string) {
  return {
    id,
    organizationId: ORG_ID,
    dueAt: new Date("2026-01-15T10:00:00.000Z"),
    title: `Task ${id}`,
    leadId: null,
    doneAt: null,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  (prisma.integrationConnection.findMany as jest.Mock).mockResolvedValue([connectionRow]);
  (prisma.integrationConnection.update as jest.Mock).mockResolvedValue({});
});

describe("syncOpenTasksToCalendars", () => {
  it("keeps ERROR when every task upsert fails", async () => {
    (prisma.task.findMany as jest.Mock).mockResolvedValue([task("t1")]);
    (gcalUpsertEvent as jest.Mock).mockRejectedValue(new Error("401"));

    const n = await syncOpenTasksToCalendars();
    expect(n).toBe(0);
    expect(prisma.integrationConnection.update).toHaveBeenCalledTimes(1);
    expect(prisma.integrationConnection.update).toHaveBeenCalledWith({
      where: { id: CONN_ID },
      data: expect.objectContaining({
        status: "ERROR",
        lastError: CONNECTION_LAST_ERROR.CALENDAR_SYNC_FAILED,
        routingJson: "{}",
      }),
    });
  });

  it("keeps ERROR on partial failure but persists routing for succeeded tasks", async () => {
    (prisma.task.findMany as jest.Mock).mockResolvedValue([task("t1"), task("t2")]);
    (gcalUpsertEvent as jest.Mock)
      .mockResolvedValueOnce({ externalId: "evt-1" })
      .mockRejectedValueOnce(new Error("401"));

    const n = await syncOpenTasksToCalendars();
    expect(n).toBe(1);
    const { data: body } = (prisma.integrationConnection.update as jest.Mock).mock
      .calls[0][0] as { data: Record<string, string> };
    expect(body.status).toBe("ERROR");
    expect(body.lastError).toBe(CONNECTION_LAST_ERROR.CALENDAR_SYNC_FAILED);
    expect(JSON.parse(body.routingJson)).toEqual({ "task:t1": "evt-1" });
  });

  it("clears ERROR after a later tick with no task failures", async () => {
    (prisma.task.findMany as jest.Mock).mockResolvedValue([task("t1")]);
    (gcalUpsertEvent as jest.Mock).mockRejectedValueOnce(new Error("401"));
    await syncOpenTasksToCalendars();

    (gcalUpsertEvent as jest.Mock).mockResolvedValueOnce({ externalId: "evt-1" });
    const n = await syncOpenTasksToCalendars();
    expect(n).toBe(1);
    expect(prisma.integrationConnection.update).toHaveBeenLastCalledWith({
      where: { id: CONN_ID },
      data: expect.objectContaining({
        status: "ACTIVE",
        lastError: null,
        routingJson: JSON.stringify({ "task:t1": "evt-1" }),
      }),
    });
  });

  it("does not clear a prior OAuth error when there are no open tasks", async () => {
    (prisma.task.findMany as jest.Mock).mockResolvedValue([]);
    await syncOpenTasksToCalendars();
    expect(prisma.integrationConnection.update).not.toHaveBeenCalled();
  });
});