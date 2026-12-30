-- Follow-up to 20261230210000: that cleanup failed every QUEUED relay job without payloadB64/printerId,
-- including desktop-created jobs that store a structured payload. Restore those, then fail only
-- server-created QUEUED jobs that have neither kitchenRenderV1/precheckRenderV1 nor payloadB64.

UPDATE "print_jobs"
SET "status" = 'QUEUED',
    "relay_status" = 'PENDING',
    "last_error" = NULL
WHERE "status" = 'FAILED'
  AND "last_error" = 'Missing relay payload'
  AND "relay_device_id" IS NOT NULL
  AND NOT (
    (
      ("payload"->>'source') = 'web'
      OR ("payload" ? 'batchId')
    )
    AND ("payload"->'kitchenRenderV1') IS NULL
    AND ("payload"->'precheckRenderV1') IS NULL
    AND (
      ("payload"->>'payloadB64') IS NULL
      OR ("payload"->>'payloadB64') = ''
    )
  );

UPDATE "print_jobs"
SET "status" = 'FAILED',
    "last_error" = 'Missing relay payload',
    "relay_status" = NULL
WHERE "status" = 'QUEUED'
  AND "relay_status" = 'PENDING'
  AND (
    ("payload"->>'source') = 'web'
    OR ("payload" ? 'batchId')
  )
  AND ("payload"->'kitchenRenderV1') IS NULL
  AND ("payload"->'precheckRenderV1') IS NULL
  AND (
    ("payload"->>'payloadB64') IS NULL
    OR ("payload"->>'payloadB64') = ''
  );
