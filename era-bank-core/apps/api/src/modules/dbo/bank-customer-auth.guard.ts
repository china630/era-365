import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  isPlaceholderSecret,
  isProductionEnv,
  type BankAuthRequest,
} from "../../auth/bank-auth.guard";
import { cachedSecret } from "@era/satellite-kit/secrets";
import { verifyCustomerJwt, type CustomerJwtPayload } from "./dbo-crypto.util";

export type BankCustomerRequest = BankAuthRequest & {
  customerAuth: CustomerJwtPayload;
};

@Injectable()
export class BankCustomerAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<BankCustomerRequest>();
    let secret = "";
    try {
      secret = cachedSecret("BANK_DBO_JWT_SECRET", process.env, this.config);
    } catch {
      secret = "";
    }
    if (!secret || secret.length < 16) {
      throw new UnauthorizedException("BANK_DBO_JWT_SECRET not configured");
    }
    const nodeEnv = this.config.get<string>("NODE_ENV") ?? process.env.NODE_ENV;
    if (isProductionEnv(nodeEnv) && isPlaceholderSecret(secret)) {
      throw new UnauthorizedException("BANK_DBO_JWT_SECRET must not be a placeholder");
    }

    const header =
      req.headers["x-customer-authorization"] ?? req.headers["x-customer-token"];
    const raw = typeof header === "string" ? header : null;
    const token = raw?.startsWith("Bearer ") ? raw.slice(7).trim() : raw?.trim();
    if (!token) throw new UnauthorizedException("Customer JWT required");

    const payload = verifyCustomerJwt(token, secret);
    if (!payload) throw new UnauthorizedException("Invalid or expired customer JWT");
    req.customerAuth = payload;
    return true;
  }
}
