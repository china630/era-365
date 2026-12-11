import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { SupportAdminController } from "./support-admin.controller";
import { SupportGeminiClient } from "./support-gemini.client";
import { SupportHourlyCron } from "./support-hourly.cron";
import { SupportKnowledgeIndex } from "./support-knowledge";
import { ScaffoldChannelSender, SupportOutbound } from "./support-outbound";
import { SupportSecretReader } from "./support-secrets";
import { SupportController } from "./support.controller";
import { SupportService } from "./support.service";
import { SupportWebhooksController } from "./support-webhooks.controller";

@Module({
  imports: [PrismaModule],
  controllers: [SupportController, SupportAdminController, SupportWebhooksController],
  providers: [
    SupportService,
    SupportGeminiClient,
    SupportKnowledgeIndex,
    SupportSecretReader,
    ScaffoldChannelSender,
    { provide: SupportOutbound, useFactory: (sender: ScaffoldChannelSender) => new SupportOutbound(sender), inject: [ScaffoldChannelSender] },
    SupportHourlyCron,
  ],
})
export class SupportModule {}
