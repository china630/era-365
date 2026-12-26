import { NotFoundException } from "@nestjs/common";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { SupportService } from "./support.service";

function user(sub: string, organizationId: string): EraJwtPayload {
  return {
    sub,
    email: `${sub}@example.com`,
    organizationId,
    role: "STAFF",
    isSuperAdmin: false,
  };
}

describe("SupportService tenant isolation", () => {
  const prisma = {
    supportConversation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    supportMessage: { create: jest.fn() },
    supportItem: { findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    supportItemLink: { create: jest.fn() },
    supportHourlyReport: { upsert: jest.fn() },
    notificationOutbox: { create: jest.fn(), findFirst: jest.fn() },
    auditLog: { create: jest.fn() },
  };

  const service = new SupportService(
    prisma as never,
    { complete: jest.fn() } as never,
    { snippets: jest.fn().mockResolvedValue([]) } as never,
    {
      modelName: jest.fn().mockResolvedValue("gemini-2.5-flash"),
      geminiApiKey: jest.fn().mockResolvedValue(""),
      read: jest.fn().mockResolvedValue(""),
      channelsLive: jest.fn().mockResolvedValue(false),
    } as never,
    { send: jest.fn() } as never,
    { inbound: jest.fn().mockResolvedValue(null), outbound: jest.fn() } as never,
    { afterItemClose: jest.fn() } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("lists only rows for the same user and organization", async () => {
    prisma.supportConversation.findMany.mockResolvedValue([]);
    await service.listMine(user("u1", "org-1"));
    expect(prisma.supportConversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "u1", organizationId: "org-1" },
      }),
    );
  });

  it("denies read when organization differs", async () => {
    prisma.supportConversation.findUnique.mockResolvedValue({
      id: "c1",
      userId: "u1",
      organizationId: "org-2",
      messages: [],
    });
    await expect(service.getMine(user("u1", "org-1"), "c1")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("rejects spoofed satellite values at persistence boundary", async () => {
    prisma.supportConversation.create.mockImplementation(async ({ data }) => ({
      id: "new",
      ...data,
    }));
    const row = await service.createConversation(user("u1", "org-1"), {
      satellite: "../../admin",
      pagePath: "/dashboard",
      locale: "en",
    });
    expect(row.satellite).toBeNull();
  });
});