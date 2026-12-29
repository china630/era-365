import { randomBytes } from "crypto";
import {
  rosterPinSessionPrincipal,
  verifyRosterPinWithOrchestrator,
} from "../../packages/satellite-kit/dist/auth/roster-orchestrator-staff-link.js";

const TEST_STAFF_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);

jest.mock(
  "../../packages/satellite-kit/dist/auth/orchestrator-staff-auth.js",
  () => ({
    verifyStaffCredentialsWithOrchestrator: jest.fn(),
  }),
);

const { verifyStaffCredentialsWithOrchestrator } = jest.requireMock(
  "../../packages/satellite-kit/dist/auth/orchestrator-staff-auth.js",
) as {
  verifyStaffCredentialsWithOrchestrator: jest.Mock;
};

describe("fnb roster PIN orchestrator verify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("never sends staffCode to orchestrator verify-credentials", async () => {
    verifyStaffCredentialsWithOrchestrator.mockResolvedValue({
      userId: "00000000-0000-4000-8000-000000000099",
      sessionVersion: 0,
    });
    const ok = await verifyRosterPinWithOrchestrator({
      client: { controlPlaneBaseUrl: "http://127.0.0.1:4000", serviceToken: "svc" },
      organizationId: "770e8400-e29b-41d4-a716-446655440002",
      linkedUser: {
        id: "local-user",
        login: "alim-2005",
        controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
      },
      pin: TEST_STAFF_PIN,
    });
    expect(ok).toBe(true);
    expect(verifyStaffCredentialsWithOrchestrator).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        identifier: "alim-2005",
        password: TEST_STAFF_PIN,
      }),
    );
    expect(verifyStaffCredentialsWithOrchestrator.mock.calls[0]?.[1]?.identifier).not.toBe(
      "C37116E6",
    );
  });

  it("session principal uses roster id as sub and linked login", () => {
    const principal = rosterPinSessionPrincipal({
      rosterStaffId: "roster-1",
      rosterStaffCode: "C37116E6",
      linkedUser: {
        id: "local-user",
        login: "alim-2005",
        controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
      },
    });
    expect(principal).toEqual({
      sessionSub: "roster-1",
      sessionLogin: "alim-2005",
    });
  });
});