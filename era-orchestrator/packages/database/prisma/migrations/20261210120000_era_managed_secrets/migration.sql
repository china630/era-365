-- Platform secret envelopes. Ciphertext only. Not tenant data.
CREATE TABLE IF NOT EXISTS "era_managed_secrets" (
    "name" VARCHAR(128) NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "previous_ciphertext" TEXT,
    "previous_valid_until" TIMESTAMPTZ(6),
    "rotated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "era_managed_secrets_pkey" PRIMARY KEY ("name")
);
