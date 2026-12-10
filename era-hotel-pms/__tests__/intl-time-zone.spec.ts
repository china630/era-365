import fs from "node:fs";
import path from "node:path";
import { buildEraIntlRequestConfig, ERA_INTL_TIME_ZONE, resolveIntlTimeZone } from "@era/i18n-common";
import {
  enterSatelliteTenant,
  resetSatelliteTenantAlsForTests,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { resolveHotelIntlTimeZone } from "@/i18n/hotel-time-zone";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    hotelProfile: {
      findFirst: jest.fn(),
    },
  },
}));

const findProfile = prisma.hotelProfile.findFirst as jest.Mock;

describe("next-intl timeZone", () => {
  afterEach(() => {
    resetSatelliteTenantAlsForTests();
    findProfile.mockReset();
  });

  it("falls back to Asia/Baku for an empty or invalid zone", () => {
    expect(ERA_INTL_TIME_ZONE).toBe("Asia/Baku");
    expect(resolveIntlTimeZone(undefined)).toBe("Asia/Baku");
    expect(resolveIntlTimeZone("  ")).toBe("Asia/Baku");
    expect(resolveIntlTimeZone("Not/AZone")).toBe("Asia/Baku");
    expect(resolveIntlTimeZone("Europe/Berlin")).toBe("Europe/Berlin");
  });

  it("puts Asia/Baku on the shared request config when no property zone is supplied", async () => {
    const config = await buildEraIntlRequestConfig({
      locale: "az",
      messages: { title: "x" },
    });
    expect(config.timeZone).toBe("Asia/Baku");
  });

  it("uses a valid property zone and ignores an invalid one", async () => {
    const valid = await buildEraIntlRequestConfig({
      locale: "en",
      messages: {},
      resolveTimeZone: async () => "Pacific/Auckland",
    });
    const invalid = await buildEraIntlRequestConfig({
      locale: "ru",
      messages: {},
      resolveTimeZone: async () => "Baku",
    });
    const thrown = await buildEraIntlRequestConfig({
      locale: "az",
      messages: {},
      resolveTimeZone: async () => {
        throw new Error("db down");
      },
    });
    expect(valid.timeZone).toBe("Pacific/Auckland");
    expect(invalid.timeZone).toBe("Asia/Baku");
    expect(thrown.timeZone).toBe("Asia/Baku");
  });

  it("does not read HotelProfile when the request has no organization", async () => {
    await expect(resolveHotelIntlTimeZone()).resolves.toBeNull();
    expect(findProfile).not.toHaveBeenCalled();
    const config = await buildEraIntlRequestConfig({
      locale: "az",
      messages: {},
      resolveTimeZone: resolveHotelIntlTimeZone,
    });
    expect(config.timeZone).toBe("Asia/Baku");
  });

  it("uses HotelProfile.timezone when the organization is already on the request", async () => {
    enterSatelliteTenant({ organizationId: "org-1" });
    findProfile.mockResolvedValue({ timezone: "Europe/Berlin" });
    await expect(resolveHotelIntlTimeZone()).resolves.toBe("Europe/Berlin");
    expect(findProfile).toHaveBeenCalledWith({
      where: { organizationId: "org-1" },
      orderBy: { createdAt: "asc" },
      select: { timezone: true },
    });
    const config = await buildEraIntlRequestConfig({
      locale: "en",
      messages: {},
      resolveTimeZone: resolveHotelIntlTimeZone,
    });
    expect(config.timeZone).toBe("Europe/Berlin");
  });

  it("wires the hotel request config to the profile resolver", () => {
    const source = fs.readFileSync(path.join(__dirname, "../src/i18n/request.ts"), "utf8");
    expect(source).toContain("resolveTimeZone: resolveHotelIntlTimeZone");
  });
});
