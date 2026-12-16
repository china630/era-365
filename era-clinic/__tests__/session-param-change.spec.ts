import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertParamChangeReason,
  countLiveSessionsWithStaleApplyMode,
  countOpenCoursesWithMixedRegimes,
  isEditableSession,
  keptOldReason,
  type SessionRegimeSnapshot,
} from "@/domain/sanatorium/session-param-change";

const before: SessionRegimeSnapshot = {
  bodyPart: "BACK",
  siteApplyMode: null,
  siteIds: ["s1"],
  physioFields: { dayBlock: "3" },
  note: null,
};

describe("session parameter change", () => {
  it("refuses a short reason and a started or past session", () => {
    expect(() => assertParamChangeReason("short")).toThrow(/7/);
    expect(
      isEditableSession({
        status: "CHECKED_IN",
        ymd: "2026-12-18",
        todayYmd: "2026-12-16",
      }),
    ).toBe(false);
    expect(
      isEditableSession({
        status: "SCHEDULED",
        ymd: "2026-12-15",
        todayYmd: "2026-12-16",
      }),
    ).toBe(false);
    expect(
      isEditableSession({
        status: "SCHEDULED",
        ymd: "2026-12-18",
        todayYmd: "2026-12-16",
      }),
    ).toBe(true);
  });

  it("keeps the old zone when the new body part matches the adjacent day", () => {
    const reason = keptOldReason({
      ymd: "2026-12-18",
      procedureCode: "PHY-1",
      blockCategory: "PHYSIO",
      previous: before,
      next: { ...before, bodyPart: "LEG_LEFT" },
      neighbors: [
        {
          ymd: "2026-12-17",
          procedureCode: "PHY-1",
          bodyPart: "LEG_LEFT",
          blockCategory: "PHYSIO",
        },
      ],
    });
    expect(reason).toBe("rotation_body_part");
  });

  it("keeps the old bath mode when an adjacent bath would break the series", () => {
    const reason = keptOldReason({
      ymd: "2026-12-18",
      procedureCode: "BATH-1",
      blockCategory: "BATH",
      previous: before,
      next: { ...before, physioFields: { dayBlock: "2" } },
      neighbors: [
        {
          ymd: "2026-12-19",
          procedureCode: "BATH-2",
          bodyPart: "FULL_BODY",
          blockCategory: "BATH",
        },
      ],
    });
    expect(reason).toBe("series_rhythm");
  });

  it("counts mixed regimes and stale apply modes without writing", () => {
    expect(
      countOpenCoursesWithMixedRegimes([
        { episodeId: "e1", procedureCode: "A", regimeKey: "back" },
        { episodeId: "e1", procedureCode: "A", regimeKey: "leg" },
        { episodeId: "e1", procedureCode: "B", regimeKey: "back" },
        { episodeId: "e2", procedureCode: "A", regimeKey: "back" },
      ]),
    ).toBe(1);
    expect(
      countLiveSessionsWithStaleApplyMode([
        { siteCount: 1, siteApplyMode: "TOGETHER", status: "SCHEDULED" },
        { siteCount: 2, siteApplyMode: "TOGETHER", status: "SCHEDULED" },
        { siteCount: 0, siteApplyMode: "TURN", status: "CANCELLED" },
      ]),
    ).toBe(1);
  });

  it("does not create a patient contraindication from a parameter edit or a quota transfer", () => {
    const root = join(__dirname, "..");
    const sources = [
      "src/domain/sanatorium/session-param-change.service.ts",
      "src/domain/sanatorium/session-param-change.ts",
      "scripts/audit-open-course-regimes.mjs",
    ].map((rel) => readFileSync(join(root, rel), "utf8"));
    for (const source of sources) {
      expect(source).not.toMatch(/patientContraindication\.(create|update|upsert|delete|createMany)/);
    }
    const script = sources[2] ?? "";
    expect(script).not.toMatch(/\.(update|delete|create|updateMany|deleteMany|createMany)\(/);
    const transfer = readFileSync(
      join(root, "src/domain/sanatorium/package-assign.service.ts"),
      "utf8",
    );
    const transferBody = transfer.slice(
      transfer.indexOf("export async function transferBathQuota"),
      transfer.indexOf("export async function returnTransferQuota"),
    );
    const returnBody = transfer.slice(
      transfer.indexOf("export async function returnTransferQuota"),
      transfer.indexOf("export function pickAdjustCancellations"),
    );
    expect(transferBody).not.toContain("patientContraindication");
    expect(returnBody).not.toContain("patientContraindication");
  });
});
