import { Controller, Get } from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { ChannexVendorService } from "./channex-vendor.service";

@ServiceAuth("controlPlaneOrSatellite")
@Controller("internal/v1/vendors/channex")
export class ChannexVendorInternalController {
  constructor(private readonly channex: ChannexVendorService) {}

  /** Satellite client-config — includes API key material; never log response. */
  @Get("client-config")
  async clientConfig() {
    return this.channex.getClientMaterial();
  }
}