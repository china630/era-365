const prismaMock = {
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
  });

  it("requeues UNRECOGNIZED raw rows of the device and redistributes the patient", async () => {
    prismaMock.labRawResult.findMany.mockResolvedValue([{ id: "raw-1", patientRefId: "pat-1" }]);

    const n = await rematchUnrecognizedAfterCodeMaps("org-1", "dev-1", [
      { deviceCode: "GRA", analyteCode: "NEUT#" },
    ]);

    expect(n).toBe(2);
    expect(prismaMock.labRawResult.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          lisDeviceId: "dev-1",
          deviceCode: "GRA",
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
