import type { SatelliteSessionPayload } from "@era/satellite-kit";
import {
  operationAlwaysNeedsManagerPin,
  permissionForManagerOperation,
  type ManagerOperationType,
} from "@/lib/manager-operation-types";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import {
  verifyManagerForOperation,
  type VerifiedManagerForOperation,
} from "@/lib/services/manager-verify-for-operation.service";

export type ManagerConfirmationInput = {
  login?: string;
  pin: string;
  card?: string;
};

export type OperationAuthResult =
  | { mode: "self" }
  | { mode: "manager_pin"; manager: VerifiedManagerForOperation }
  | { mode: "forbidden"; code: "MANAGER_CONFIRMATION_REQUIRED" | "FORBIDDEN" };

export async function resolveOperationAuthorization(input: {
  session: SatelliteSessionPayload | null | undefined;
  organizationId: string;
  outletId: string;
  operationType: ManagerOperationType;
  managerConfirmation?: ManagerConfirmationInput | null;
  /** Reason row requires manager PIN even when employee has void right. */
  forceManagerPin?: boolean;
}): Promise<OperationAuthResult> {
  const hasRight = input.session
    ? sessionHasFnbPermission(input.session, permissionForManagerOperation(input.operationType))
    : false;

  const needsPin =
    input.forceManagerPin === true || operationAlwaysNeedsManagerPin(input.operationType);

  if (hasRight && !needsPin) {
    return { mode: "self" };
  }

  const confirmation = input.managerConfirmation;
  const pin = confirmation?.pin?.trim() ?? "";
  const login = confirmation?.login?.trim() ?? "";
  const card = confirmation?.card?.trim() ?? "";
  if (pin && (login || card)) {
    const manager = await verifyManagerForOperation({
      organizationId: input.organizationId,
      outletId: input.outletId,
      operationType: input.operationType,
      managerLogin: login || undefined,
      managerPin: pin,
      managerCard: card || undefined,
    });
    return { mode: "manager_pin", manager };
  }

  if (!hasRight || needsPin) {
    return { mode: "forbidden", code: "MANAGER_CONFIRMATION_REQUIRED" };
  }

  return { mode: "self" };
}