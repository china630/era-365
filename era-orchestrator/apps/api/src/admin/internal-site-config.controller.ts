import {
  Controller,
  Get,
  NotFoundException,
  Param,
} from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { SystemConfigService } from "../system-config/system-config.service";

const ALLOWED = new Set([
  "site.origin",
  "site.app_origin",
  "site.crm_origin",
  "site.crm_internal_url",
  "site.demo_form_public_id",
  "site.demo_form_webhook_secret",
  "site.crm_organization_id",
  "site.contact_phone",
  "site.contact_phone_e164",
  "site.contact_email",
  "site.contact_address",
  "site.legal_name",
  "site.voen",
  "site.trust_blocks_enabled",
  "site.catalog_cache_version",
]);

/**
 * Server-to-server read of site system_config for Next demo-request / SSR contacts.
 * Auth: Bearer SATELLITE_EVENT_SERVICE_TOKEN (or ORCHESTRATOR_INTERNAL_SERVICE_TOKEN non-prod).
 */
@ServiceAuth("siteConfigInternalRead")
@Controller("v1/internal/site-config")
export class InternalSiteConfigController {
  constructor(private readonly systemConfig: SystemConfigService) {}

  @Get(":key")
  async get(@Param("key") key: string) {
    const decoded = decodeURIComponent(key);
    if (!ALLOWED.has(decoded)) {
      throw new NotFoundException();
    }

    if (decoded === "site.demo_form_webhook_secret") {
      const plain = await this.systemConfig.getSecretPlain(decoded);
      return { key: decoded, value: plain ?? "" };
    }
    const value = await this.systemConfig.getJson(decoded);
    return { key: decoded, value: value ?? "" };
  }
}