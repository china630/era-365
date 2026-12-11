import {
  lisRawResultsRequestSchema,
  lisResultSetRequestSchema,
  normalizeLooseDateTime,
} from "../../clinic/lis-connector";

describe("lis raw-results contract", () => {
  it("accepts buffer payload with valueRaw", () => {
    const body = {
      idempotencyKey: "idem-buffer-1",
      lisDeviceId: "dev-1",
      receivedAt: "2026-12-04T10:00:00.000Z",
      lines: [{ deviceCode: "HGB", valueRaw: "14.2", deviceFlags: [], unitConverted: false }],
      source: "MANUAL" as const,
      patientRefCode: "P-000123",
    };
    expect(lisRawResultsRequestSchema.safeParse(body).success).toBe(true);
  });

  it("keeps result-set schema on value field", () => {
    const body = {
      idempotencyKey: "idem-result-set-1",
      deviceId: "dev-1",
      kind: "patient" as const,
      receivedAt: "2026-12-04T10:00:00.000Z",
      lines: [{ deviceCode: "HGB", value: "14.2", deviceFlags: [] }],
      rules: [],
      patientRefCode: "P-000123",
    };
    expect(lisResultSetRequestSchema.safeParse(body).success).toBe(true);
  });
});

/** Shape produced by the connector `buildRawResultsPayload` (extra keys, raw device time formats). */
function connectorPayload(observedAt: string, over: Record<string, unknown> = {}) {
  return {
    schema: "raw-results",
    source: "INSTRUMENT",
    idempotencyKey: "9f2c4d7a1b3e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8",
    receivedAt: "2026-12-07T11:30:15Z",
    patientIdRaw: "002729",
    vendor: "Mindray",
    model: "BS",
    firmware: "",
    protocol: "HL7",
    sampleKey: "002729",
    lisDeviceId: "dev-1",
    deviceId: "dev-1",
    patientRefCode: "P-002729",
    raw: { sha256: "abc123" },
    lines: [
      {
        deviceCode: "WBC",
        valueRaw: "6.4",
        unitConverted: false,
        unitRaw: "10^9/L",
        observedAt,
        deviceName: "Mindray",
        vendor: "Mindray",
        model: "BS",
        protocol: "HL7",
        analyteCode: "WBC",
        refRaw: "4-10",
      },
      {
        deviceCode: "HGB",
        valueRaw: "141",
        unitConverted: false,
        unitRaw: "",
        observedAt,
        deviceName: "Mindray",
        analyteCode: "",
        deviceFlags: ["H"],
      },
    ],
    ...over,
  };
}

describe("lis raw-results contract: real connector payloads (400 Invalid body regression)", () => {
  it.each([
    ["HL7 MSH-7 with seconds", "20261207153012"],
    ["HL7 MSH-7 without seconds", "202612071530"],
    ["HL7 MSH-7 with fraction and offset", "20261207153012.250+0400"],
    ["Mythic date and time", "2026-12-07 15:30:12"],
    ["European date", "07.12.2026 15:30"],
    ["ISO with offset", "2026-12-07T15:30:12+04:00"],
    ["ISO Z", "2026-12-07T11:30:12Z"],
    ["empty (device sent no time)", ""],
    ["garbage", "not-a-date"],
  ])("accepts observedAt: %s", (_name, observedAt) => {
    const parsed = lisRawResultsRequestSchema.safeParse(connectorPayload(observedAt));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const at = parsed.data.lines[0]!.observedAt;
      if (at !== undefined) expect(Number.isNaN(new Date(at).getTime())).toBe(false);
      expect(parsed.data.lines[1]!.unitRaw).toBeUndefined();
      expect(parsed.data.lines[1]!.analyteCode).toBeUndefined();
    }
  });

  it("reads device times without an offset as Asia/Baku", () => {
    expect(normalizeLooseDateTime("20261207153012")).toBe("2026-12-07T11:30:12.000Z");
    expect(normalizeLooseDateTime("2026-12-07 15:30:12")).toBe("2026-12-07T11:30:12.000Z");
    expect(normalizeLooseDateTime("07.12.2026 15:30")).toBe("2026-12-07T11:30:00.000Z");
    expect(normalizeLooseDateTime("20261207153012.250+0400")).toBe("2026-12-07T11:30:12.250Z");
    expect(normalizeLooseDateTime("2026-12-07T11:30:12Z")).toBe("2026-12-07T11:30:12.000Z");
    expect(normalizeLooseDateTime("")).toBeUndefined();
    expect(normalizeLooseDateTime("20261340250000")).toBeUndefined();
  });

  it("tolerates null/over-long optional fields and unknown keys instead of rejecting the batch", () => {
    const parsed = lisRawResultsRequestSchema.safeParse(
      connectorPayload("20261207153012", {
        firmware: null,
        sampleKey: "x".repeat(300),
        somethingNew: { a: 1 },
        lines: [
          { deviceCode: "TSH", valueRaw: 2.3, unitRaw: "u".repeat(80), refRaw: null, unitConverted: null },
        ],
      }),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.sampleKey).toHaveLength(128);
      expect(parsed.data.lines[0]!.valueRaw).toBe("2.3");
      expect(parsed.data.lines[0]!.unitRaw).toHaveLength(32);
    }
  });

  it("still rejects a batch without lines or a line without a value", () => {
    expect(lisRawResultsRequestSchema.safeParse(connectorPayload("", { lines: [] })).success).toBe(false);
    expect(
      lisRawResultsRequestSchema.safeParse(connectorPayload("", { lines: [{ deviceCode: "WBC", valueRaw: "" }] })).success,
    ).toBe(false);
  });
});
