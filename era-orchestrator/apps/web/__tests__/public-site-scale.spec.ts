import { PUBLIC_SITE_SCALE_ROOT_CLASS } from "../lib/site/public-site-scale";

describe("public-site-scale", () => {
  it("does not stack a second compact layer below lg", () => {
    expect(PUBLIC_SITE_SCALE_ROOT_CLASS).toContain("max-lg:text-[100%]");
    expect(PUBLIC_SITE_SCALE_ROOT_CLASS).not.toMatch(/\bmd:text-\[82\.5%\]/);
  });
});