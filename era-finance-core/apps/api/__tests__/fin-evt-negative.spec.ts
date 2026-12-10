import {
  ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";
import { resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { InternalServiceTokenGuard } from "../src/common/guards/internal-service-token.guard";

function mockCtx(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization ? { authorization } : {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe("Finance event/internal ingress negative paths (AC-FIN-EVT)", () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedToken = process.env.FINANCE_INTERNAL_SERVICE_TOKEN;

  afterEach(() => {
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
    if (savedToken === undefined) delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    else process.env.FINANCE_INTERNAL_SERVICE_TOKEN = savedToken;
    resetManagedSecretsForTests();
  });

  it("InternalServiceTokenGuard returns 401 without Bearer when token configured", async () => {
    process.env.NODE_ENV = "test";
    process.env.FINANCE_INTERNAL_SERVICE_TOKEN = "expected-event-token";
    const guard = new InternalServiceTokenGuard();
    await expect(guard.canActivate(mockCtx())).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guard.canActivate(mockCtx())).rejects.toThrow(/Invalid internal service token/i);
  });

  it("InternalServiceTokenGuard returns 401 when Bearer does not match", async () => {
    process.env.NODE_ENV = "test";
    process.env.FINANCE_INTERNAL_SERVICE_TOKEN = "expected-event-token";
    const guard = new InternalServiceTokenGuard();
    await expect(guard.canActivate(mockCtx("Bearer wrong-token"))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("InternalServiceTokenGuard fails closed in production when token unset", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    const guard = new InternalServiceTokenGuard();
    await expect(guard.canActivate(mockCtx("Bearer anything"))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
