-- §23.3.8: auto-retry scheduling and per-delivery ack sequence (desktop 0.2.0).

ALTER TABLE "print_jobs"
  ADD COLUMN "auto_retry_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "next_auto_retry_at" TIMESTAMP(3),
  ADD COLUMN "relay_delivery_seq" INTEGER NOT NULL DEFAULT 0;