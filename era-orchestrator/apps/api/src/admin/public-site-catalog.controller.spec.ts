import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PublicSiteCatalogController } from "./public-site-catalog.controller";

describe("PublicSiteCatalogController page-meta", () => {
  function controller(getPublicPageMeta: jest.Mock) {
    return new PublicSiteCatalogController({
      getPublicPageMeta,
    } as never);
  }

  it("returns unavailable instead of 500 when the read throws", async () => {
    const ctrl = controller(
      jest.fn().mockRejectedValue(new Error("seedSiteContentV4 is not a function")),
    );
    await expect(ctrl.pageMeta("home", "az")).resolves.toEqual({
      pageKey: "home",
      locale: "az",
      title: "",
      description: "",
      unavailable: true,
    });
  });

  it("keeps not-found and bad-request status codes", async () => {
    const missing = controller(
      jest.fn().mockRejectedValue(new NotFoundException("missing")),
    );
    await expect(missing.pageMeta("home", "az")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const bad = controller(
      jest.fn().mockRejectedValue(new BadRequestException("pageKey")),
    );
    await expect(bad.pageMeta("", "nope")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
