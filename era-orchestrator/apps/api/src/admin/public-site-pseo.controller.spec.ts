import { NotFoundException } from "@nestjs/common";
import { PublicSitePseoController } from "./public-site-pseo.controller";

describe("PublicSitePseoController", () => {
  it("returns 404 semantics when the service hides a draft", async () => {
    const ctrl = new PublicSitePseoController({
      getPublicPage: jest.fn().mockRejectedValue(new NotFoundException("pseo page")),
    } as never);
    await expect(ctrl.page("compare", "mews", "en")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
