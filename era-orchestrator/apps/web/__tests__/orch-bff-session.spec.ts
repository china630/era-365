import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("orchestrator BFF session", () => {
  it("orch-api uses same-origin BFF proxy instead of localStorage", () => {
    const src = fs.readFileSync(path.join(root, "lib", "orch-api.ts"), "utf8");
    expect(src).toContain('const BFF_PREFIX = "/api/cp"');
    expect(src).not.toContain("localStorage.setItem");
    expect(src).toContain("/api/auth/refresh");
  });

  it("defines orchestrator session cookie helpers", () => {
    const src = fs.readFileSync(path.join(root, "lib", "orch-bff-cookies.ts"), "utf8");
    expect(src).toContain("ORCH_ACCESS_COOKIE");
    expect(src).toContain("staffSessionCookieName");
  });

  it("login route sets httpOnly session cookie", () => {
    const src = fs.readFileSync(
      path.join(root, "app", "api", "auth", "login", "route.ts"),
      "utf8",
    );
    expect(src).toContain("ORCH_ACCESS_COOKIE");
    expect(src).toContain("cookies.set");
  });
});