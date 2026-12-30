import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";

export const MANAGER_OPERATION_TYPES = [
  "MOVE_TABLE",
  "MERGE_TABLES",
  "TRANSFER_OUTLET_TABLE",
  "TRANSFER_OUTLET_MERGE",
  "TRANSFER_OUTLET_LINES",
  "VOID_LINE",
  "VOID_CHECK",
  "IKRAM",
  "ZAYI",
  "DISCOUNT",
] as const;

export type ManagerOperationType = (typeof MANAGER_OPERATION_TYPES)[number];

export function isManagerOperationType(value: string): value is ManagerOperationType {
  return (MANAGER_OPERATION_TYPES as readonly string[]).includes(value);
}

export function permissionForManagerOperation(op: ManagerOperationType): Permission {
  switch (op) {
    case "MOVE_TABLE":
    case "MERGE_TABLES":
      return PERMISSIONS.TICKETS_MOVE;
    case "TRANSFER_OUTLET_TABLE":
    case "TRANSFER_OUTLET_MERGE":
    case "TRANSFER_OUTLET_LINES":
      return PERMISSIONS.TICKETS_TRANSFER_OUTLETS;
    case "VOID_LINE":
    case "VOID_CHECK":
      return PERMISSIONS.TICKETS_VOID;
    case "IKRAM":
      return PERMISSIONS.TICKETS_IKRAM;
    case "ZAYI":
      return PERMISSIONS.TICKETS_VOID;
    case "DISCOUNT":
      return PERMISSIONS.TICKETS_DISCOUNT;
    default: {
      const _exhaustive: never = op;
      return _exhaustive;
    }
  }
}

/** İkram/Zayi and manager-required reasons always need manager PIN even when employee has void/ikram rights. */
export function operationAlwaysNeedsManagerPin(op: ManagerOperationType): boolean {
  return op === "IKRAM" || op === "ZAYI";
}