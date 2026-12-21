import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

describe("package assign v3 staff entry", () => {
  it("places a red plus beside the old plus without a super-admin gate", () => {
    const src = read("src/components/PatientCardClinicalSections.tsx");
    const start = src.indexOf("onClick={() => setPackageModalOpen(true)}");
    const end = src.indexOf("</CardTabActions>", start);
    const block = src.slice(start, end);
    expect(block).toContain("DANGER_BUTTON_CLASS");
    expect(block).toContain("setV3ModalOpen(true)");
    expect(block).toContain('aria-label={t("packageAssignOpenNewModal")}');
    expect(block).toContain('title={t("packageAssignOpenNewModal")}');
    expect(block).not.toContain("isSuperAdmin");
    expect(block).not.toContain("SECONDARY_BUTTON_CLASS");
  });

  it("lets clinic staff call the v3 modal routes with the same assign permissions", () => {
    const v3 = read("nest/native/controllers/sanatorium_episodes__id_package-assign_v3.controller.ts");
    const params = read(
      "nest/native/controllers/sanatorium_episodes__id_package-assign_v3_session-params.controller.ts",
    );
    expect(v3).not.toContain("isPlatformSuperAdminUser");
    expect(params).not.toContain("isPlatformSuperAdminUser");
    expect(v3).toContain("CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ");
    expect(v3).toContain("CLINIC_PERMISSION.API_PROCEDURES_CONFIRM");
    expect(v3).toContain("CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE");
    expect(v3).toContain("assertEpisodeDataScope");
    expect(params).toContain("CLINIC_PERMISSION.API_PROCEDURES_CONFIRM");
    expect(params).toContain("assertEpisodeDataScope");
  });
});
