import {
  isManagerOperationType,
  operationAlwaysNeedsManagerPin,
  permissionForManagerOperation,
} from "@/lib/manager-operation-types";
import { PERMISSIONS } from "@/lib/auth/permissions";

describe("manager operation types", () => {
  it("maps operations to permissions", () => {
    expect(permissionForManagerOperation("MOVE_TABLE")).toBe(PERMISSIONS.TICKETS_MOVE);
    expect(permissionForManagerOperation("VOID_CHECK")).toBe(PERMISSIONS.TICKETS_VOID);
    expect(permissionForManagerOperation("DISCOUNT")).toBe(PERMISSIONS.TICKETS_DISCOUNT);
    expect(permissionForManagerOperation("IKRAM")).toBe(PERMISSIONS.TICKETS_IKRAM);
  });

  it("validates operation type strings", () => {
    expect(isManagerOperationType("VOID_LINE")).toBe(true);
    expect(isManagerOperationType("NOT_REAL")).toBe(false);
  });

  it("İkram/Zayi always need manager PIN", () => {
    expect(operationAlwaysNeedsManagerPin("IKRAM")).toBe(true);
    expect(operationAlwaysNeedsManagerPin("ZAYI")).toBe(true);
    expect(operationAlwaysNeedsManagerPin("VOID_LINE")).toBe(false);
  });
});