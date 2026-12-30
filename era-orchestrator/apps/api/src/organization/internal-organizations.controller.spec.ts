import { NotFoundException } from "@nestjs/common";
import { InternalOrganizationsController } from "./internal-organizations.controller";

describe("InternalOrganizationsController byPublicNumber", () => {
  function controller(findByPublicNumber: (orgNo: number) => Promise<unknown>) {
    return new InternalOrganizationsController(
      {
        findByPublicNumber,
        getSnapshot: jest.fn(),
        patchBankLineFromService: jest.fn(),
      } as never,
      { resolveForService: jest.fn() } as never,
      { getBrand: jest.fn() } as never,
    );
  }

  it("does not return a soft-deleted org", async () => {
    const c = controller(async () => null);
    await expect(c.byPublicNumber("104221")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("returns the DEPARTMENT row, not the parent", async () => {
    const childId = "22222222-2222-4222-8222-222222222222";
    const c = controller(async (orgNo) => {
      expect(orgNo).toBe(204222);
      return {
        id: childId,
        publicOrgNumber: 204222,
        name: "Child branch",
      };
    });
    const out = await c.byPublicNumber("204222");
    expect(out).toEqual({
      organizationId: childId,
      publicOrgNumber: 204222,
      name: "Child branch",
    });
  });
});