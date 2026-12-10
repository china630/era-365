import { lisRawResultsRequestSchema, lisResultSetRequestSchema } from "@era/contracts";
import { normalizeLooseDateTime } from "../../../../../packages/era-contracts/src/clinic/lis-connector";
import {
  INSTRUMENT_CLOCK_SKEW_MS,
  deviceObservedAtRawFrame,
  resolveInstrumentObservedAt,
} from "@/domain/lab/lab-instrument-clock";
import {
  mapRawResultsRequestToLines,
  mapResultSetToRawLines,
} from "@/domain/lab/lab-raw-results-mapper";

const RECEIVED = "2026-12-10T08:00:00.000Z";

describe("resolveInstrumentObservedAt", () => {
  const received = new Date(RECEIVED);

  it("keeps the analyzer clock when it is within a day of connector receipt", () => {
    const instrument = new Date(received.getTime() - 2 * 60 * 60 * 1000);
    const out = resolveInstrumentObservedAt({ instrumentAt: instrument, connectorReceivedAt: received });
    expect(out.observedAt.toISOString()).toBe(instrument.toISOString());
    expect(out.deviceObservedAt).toBeNull();
  });

  it("keeps the analyzer clock at exactly one day", () => {
    const instrument = new Date(received.getTime() - INSTRUMENT_CLOCK_SKEW_MS);
    const out = resolveInstrumentObservedAt({ instrumentAt: instrument, connectorReceivedAt: received });
    expect(out.observedAt.toISOString()).toBe(instrument.toISOString());
    expect(out.deviceObservedAt).toBeNull();
  });

  it("uses connector receipt when the analyzer clock is more than a day off", () => {
    const instrument = new Date("2029-06-01T06:15:00.000Z");
    const out = resolveInstrumentObservedAt({ instrumentAt: instrument, connectorReceivedAt: received });
    expect(out.observedAt.toISOString()).toBe(received.toISOString());
    expect(out.deviceObservedAt).toBe(instrument.toISOString());
    expect(JSON.parse(deviceObservedAtRawFrame(out.deviceObservedAt!))).toEqual({
      deviceObservedAt: instrument.toISOString(),
    });
  });
});

describe("LIS ingest clock", () => {
  it("reads Mythic and HL7 clocks as Asia/Baku when they have no offset", () => {
    expect(normalizeLooseDateTime("2029-06-01 10:15:00")).toBe("2029-06-01T06:15:00.000Z");
    expect(normalizeLooseDateTime("20290601101500")).toBe("2029-06-01T06:15:00.000Z");
  });

  it("replaces a Mythic 2029 timestamp and keeps it for reference", () => {
    const parsed = lisRawResultsRequestSchema.parse({
      source: "INSTRUMENT",
      vendor: "Orphee",
      model: "Mythic 18",
      receivedAt: RECEIVED,
      idempotencyKey: "mythic-clock-1",
      lines: [{ deviceCode: "WBC", valueRaw: "6.1", observedAt: "2029-06-01T06:15:00.000Z" }],
    });
    const [line] = mapRawResultsRequestToLines({ organizationId: "org-1", body: parsed });
    expect(line!.observedAt.toISOString()).toBe(new Date(RECEIVED).toISOString());
    expect(line!.deviceObservedAt).toBe("2029-06-01T06:15:00.000Z");
    // Loose device strings (Mythic "2029-06-01 10:15:00", HL7 20290601101500) become
    // this UTC instant in normalizeLooseDateTime before the mapper sees them.
  });

  it("replaces a Mindray clock the same way", () => {
    const parsed = lisResultSetRequestSchema.parse({
      idempotencyKey: "mindray-clock-01",
      deviceId: "dev-bs",
      receivedAt: RECEIVED,
      observedAt: "2029-06-01T06:15:00.000Z",
      lines: [{ deviceCode: "GLU", value: "5.1" }],
    });
    const [line] = mapResultSetToRawLines({
      organizationId: "org-1",
      body: { ...parsed, vendor: "Mindray", model: "BS-240Pro" },
    });
    expect(line!.observedAt.toISOString()).toBe(new Date(RECEIVED).toISOString());
    expect(line!.deviceObservedAt).toBe("2029-06-01T06:15:00.000Z");
  });

  it("keeps an instrument time that is only a few hours off", () => {
    const parsed = lisRawResultsRequestSchema.parse({
      source: "INSTRUMENT",
      vendor: "Mindray",
      model: "BS-240Pro",
      receivedAt: RECEIVED,
      lines: [{ deviceCode: "GLU", valueRaw: "5.1", observedAt: "2026-12-10T06:30:00.000Z" }],
    });
    const [line] = mapRawResultsRequestToLines({ organizationId: "org-1", body: parsed });
    expect(line!.observedAt.toISOString()).toBe("2026-12-10T06:30:00.000Z");
    expect(line!.deviceObservedAt).toBeNull();
  });

  it("does not rewrite a manual row dated far from receipt", () => {
    const parsed = lisRawResultsRequestSchema.parse({
      source: "MANUAL",
      receivedAt: RECEIVED,
      lines: [{ deviceCode: "GLU", valueRaw: "5.1", observedAt: "2029-06-01T06:15:00.000Z" }],
    });
    const [line] = mapRawResultsRequestToLines({ organizationId: "org-1", body: parsed });
    expect(line!.observedAt.toISOString()).toBe("2029-06-01T06:15:00.000Z");
    expect(line!.deviceObservedAt).toBeNull();
  });
});
