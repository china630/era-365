import { isBarePublicWebPath } from "../lib/public-routes";

describe("isBarePublicWebPath", () => {
  it("treats unknown locale URLs as public 404s", () => {
    expect(isBarePublicWebPath("/ru/this-page-does-not-exist-xyz")).toBe(true);
    expect(isBarePublicWebPath("/az/missing")).toBe(true);
    expect(isBarePublicWebPath("/en/industries/leasing")).toBe(true);
  });

  it("keeps cabinet paths inside the app shell", () => {
    expect(isBarePublicWebPath("/workspace")).toBe(false);
    expect(isBarePublicWebPath("/super-admin")).toBe(false);
  });
});
