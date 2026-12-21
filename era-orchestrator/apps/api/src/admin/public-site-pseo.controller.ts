import { Controller, Get, Param, Query } from "@nestjs/common";
import { Public } from "../auth/decorators/public.decorator";
import { SitePseoService } from "./site-pseo.service";

@Public()
@Controller("v1/public/pseo")
export class PublicSitePseoController {
  constructor(private readonly pseo: SitePseoService) {}

  @Get("slugs")
  slugs() {
    return this.pseo.listPublicSlugs();
  }

  @Get(":cluster")
  list(@Param("cluster") cluster: string, @Query("locale") locale?: string) {
    return this.pseo.listPublic(cluster, locale ?? "az");
  }

  @Get(":cluster/:slug")
  page(
    @Param("cluster") cluster: string,
    @Param("slug") slug: string,
    @Query("locale") locale?: string,
  ) {
    return this.pseo.getPublicPage(cluster, locale ?? "az", slug);
  }
}
