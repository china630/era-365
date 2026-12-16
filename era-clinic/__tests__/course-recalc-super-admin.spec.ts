import { canRecalculateCourse } from "@/domain/sanatorium/course-recalc-access";
import { showCourseRecalcButton } from "@/domain/sanatorium/course-recalc-button";

const PSA = "course-recalc-psa@example.com";

describe("course recalc is platform super-admin only", () => {
  const previous = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (previous === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = previous;
  });

  it("shows the card button only on an open course for a super-admin", () => {
    expect(showCourseRecalcButton("OPEN", false)).toBe(false);
    expect(showCourseRecalcButton("CLOSED", true)).toBe(false);
    expect(showCourseRecalcButton(undefined, true)).toBe(false);
    expect(showCourseRecalcButton("OPEN", true)).toBe(true);
  });

  it("refuses the package-apply route for a doctor and a clinic admin", () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = PSA;
    expect(canRecalculateCourse(null)).toBe(false);
    expect(canRecalculateCourse({ email: "doctor@example.com", login: "doctor" })).toBe(false);
    expect(canRecalculateCourse({ email: "admin@example.com", login: "clinic-admin" })).toBe(false);
    expect(canRecalculateCourse({ email: PSA, login: "psa" })).toBe(true);
    expect(canRecalculateCourse({ login: PSA })).toBe(true);
  });
});
