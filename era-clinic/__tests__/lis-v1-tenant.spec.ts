import fs from "node:fs";
import path from "node:path";

const CONTROLLER = path.join(
  __dirname,
  "..",
  "nest",
  "native",
  "controllers",
  "lis_v1.controller.ts",
);

/** Methods on LisV1Controller that must run under runWithSatelliteTenant / withLisTenant. */
const AUTHED_METHODS = [
  "config",
  "heartbeat",
  "worklist",
  "worklistBarcode",
  "worklistSearch",
  "manualEntry",
  "patientLabels",
  "moveRawResult",
  "unmatchRawResult",
  "printNext",
  "printAck",
  "unmatchedV1",
  "rawResults",
  "resultSets",
  "staffVerify",
  "profileTemplates",
  "profileSuggestions",
  "diagnostics",
  "updateCheck",
  "updateDownload",
  "updateReport",
] as const;

describe("lis_v1 tenant wrapping", () => {
  const src = fs.readFileSync(CONTROLLER, "utf8");

  it("defines withLisTenant helper over runWithSatelliteTenant", () => {
    expect(src).toMatch(/function withLisTenant/);
    expect(src).toMatch(/runWithSatelliteTenant\(\{\s*organizationId:\s*auth\.organizationId/);
  });

  it("pair uses runWithSatelliteTenant with organizationId from pairing", () => {
    const pairBlock = src.slice(src.indexOf("async pair("), src.indexOf("async config("));
    expect(pairBlock).toMatch(/runWithSatelliteTenant\(\{\s*organizationId/);
    expect(pairBlock).toMatch(/pairLisConnector/);
  });

  for (const method of AUTHED_METHODS) {
    it(`${method} calls withLisTenant (or runWithSatelliteTenant)`, () => {
      const re = new RegExp(`async ${method}\\(`);
      const start = src.search(re);
      expect(start).toBeGreaterThanOrEqual(0);
      // Slice until next async method or end of class methods roughly 2k chars.
      const slice = src.slice(start, start + 2500);
      const usesHelper =
        /withLisTenant\s*\(/.test(slice) || /runWithSatelliteTenant\s*\(/.test(slice);
      expect(usesHelper).toBe(true);
    });
  }

  it("heartbeat body runs inside withLisTenant (touch + config)", () => {
    const start = src.indexOf("async heartbeat(");
    const end = src.indexOf("async worklist(", start);
    const body = src.slice(start, end);
    expect(body).toMatch(/withLisTenant\(auth/);
    expect(body).toMatch(/touchConnectorHeartbeat/);
    expect(body).toMatch(/buildConnectorConfig/);
  });
});
