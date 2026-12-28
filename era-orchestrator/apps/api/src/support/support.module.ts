import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { SystemConfigModule } from "../system-config/system-config.module";
import { SupportAdminController } from "./support-admin.controller";
import { SupportGeminiClient } from "./support-gemini.client";
import { SupportHourlyCron } from "./support-hourly.cron";
import { SupportKnowledgeIndex } from "./support-knowledge";
import {
  ScaffoldChannelSender,
  SUPPORT_CHANNEL_SENDER,
  SupportOutbound,
} from "./support-outbound";
import { SupportSecretReader } from "./support-secrets";
import { SupportController } from "./support.controller";
import { SupportGuardrailsBridge } from "./support-guardrails.bridge";
import { SupportMemoryBridge } from "./support-memory.bridge";
import { SupportService } from "./support.service";
import { SupportWebhooksController } from "./support-webhooks.controller";

@Module({
  imports: [PrismaModule, SystemConfigModule],
  controllers: [SupportController, SupportAdminController, SupportWebhooksController],
  providers: [
    SupportGuardrailsBridge,
    SupportMemoryBridge,
    SupportService,
    SupportGeminiClient,
    SupportKnowledgeIndex,
    SupportSecretReader,
    ScaffoldChannelSender,
    { provide: SUPPORT_CHANNEL_SENDER, useExisting: ScaffoldChannelSender },
    SupportOutbound,
    SupportHourlyCron,
  ],
})
export class SupportModule {}
