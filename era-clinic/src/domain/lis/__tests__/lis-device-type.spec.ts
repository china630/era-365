import {
  classifyDeviceCode,
  inferDeviceTypeId,
  lookupDeviceTypeEntry,
  lookupEffectiveCode,
  matchRawToDevice,
  mergeEffectiveCodeMap,
  sampleGroupKey,
} from "@/domain/lis/lis-device-type";
import { resolveAnalyteCodeWithAliases } from "@/domain/lis/lis-analyte-resolver";

const FIELD = { vendor: "Orphee", model: "Mythic", protocol: "Mythic-C2", deviceKey: "mythic-18-tcp" };
const SEED = { vendor: "Orphee", model: "Mythic 18", protocol: "mythic-c2 (CRC16/MODBUS)" };

describe("device type inference", () => {
  it("maps connector short strings and the seed triple to the same Mythic id", () => {
    expect(inferDeviceTypeId(FIELD)).toBe("orphee.mythic18");
    expect(inferDeviceTypeId(SEED)).toBe("orphee.mythic18");
    expect(inferDeviceTypeId({ name: "mindray-hl7", device: "mindray" })).toBe("mindray.bs-series");
    expect(inferDeviceTypeId({ name: "finecare-tcp", device: "finecare" })).toBe("wondfo.finecare-fs114");
    expect(inferDeviceTypeId({ name: "BC-6000", device: "mindray" })).toBe("mindray.bc-6000");
  });
});

describe("Mythic field classification parity", () => {
  const codes = ["WBC", "RBC", "GRA", "GRA%", "MON", "MON%", "LYM", "LYM%", "PCT", "HGB"];

  it("resolves the field packet the same way the effective map does", () => {
    const map = mergeEffectiveCodeMap(
      // defaults come from the template the server serves in config
      codes.map((code) => {
        const hit = classifyDeviceCode(FIELD, code);
        return {
          deviceCode: code,
          analyteCode: hit.analyteCode ?? "",
          unitFactor: hit.unitFactor ?? undefined,
          ignored: hit.ignored,
        };
      }),
      [],
    );
    for (const code of codes) {
      const server = resolveAnalyteCodeWithAliases(
        { organizationId: "o", orgDeviceId: "d", ...FIELD, deviceCode: code },
        [],
      );
      const served = lookupEffectiveCode(map, code);
      expect(server.kind).toBe("resolved");
      if (server.kind === "resolved") {
        expect(served?.analyteCode).toBe(server.analyteCode);
      }
    }
    const pct = resolveAnalyteCodeWithAliases(
      { organizationId: "o", orgDeviceId: "d", ...FIELD, deviceCode: "PCT" },
      [],
    );
    expect(pct.kind === "resolved" && pct.analyteCode).toBe("PLT-PCT");
    const gra = resolveAnalyteCodeWithAliases(
      { organizationId: "o", orgDeviceId: "d", ...SEED, deviceCode: "GRA" },
      [{ ...SEED, keyKind: "code", deviceCode: "GRA", analyteCode: "GRA#", status: "ACTIVE" }],
    );
    expect(gra.kind === "resolved" && gra.analyteCode).toBe("NEUT#");
  });

  it("does not treat a comma-joined code as one analyte", () => {
    expect(classifyDeviceCode(FIELD, "WBC,RBC,GRA").analyteCode).toBeNull();
    const map = mergeEffectiveCodeMap([], [{ deviceCode: "WBC,RBC", analyteCode: "WBC" }]);
    expect(map).toHaveLength(0);
  });

  it("matches Mindray long OBX names to template deviceName", () => {
    const typeId = "mindray.bs-series";
    const hit = lookupDeviceTypeEntry(typeId, "Creatinine (Sarcosine Oxidase Method)");
    expect(hit?.analyteCode).toBe("CREA");
    const classified = classifyDeviceCode(
      { vendor: "Mindray", model: "BS-240Pro", protocol: "HL7", device: "mindray" },
      "Glucose (GOD-POD Method)",
    );
    expect(classified.analyteCode).toBe("GLU");
  });
});

describe("raw to device match", () => {
  const devices = [
    { id: "d-m", name: "mythic-18-tcp", deviceTypeId: "orphee.mythic18" },
    { id: "d-b", name: "mindray-hl7", deviceTypeId: "mindray.bs-series" },
    { id: "d-f", name: "finecare-tcp", deviceTypeId: "wondfo.finecare-fs114" },
  ];

  it("binds by listener name", () => {
    expect(matchRawToDevice({ deviceName: "mythic-18-tcp", vendor: "Orphee", model: "Mythic", protocol: "Mythic-C2" }, devices)).toEqual({
      kind: "matched",
      deviceId: "d-m",
    });
  });

  it("does not guess when two devices share a type", () => {
    const dup = [...devices, { id: "d-m2", name: "mythic-b", deviceTypeId: "orphee.mythic18" }];
    expect(matchRawToDevice({ deviceName: "other", vendor: "Orphee", model: "Mythic", protocol: "Mythic-C2" }, dup).kind).toBe(
      "ambiguous",
    );
  });
});

describe("sample group key", () => {
  it("strips the old per-row suffix", () => {
    expect(sampleGroupKey("002767|relink:raw-1")).toBe("002767");
    expect(sampleGroupKey("002767")).toBe("002767");
    const day = new Date("2026-12-07T08:00:00Z");
    const next = new Date("2026-12-09T08:00:00Z");
    const a = sampleGroupKey({ sampleKey: "002767", deviceName: "mythic-18-tcp", receivedAt: day });
    const b = sampleGroupKey({ sampleKey: "002767", deviceName: "mythic-18-tcp", receivedAt: next });
    const c = sampleGroupKey({ sampleKey: "002767", deviceName: "mindray-hl7", receivedAt: day });
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
    const withId = sampleGroupKey({
      sampleKey: "002767",
      lisDeviceId: "dev-m",
      deviceName: "mythic-18-tcp",
      connectorId: "conn-1",
      receivedAt: day,
    });
    const withoutId = sampleGroupKey({
      sampleKey: "002767",
      lisDeviceId: null,
      deviceName: "mythic-18-tcp",
      connectorId: "conn-1",
      receivedAt: day,
    });
    expect(withId).toBe(withoutId);
    expect(withId).toBe(a);
  });
});
