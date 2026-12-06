import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  isPlaceholderSecret,
  ServiceTokenGuard,
} from "../src/auth/bank-auth.guard";
import { BankCustomerAuthGuard } from "../src/modules/dbo/bank-customer-auth.guard";

const PLACEHOLDERS = [
  "CHANGE_ME_generate_with_openssl_rand_hex_32",
  "change-me-dbo-jwt-secret-min-32-chars",
  "Change_Me",
  "  change-me-shared-hs256-secret-min-32-chars  ",
];
const REAL = "k7Qp2vXw9LmZr4TnB8cYd1HsJf6GaUe0";

function cfg(values: Record<string, string>): ConfigService {
  return { get: (k: string) => values[k] } as unknown as ConfigService;
}

function ctx(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe("isPlaceholderSecret", () => {
  it.each(PLACEHOLDERS)("treats %j as a placeholder", (v) => {
    expect(isPlaceholderSecret(v)).toBe(true);
  });
  it("treats empty/undefined as placeholder", () => {
    expect(isPlaceholderSecret("")).toBe(true);
    expect(isPlaceholderSecret(undefined)).toBe(true);
  });
  it("accepts a random secret", () => {
    expect(isPlaceholderSecret(REAL)).toBe(false);
    expect(isPlaceholderSecret("ChangeMeNot1!xxxxxxxxxxxxxxxx")).toBe(false);
  });
});

describe("ServiceTokenGuard placeholders", () => {
  it.each(PLACEHOLDERS.slice(0, 2))(
    "rejects placeholder service token %j in production",
    (p) => {
      const guard = new ServiceTokenGuard(
        cfg({ BANK_CORE_SERVICE_TOKEN: p, NODE_ENV: "production" }),
      );
      expect(guard.canActivate(ctx({ authorization: `Bearer ${p.trim()}` }))).toBe(false);
    },
  );
  it("accepts a real service token in production", () => {
    const guard = new ServiceTokenGuard(
      cfg({ BANK_CORE_SERVICE_TOKEN: REAL, NODE_ENV: "production" }),
    );
    expect(guard.canActivate(ctx({ authorization: `Bearer ${REAL}` }))).toBe(true);
  });
});

describe("BankCustomerAuthGuard placeholders", () => {
  it.each(PLACEHOLDERS.slice(0, 2))(
    "refuses placeholder BANK_DBO_JWT_SECRET %j in production",
    (p) => {
      const guard = new BankCustomerAuthGuard(
        cfg({ BANK_DBO_JWT_SECRET: p, NODE_ENV: "production" }),
      );
      expect(() => guard.canActivate(ctx({ "x-customer-token": "a.b.c" }))).toThrow(
        /placeholder/,
      );
    },
  );
  it("does not complain about a real secret in production (fails on JWT instead)", () => {
    const guard = new BankCustomerAuthGuard(
      cfg({ BANK_DBO_JWT_SECRET: REAL, NODE_ENV: "production" }),
    );
    expect(() => guard.canActivate(ctx({ "x-customer-token": "a.b.c" }))).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(ctx({ "x-customer-token": "a.b.c" }))).not.toThrow(
      /placeholder/,
    );
  });
});
