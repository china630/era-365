const prismaMock = {
  lisDevice: { findFirst: jest.fn() },
  labDeviceResult: { updateMany: jest.fn() },
  labRawResult: { findMany: jest.fn(), updateMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const distributeForPatient = jest.fn();
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  distributeForPatient: (...args: unknown[]) => distributeForPatient(...args),
}));

import { rematchUnrecognizedAfterCodeMaps } from "@/domain/lab/lab-device-results.service";

describe("rematchUnrecognizedAfterCodeMaps", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labDeviceResult.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.labRawResult.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-1",
      name: "mythic-18-tcp",
      connectorId: "conn-1",
      deviceTypeId: "orphee.mythic18",
      vendor: "Orphee",
      model: "Mythic 18",
      protocol: "mythic-c2",
    });
  });

  it("requeues UNRECOGNIZED raw rows of the device and redistributes the patient", async () => {
    prismaMock.labRawResult.findMany.mockResolvedValue([
      { id: "raw-1", patientRefId: "pat-1", lisDeviceId: "dev-1" },
      {
        id: "raw-null",
        patientRefId: "pat-1",
        lisDeviceId: null,
        deviceName: "mythic-18-tcp",
        connectorId: "conn-1",
        vendor: "Orphee",
        model: "Mythic",
        protocol: "Mythic-C2",
      },
    ]);

    const n = await rematchUnrecognizedAfterCodeMaps("org-1", "dev-1", [
      { deviceCode: "GRA", analyteCode: "NEUT#" },
    ]);

    expect(n).toBe(3);
    expect(prismaMock.labRawResult.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deviceCode: "GRA",
          OR: expect.arrayContaining([
            { lisDeviceId: "dev-1" },
            { lisDeviceId: null, connectorId: "conn-1" },
          ]),
          distState: "UNRECOGNIZED",
          distReason: { in: ["NO_CODE_MAP", "NO_DEVICE"] },
          labResultId: null,
        }),
      }),
    );
    expect(prismaMock.labRawResult.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { distState: "PENDING", distReason: null },
      }),
    );
    expect(distributeForPatient).toHaveBeenCalledWith("org-1", "pat-1");
  });
});
