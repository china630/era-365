jest.mock("@era/satellite-kit/ui", () => ({
  showApiError: jest.fn(),
  showSuccess: jest.fn(),
}));

import {
  formatAssignDayVerdicts,
  isPackageAssignNoonHold,
  packageAssignMissReasonText,
} from "@/lib/package-assign-toasts";
import { packageAssignBlockText } from "@/lib/package-assign-block";

describe("package assign failure text", () => {
  it("names anamnesis instead of a missing day", () => {
    const keys: string[] = [];
    const text = packageAssignMissReasonText("anamnesis", (key) => {
      keys.push(key);
      return key;
    });
    expect(keys).toEqual(["packageAssignMissAnamnesis"]);
    expect(text).toBe("packageAssignMissAnamnesis");
  });

  it("names same_day instead of a missing day", () => {
    const keys: string[] = [];
    const text = packageAssignMissReasonText("same_day", (key) => {
      keys.push(key);
      return key;
    });
    expect(keys).toEqual(["packageAssignMissSameDay"]);
    expect(text).toBe("packageAssignMissSameDay");
  });

  it("prefers busy copy when the attempt cap or time budget stopped the hunt", () => {
    const keys: string[] = [];
    const text = packageAssignMissReasonText(
      "no_slot",
      (key) => {
        keys.push(key);
        return key;
      },
      { hitAttemptCap: true },
    );
    expect(keys).toEqual(["packageAssignMissSearchTimeout"]);
    expect(text).toBe("packageAssignMissSearchTimeout");
  });

  it("lists a reason for each day instead of one rolled-up phrase", () => {
    const text = formatAssignDayVerdicts(
      [
        { ymd: "2026-12-18", reason: "same_day" },
        {
          ymd: "2026-12-19",
          reason: "day_full",
          block: "BATH",
          limit: 1,
          used: 1,
          codes: ["SVC-A"],
        },
      ],
      (key, values) => {
        if (key === "packageAssignDayLine") return `${values?.date} — ${values?.reason}`;
        if (key === "packageAssignMissDayFullDetail") {
          return `block ${values?.block} ${values?.used}/${values?.limit}${values?.codes}`;
        }
        return key;
      },
    );
    expect(text).toBe(
      "18.12.2026 — packageAssignMissSameDay; 19.12.2026 — block BATH 1/1: SVC-A",
    );
    expect(text).not.toBe("packageAssignMissSameDay");
  });

  it("does not treat attempt-cap no_slot as checkout-morning hold", () => {
    expect(isPackageAssignNoonHold({ reason: "no_slot", hitAttemptCap: true })).toBe(false);
  });

  it("shows the instantiate error instead of the template hint", () => {
    const text = packageAssignBlockText(
      (key) => key,
      "INSTANTIATE_FAILED",
      "PKG-DERMA",
      { message: "Stay nights 13 below package minimum 14" },
    );
    expect(text).toBe("Stay nights 13 below package minimum 14");
  });
});
