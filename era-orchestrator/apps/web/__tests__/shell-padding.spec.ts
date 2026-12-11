import fs from "node:fs";
import path from "node:path";

describe("orch shell padding", () => {
  it("does not cancel the shared main top padding", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../components/control-plane-shell.tsx"),
      "utf8",
    );
    expect(src).toContain("APP_MAIN_CONTENT_CLASS");
    expect(src).not.toContain('contentClassName="!pt-0"');
    expect(src).not.toContain("!pt-0");
  });
});
