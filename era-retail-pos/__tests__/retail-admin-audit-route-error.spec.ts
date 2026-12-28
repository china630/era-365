jest.mock("@era/satellite-kit", () => {
  const policy = jest.requireActual("../../packages/satellite-kit/dist/auth/staff-credential-policy.js");
  const routeErr = jest.requireActual("../../packages/satellite-kit/dist/auth/staff-credential-route-error.js");
  const nestAudit = jest.requireActual("../../packages/satellite-kit/dist/auth/nest-express-audit-request.js");
  return {
    describeStaffCredentialRouteError: routeErr.describeStaffCredentialRouteError,
    throwStaffCredentialValidationError: policy.throwStaffCredentialValidationError,
    STAFF_CREDENTIAL_ERROR_CODE: policy.STAFF_CREDENTIAL_ERROR_CODE,
    nestExpressAuditWebRequest: nestAudit.nestExpressAuditWebRequest,
    isSatelliteBillingBlockedError: () => false,
    IndustryModuleInactiveError: class extends Error {},
    readSatelliteStaffSession: jest.fn(),
  };
});

import {
  STAFF_CREDENTIAL_ERROR_CODE,
  throwStaffCredentialValidationError,
  nestExpressAuditWebRequest,
} from "@era/satellite-kit";
import { describeRouteError } from "@/lib/api-utils";
import { clientIp } from "@/lib/satellite-audit";

describe("retail admin promotion errors and audit request", () => {
  it("describeRouteError returns 400 for staff credential validation", () => {
    try {
      throwStaffCredentialValidationError(STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
    } catch (err) {
      const described = describeRouteError(err);
      expect(described.status).toBe(400);
      expect(described.body.code).toBe(STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
    }
  });

  it("nestExpressAuditWebRequest supports clientIp headers.get", () => {
    const req = nestExpressAuditWebRequest((name) =>
      name.toLowerCase() === "x-forwarded-for" ? "203.0.113.5" : null,
    );
    expect(clientIp(req)).toBe("203.0.113.5");
  });
});