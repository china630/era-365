import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";
import { staffUserMatchesOrchestratorSessionSub } from "./unified-industry-staff-login";

const ORCH = "00000000-0000-4000-8000-000000000011";
const CUID = "clxy1234567890abcdefghij";

describe("staff session lookup by orchestrator sub", () => {
  it("OR clause includes id and controlPlaneUserId for transition lookups", () => {
    assert.deepEqual(prismaStaffUserSubOrControlPlane(ORCH).OR, [
      { id: ORCH },
      { controlPlaneUserId: ORCH },
    ]);
  });

  it("accepts legacy cuid PK when controlPlaneUserId equals session sub", () => {
    assert.equal(
      staffUserMatchesOrchestratorSessionSub(
        {
          id: CUID,
          controlPlaneUserId: ORCH,
          status: "ACTIVE",
          login: "waiter",
        } as Parameters<typeof staffUserMatchesOrchestratorSessionSub>[0],
        ORCH,
      ),
      true,
    );
  });

  it("rejects legacy row without controlPlaneUserId link", () => {
    assert.equal(
      staffUserMatchesOrchestratorSessionSub(
        { id: CUID, status: "ACTIVE", login: "waiter" } as Parameters<
          typeof staffUserMatchesOrchestratorSessionSub
        >[0],
        ORCH,
      ),
      false,
    );
  });
});