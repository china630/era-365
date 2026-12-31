import { SERVICE_AUTH_KEY } from "../common/auth/service-auth.constants";
import { StockWriteOffPolicyController } from "./stock-write-off-policy.controller";

describe("stock-write-off internal policy auth", () => {
  it("requires financeControlPlane service token on the controller", () => {
    const policy = Reflect.getMetadata(SERVICE_AUTH_KEY, StockWriteOffPolicyController) as string;
    expect(policy).toBe("financeControlPlane");
  });
});