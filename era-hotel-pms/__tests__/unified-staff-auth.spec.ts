import { stripSatelliteStaffTokensFromBody } from "../../packages/satellite-kit/src/auth/strip-satellite-staff-tokens";

describe("unified staff auth", () => {
  it("strips bearer fields from login JSON", () => {
    const out = stripSatelliteStaffTokensFromBody({
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      token: "jwt",
      accessToken: "a",
      refreshToken: "r",
    });
    expect(out).toEqual({
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    });
    expect("token" in out).toBe(false);
  });
});

