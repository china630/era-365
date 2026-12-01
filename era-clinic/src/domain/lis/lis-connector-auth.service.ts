import type { LisConnector, LisConnectorStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTimestampWindow,
  parseBearerToken,
  sha256Hex,
  verifyHmacSignature,
} from "@/domain/lis/lis-crypto";

export type LisConnectorAuth = {
  id: string;
  organizationId: string;
  status: LisConnectorStatus;
  hmacRequired: boolean;
  rawToken: string;
};

export class LisConnectorAuthError extends Error {
  constructor(
    message: string,
    readonly code: "UNAUTHORIZED" | "REVOKED" | "TIMESTAMP" = "UNAUTHORIZED",
  ) {
    super(message);
  }
}

export async function authenticateLisConnector(
  authorization: string | undefined,
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  opts?: { requireTimestamp?: boolean },
): Promise<LisConnectorAuth> {
  const token = parseBearerToken(authorization);
  if (!token) throw new LisConnectorAuthError("Missing or invalid Bearer token");
  const tokenHash = sha256Hex(token);
  const connector = await prisma.lisConnector.findFirst({
    where: { tokenHash },
  });
  if (!connector?.tokenHash) throw new LisConnectorAuthError("Invalid connector token");
  if (connector.status === "REVOKED") {
    throw new LisConnectorAuthError("Connector revoked", "REVOKED");
  }
  if (connector.status !== "ACTIVE") {
    throw new LisConnectorAuthError("Connector not active");
  }
  if (opts?.requireTimestamp !== false) {
    try {
      assertTimestampWindow(timestampHeader);
    } catch (err) {
      throw new LisConnectorAuthError(
        err instanceof Error ? err.message : "Invalid timestamp",
        "TIMESTAMP",
      );
    }
  }
  if (connector.hmacRequired) {
    if (!verifyHmacSignature(token, rawBody, signatureHeader)) {
      throw new LisConnectorAuthError("Invalid HMAC signature");
    }
  }
  return {
    id: connector.id,
    organizationId: connector.organizationId,
    status: connector.status,
    hmacRequired: connector.hmacRequired,
    rawToken: token,
  };
}

export async function touchConnectorHeartbeat(
  connectorId: string,
  patch: Partial<
    Pick<LisConnector, "appVersion" | "machineFingerprint" | "printerName" | "printerLanguage">
  >,
): Promise<void> {
  await prisma.lisConnector.update({
    where: { id: connectorId },
    data: {
      lastSeenAt: new Date(),
      ...patch,
    },
  });
}