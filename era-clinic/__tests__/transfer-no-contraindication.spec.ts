import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Owner decision 2026-12-15: «Əvəz et» (transferBathQuota) must never write a
 * PatientContraindication. A doctor sets contraindications explicitly. The reason
 * stays on ProgramQuotaTransfer. The Postgres proof is
 * package-assign-integrity.integration.spec.ts; this unit guard runs without a DB.
 */
function functionBody(src: string, name: string): string {
  const start = src.indexOf("export async function " + name);
  expect(start).toBeGreaterThan(-1);
  const next = src.indexOf("\nexport ", start + 10);
  return src.slice(start, next === -1 ? undefined : next);
}

describe("quota transfer writes no contraindication", () => {
  const src = readFileSync(
    join(__dirname, "../src/domain/sanatorium/package-assign.service.ts"),
    "utf8",
  );
  const body = functionBody(src, "transferBathQuota");

  it("does not touch PatientContraindication", () => {
    expect(body).not.toMatch(/patientContraindication/i);
    expect(body).not.toContain("FULL_BODY");
  });

  it("keeps the reason on ProgramQuotaTransfer and returns a null contraindicationId", () => {
    expect(body).toContain("programQuotaTransfer.create");
    expect(body).toMatch(/reason,\s*\n\s*\},\s*\n\s*\}\);/);
    expect(body).toMatch(/contraindicationId: null/);
  });

  it("return-transfer stays free of contraindication writes too", () => {
    expect(functionBody(src, "returnTransferQuota")).not.toMatch(/patientContraindication/i);
  });

  it("stores a return as leaving the XFER code and arriving on the source", () => {
    const body = functionBody(src, "returnTransferQuota");
    expect(body).toContain("fromCode: input.quotaCode");
    expect(body).toContain("toQuotaCode: fromCode");
  });
});
