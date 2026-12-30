/**
 * Print extra-ticket page loads orders, then branding/catalog/stay queries need ALS.
 */
import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../packages/satellite-kit/src/tenancy/runtime-config-memory";
import { requestOrganizationId } from "@/lib/request-organization";
import { loadExtraTicketPrint } from "@/domain/procedure/extra-ticket.service";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: {
      findMany: jest.fn(async () => []),
    },
  },
}));

describe("extra-ticket print tenant chain", () => {
  beforeEach(() => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
  });

  it("loadExtraTicketPrint leaves request tenant for subsequent print queries", async () => {
    await loadExtraTicketPrint("ticket-demo", ORG);
    expect(requestOrganizationId()).toBe(ORG);
  });
});