-- ADR 25.1 manager approval queue (create-only).

CREATE TYPE "FnbManagerRequestStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'STALE',
  'EXPIRED'
);

CREATE TYPE "FnbManagerConfirmationMethod" AS ENUM ('PIN_ON_SPOT', 'QUEUE');

CREATE TABLE "fnb_manager_requests" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "source_outlet_id" TEXT NOT NULL,
  "target_outlet_id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "operation_type" TEXT NOT NULL,
  "params_json" JSONB NOT NULL,
  "snapshot_json" JSONB,
  "author_staff_roster_id" TEXT NOT NULL,
  "reason" TEXT,
  "status" "FnbManagerRequestStatus" NOT NULL DEFAULT 'PENDING',
  "idempotency_key" TEXT,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "decided_by_staff_roster_id" TEXT,
  "decided_at" TIMESTAMPTZ,
  "confirmation_method" "FnbManagerConfirmationMethod",
  "decision_comment" VARCHAR(200),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fnb_manager_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fnb_manager_requests_organization_id_idempotency_key_key"
  ON "fnb_manager_requests" ("organization_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

CREATE INDEX "fnb_manager_requests_org_outlet_status_created_idx"
  ON "fnb_manager_requests" ("organization_id", "source_outlet_id", "status", "created_at");

CREATE INDEX "fnb_manager_requests_org_ticket_status_idx"
  ON "fnb_manager_requests" ("organization_id", "ticket_id", "status");

CREATE INDEX "fnb_manager_requests_org_author_status_idx"
  ON "fnb_manager_requests" ("organization_id", "author_staff_roster_id", "status");