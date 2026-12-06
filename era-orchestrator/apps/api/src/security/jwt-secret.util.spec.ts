import { isPlaceholderJwtSecret, resolveJwtSecret } from "./jwt-secret.util";

const cfg = (v: Record<string, string>) => ({ get: (k: string) => v[k] }) as never;
const REAL = "k7Qp2vXw9LmZr4TnB8cYd1HsJf6GaUe0";

describe("jwt-secret.util", () => {
  it("detects placeholders", () => {
    for (const p of [
      "",
      "CHANGE_ME_generate_with_openssl_rand_hex_32",
      "change-me-shared-hs256-secret-min-32-chars",
      "Change_Me",
    ]) {
      expect(isPlaceholderJwtSecret(p)).toBe(true);
    }
    expect(isPlaceholderJwtSecret(REAL)).toBe(false);
    expect(isPlaceholderJwtSecret("ChangeMeNot1!xxxxxxxxxxxxxxxx")).toBe(false);
  });

  it("production: throws when missing or placeholder, returns real secret", () => {
    expect(() => resolveJwtSecret(cfg({ NODE_ENV: "production" }), "dev")).toThrow(/required/);
    expect(() =>
      resolveJwtSecret(
        cfg({ NODE_ENV: "production", ERA_JWT_SECRET: "CHANGE_ME_generate_with_openssl_rand_hex_32" }),
        "dev",
      ),
    ).toThrow(/placeholder/);
    expect(resolveJwtSecret(cfg({ NODE_ENV: "production", ERA_JWT_SECRET: REAL }), "dev")).toBe(REAL);
  });

  it("non-production: uses configured value or the dev fallback", () => {
    expect(resolveJwtSecret(cfg({ NODE_ENV: "development" }), "dev-fb")).toBe("dev-fb");
    expect(resolveJwtSecret(cfg({ ERA_JWT_SECRET: REAL }), "dev-fb")).toBe(REAL);
  });
});
