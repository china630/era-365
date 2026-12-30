import fs from "node:fs";
import path from "node:path";

const generatedDir = path.resolve(__dirname, "../nest/generated");

describe("nest generated tenant wrappers", () => {
  const files = fs
    .readdirSync(generatedDir)
    .filter((name) => name.endsWith(".ts") && name !== "register.ts");

  it("every generated route module uses withDboCustomerHttp (matches generate-nest.mjs template)", () => {
    for (const file of files) {
      const text = fs.readFileSync(path.join(generatedDir, file), "utf8");
      expect(text).toContain("withDboCustomerHttp");
      expect(text).not.toContain("runWithStaffTenantIfPresent");
    }
  });
});