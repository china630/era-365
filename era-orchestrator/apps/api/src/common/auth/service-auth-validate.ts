import { UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";
import type { ServiceAuthPolicy } from "./service-auth-policy";
import { envKeysForServiceAuthPolicy } from "./service-auth-policy";
import {
  anyServiceTokenKeyConfigured,
  extractServiceToken,
  serviceTokenMatchesAnyKey,
} from "../utils/internal-service-token.util";

export async function validateServiceAuthPolicy(
  policy: ServiceAuthPolicy,
  input: {
    authorization?: string;
    xServiceToken?: string;
    xControlPlaneServiceToken?: string;
    config?: ConfigService;
  },
): Promise<void> {
  await ensureManagedSecretsFresh().catch(() => undefined);

  if (policy === "licensingSeatCheck") {
    const presented = extractServiceToken(input.authorization, input.xServiceToken);
    const internalKeys = ["ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"] as const;
    if (anyServiceTokenKeyConfigured(internalKeys)) {
      if (!presented || !serviceTokenMatchesAnyKey(internalKeys, presented)) {
        throw new UnauthorizedException("Invalid service token");
      }
      return;
    }
    const satelliteKeys = ["SATELLITE_EVENT_SERVICE_TOKEN"] as const;
    if (!anyServiceTokenKeyConfigured(satelliteKeys)) {
      throw new UnauthorizedException("Internal service token not configured");
    }
    if (!presented || !serviceTokenMatchesAnyKey(satelliteKeys, presented)) {
      throw new UnauthorizedException("Invalid service token");
    }
    return;
  }

  if (policy === "siteConfigInternalRead") {
    const presented = extractServiceToken(input.authorization, input.xServiceToken);
    const keys =
      process.env.NODE_ENV === "production"
        ? (["SATELLITE_EVENT_SERVICE_TOKEN"] as const)
        : (["SATELLITE_EVENT_SERVICE_TOKEN", "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"] as const);
    if (!anyServiceTokenKeyConfigured(keys)) {
      throw new UnauthorizedException("Internal service token not configured");
    }
    if (!presented || !serviceTokenMatchesAnyKey(keys, presented)) {
      throw new UnauthorizedException("Invalid internal service token");
    }
    return;
  }

  if (policy === "financeControlPlaneHeader") {
    const bearer = input.authorization?.startsWith("Bearer ")
      ? input.authorization.slice(7).trim()
      : undefined;
    const presented = (input.xControlPlaneServiceToken ?? bearer ?? "").trim();
    const keys = envKeysForServiceAuthPolicy(policy);
    if (!anyServiceTokenKeyConfigured(keys)) {
      throw new UnauthorizedException("Internal service token not configured");
    }
    if (!presented || !serviceTokenMatchesAnyKey(keys, presented)) {
      throw new UnauthorizedException("Service token required");
    }
    return;
  }

  const envKeys = envKeysForServiceAuthPolicy(policy);
  if (!anyServiceTokenKeyConfigured(envKeys)) {
    throw new UnauthorizedException("Internal service token not configured");
  }
  const presented = extractServiceToken(input.authorization, input.xServiceToken);
  if (!presented || !serviceTokenMatchesAnyKey(envKeys, presented)) {
    throw new UnauthorizedException("Invalid internal service token");
  }
}