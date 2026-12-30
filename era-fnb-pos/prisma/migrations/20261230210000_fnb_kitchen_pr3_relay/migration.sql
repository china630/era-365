-- PR3 follow-up: relay-printable jobs, waiter staff id, PRINTING status.

ALTER TYPE "PrintJobStatus" ADD VALUE 'PRINTING';

ALTER TABLE "tickets"
  ADD COLUMN IF NOT EXISTS "waiter_staff_roster_id" TEXT;

CREATE INDEX IF NOT EXISTS "tickets_waiter_staff_roster_id_idx"
  ON "tickets"("waiter_staff_roster_id");

ALTER TABLE "fnb_waiter_notifications"
  ADD COLUMN IF NOT EXISTS "recipient_staff_roster_id" TEXT;

CREATE INDEX IF NOT EXISTS "fnb_waiter_notifications_recipient_staff_roster_id_idx"
  ON "fnb_waiter_notifications"("recipient_staff_roster_id");

-- Mark stuck relay jobs without printable payload (safe cleanup after deploy).
UPDATE "print_jobs"
SET "status" = 'FAILED',
    "last_error" = 'Missing relay payload',
    "relay_status" = NULL
WHERE "relay_status" = 'PENDING'
  AND "status" = 'QUEUED'
  AND (
    ("payload"->>'payloadB64') IS NULL
    OR ("payload"->>'printerId') IS NULL
    OR ("payload"->>'payloadB64') = ''
  );