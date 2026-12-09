import fs from "node:fs";
import path from "node:path";

describe("PlatformShell padding", () => {
  it("does not cancel the shared main top padding", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../components/platform-shell.tsx"),
      "utf8",
    );
    expect(src).not.toContain('contentClassName="!pt-0"');
    expect(src).not.toContain("!pt-0");
  });
});
