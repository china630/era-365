import { describe, it, expect } from "@jest/globals";
import * as bcrypt from "bcrypt";
import { verifyStaffPasswordHash } from "./staff-password.util";

describe("verifyStaffPasswordHash", () => {
  it("verifies bcrypt hashes", async () => {
    const hash = await bcrypt.hash("secret-pin", 4);
    await expect(verifyStaffPasswordHash("secret-pin", hash)).resolves.toBe(true);
    await expect(verifyStaffPasswordHash("wrong", hash)).resolves.toBe(false);
  });

  it("rejects sso sentinel", async () => {
    await expect(verifyStaffPasswordHash("x", "sso:no-password")).resolves.toBe(false);
  });

});