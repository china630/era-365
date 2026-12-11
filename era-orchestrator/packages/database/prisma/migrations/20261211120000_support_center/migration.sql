-- Omnichannel support center. Platform tracker tables are not tenant tables.
-- support_conversations.organization_id stays nullable for unmatched external leads.

CREATE TYPE "SupportChannel" AS ENUM ('IN_APP', 'WHATSAPP', 'TELEGRAM');
CREATE TYPE "SupportConversationStatus" AS ENUM ('OPEN', 'WAITING', 'RESOLVED', 'CLOSED');
CREATE TYPE "SupportCategory" AS ENUM ('QUESTION', 'BUG', 'FEATURE', 'CRITICAL_INCIDENT');
CREATE TYPE "SupportSenderType" AS ENUM ('USER', 'AI', 'AGENT', 'SYSTEM');
CREATE TYPE "SupportItemType" AS ENUM ('BUG', 'FEATURE');
CREATE TYPE "SupportItemStatus" AS ENUM ('NEW', 'TRIAGED', 'PLANNED', 'IN_PROGRESS', 'DONE', 'REJECTED', 'DUPLICATE');
CREATE TYPE "SupportSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

CREATE TABLE "support_conversations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "channel" "SupportChannel" NOT NULL,
    "external_thread_id" VARCHAR(256),
    "organization_id" UUID,
    "user_id" UUID,
    "satellite" VARCHAR(64),
    "page_path" VARCHAR(512),
    "locale" VARCHAR(8),
    "status" "SupportConversationStatus" NOT NULL DEFAULT 'OPEN',
    "category" "SupportCategory" NOT NULL DEFAULT 'QUESTION',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_conversations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_messages" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "conversation_id" UUID NOT NULL,
    "sender_type" "SupportSenderType" NOT NULL,
    "sender_user_id" UUID,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "type" "SupportItemType" NOT NULL,
    "title" VARCHAR(256) NOT NULL,
    "description" TEXT NOT NULL,
    "satellite" VARCHAR(64),
    "screen_path" VARCHAR(512),
    "status" "SupportItemStatus" NOT NULL DEFAULT 'NEW',
    "severity" "SupportSeverity" NOT NULL DEFAULT 'MEDIUM',
    "impact_score" INTEGER NOT NULL DEFAULT 0,
    "report_count" INTEGER NOT NULL DEFAULT 1,
    "org_count" INTEGER NOT NULL DEFAULT 0,
    "fingerprint" VARCHAR(64) NOT NULL,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_item_links" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "item_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_item_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_hourly_reports" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "summary_markdown" TEXT NOT NULL,
    "recommendations_json" JSONB NOT NULL,
    "new_bugs_count" INTEGER NOT NULL DEFAULT 0,
    "new_features_count" INTEGER NOT NULL DEFAULT 0,
    "critical_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_hourly_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_conversations_channel_external_thread_id_key" ON "support_conversations"("channel", "external_thread_id");
CREATE INDEX "support_conversations_organization_id_updated_at_idx" ON "support_conversations"("organization_id", "updated_at");
CREATE INDEX "support_conversations_user_id_updated_at_idx" ON "support_conversations"("user_id", "updated_at");
CREATE INDEX "support_conversations_status_updated_at_idx" ON "support_conversations"("status", "updated_at");
CREATE INDEX "support_conversations_category_idx" ON "support_conversations"("category");
CREATE INDEX "support_messages_conversation_id_created_at_idx" ON "support_messages"("conversation_id", "created_at");
CREATE INDEX "support_items_fingerprint_idx" ON "support_items"("fingerprint");
CREATE INDEX "support_items_type_status_idx" ON "support_items"("type", "status");
CREATE INDEX "support_items_satellite_last_seen_at_idx" ON "support_items"("satellite", "last_seen_at");
CREATE UNIQUE INDEX "support_item_links_item_id_conversation_id_key" ON "support_item_links"("item_id", "conversation_id");
CREATE INDEX "support_item_links_conversation_id_idx" ON "support_item_links"("conversation_id");
CREATE INDEX "support_item_links_message_id_idx" ON "support_item_links"("message_id");
CREATE UNIQUE INDEX "support_hourly_reports_period_start_key" ON "support_hourly_reports"("period_start");
CREATE INDEX "support_hourly_reports_period_start_idx" ON "support_hourly_reports"("period_start");

ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "support_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_item_links" ADD CONSTRAINT "support_item_links_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "support_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_item_links" ADD CONSTRAINT "support_item_links_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "support_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_item_links" ADD CONSTRAINT "support_item_links_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "support_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
